// POST /api/emails/reply
// Body: { buyerId, dealId, decision: 'accept' | 'decline' }
//
// Looks up the buyer's latest inbound redline email from email_events,
// then sends a reply via Zoho CRM Send Mail API using in_reply_to.message_id
// so the response threads correctly in the buyer's email client.

import { NextRequest, NextResponse } from 'next/server';
import { getDb, checkQuota, incrementQuota } from '../../../lib/db';
import { getZohoAccessToken } from '../../../lib/zoho';

const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

const ACCEPT_BODY = (name: string) =>
  `Dear ${name},\n\nThank you for your revisions. We have reviewed your redlines and are pleased to accept the changes as proposed.\n\nWe look forward to moving forward with this opportunity.\n\nBest regards,\n${ZOHO_FROM_NAME}`;

const DECLINE_BODY = (name: string) =>
  `Dear ${name},\n\nThank you for your revisions. After careful review, we are unable to accept the proposed changes and would ask that you execute the agreement as originally presented.\n\nPlease don't hesitate to reach out if you have any questions.\n\nBest regards,\n${ZOHO_FROM_NAME}`;

export async function POST(req: NextRequest) {
  try {
    const { buyerId, dealId, decision } = await req.json();

    if (!buyerId || !dealId || !['accept', 'decline'].includes(decision)) {
      return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
    }

    const db = getDb();

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(buyerId) as {
      id: number; name: string; email: string; zoho_record_id: string; zoho_module: string;
    } | undefined;

    if (!buyer?.zoho_record_id) {
      return NextResponse.json({ error: 'Buyer not found or not linked to CRM' }, { status: 404 });
    }

    const redlineEmail = db.prepare(`
      SELECT zoho_message_id, subject FROM email_events
      WHERE buyer_id = ? AND direction = 'in' AND classified_status = 'redlined'
      ORDER BY received_at DESC LIMIT 1
    `).get(buyerId) as { zoho_message_id: string; subject: string } | undefined;

    if (!redlineEmail) {
      return NextResponse.json({ error: 'No redline email found for this buyer' }, { status: 404 });
    }

    const quota = checkQuota(db);
    if (quota.exceeded) {
      return NextResponse.json({ error: 'Daily email quota reached — try again tomorrow' }, { status: 429 });
    }

    const accessToken = await getZohoAccessToken();

    const subject = redlineEmail.subject.startsWith('Re:')
      ? redlineEmail.subject
      : `Re: ${redlineEmail.subject}`;

    const body = decision === 'accept' ? ACCEPT_BODY(buyer.name) : DECLINE_BODY(buyer.name);

    const mailData = {
      from: { user_name: ZOHO_FROM_NAME, email: ZOHO_FROM_EMAIL },
      to: [{ user_name: buyer.name, email: buyer.email }],
      subject,
      content: body,
      mail_format: 'text',
      in_reply_to: { message_id: redlineEmail.zoho_message_id },
    };

    const res = await fetch(
      `https://www.zohoapis.com/crm/v8/${buyer.zoho_module || 'Contacts'}/${buyer.zoho_record_id}/actions/send_mail`,
      {
        method: 'POST',
        headers: {
          Authorization: `Zoho-oauthtoken ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ data: [mailData] }),
      }
    );

    const data = await res.json();
    const status = data.data?.[0]?.status ?? data.status;
    if (status !== 'success') {
      throw new Error(`Zoho send failed: ${JSON.stringify(data)}`);
    }

    incrementQuota(db, quota.today);

    db.transaction(() => {
      // Accepting redlines means the NDA is now agreed — advance status to nda_signed.
      // Declining redlines keeps the buyer at redlined (they need to re-submit or decline).
      if (decision === 'accept') {
        db.prepare("UPDATE buyers SET nda_status = 'nda_signed' WHERE id = ?").run(buyerId);
      }
      db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)').run(
        dealId, buyerId,
        decision === 'accept' ? 'nda_redline_accepted' : 'nda_redline_declined',
        buyer.email,
      );
    })();

    console.log(`[Reply] NDA redlines ${decision}ed for ${buyer.name} <${buyer.email}>`);
    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('[Reply] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
