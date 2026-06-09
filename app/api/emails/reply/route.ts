// POST /api/emails/reply
// Body: { buyerId, dealId, decision: 'accept' | 'decline' }
//
// Looks up the buyer's latest inbound redline email from email_events,
// then sends a reply via Zoho CRM Send Mail API using in_reply_to.message_id
// so the response threads correctly in the buyer's email client.

import { NextRequest, NextResponse } from 'next/server';
import { getDb, checkQuota, incrementQuota, decrementQuota } from '../../../lib/db';
import { getSessionUser } from '../../../lib/auth';
import { getZohoAccessToken } from '../../../lib/zoho';
import { uploadBase64ToZFS } from '../../../lib/zohoUpload';
import { defaultTemplates, defaultCompany, type Templates, type Company } from '../../../lib/defaultSettings';

const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

function loadSetting<T>(db: ReturnType<typeof getDb>, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try { return { ...fallback, ...JSON.parse(row.value) }; } catch { return fallback; }
}

function applyPlaceholders(text: string, buyerName: string, signature: string): string {
  return text
    .replace(/\[Buyer Name\]/g, buyerName)
    .replace(/\[Deal Name\]/g, '')
    .replace(/\[Signature\]/g, signature);
}

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = getDb();
  let quotaResult: ReturnType<typeof checkQuota> | undefined;
  try {
    const { buyerId, dealId, decision, subject: customSubject, body: customBody, fileBase64, fileName } = await req.json();

    if (!buyerId || !dealId || !['accept', 'decline'].includes(decision)) {
      return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
    }
    const templates = loadSetting<Templates>(db, 'templates', defaultTemplates);
    const company   = loadSetting<Company>(db, 'company', defaultCompany);
    const signature = company.signature || ZOHO_FROM_NAME;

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

    quotaResult = db.transaction(() => {
      const q = checkQuota(db);
      if (!q.exceeded) incrementQuota(db, q.today);
      return q;
    })();
    if (quotaResult.exceeded) {
      return NextResponse.json({ error: 'Daily email quota reached — try again tomorrow' }, { status: 429 });
    }

    const accessToken = await getZohoAccessToken();

    const subject = customSubject || (redlineEmail.subject.startsWith('Re:')
      ? redlineEmail.subject
      : `Re: ${redlineEmail.subject}`);

    const templateKey = decision === 'accept' ? 'redline_accept' : 'redline_decline';
    const body = customBody || applyPlaceholders(templates[templateKey].body, buyer.name, signature);

    let attachmentIds: string[] = [];
    if (fileBase64 && fileName) {
      try {
        const fileId = await uploadBase64ToZFS(fileBase64, fileName);
        attachmentIds = [fileId];
      } catch (err) {
        console.warn('[Reply] Attachment upload failed:', err);
      }
    }

    const mailData: Record<string, unknown> = {
      from: { user_name: ZOHO_FROM_NAME, email: ZOHO_FROM_EMAIL },
      to: [{ user_name: buyer.name, email: buyer.email }],
      subject,
      content: body,
      mail_format: 'text',
      in_reply_to: { message_id: redlineEmail.zoho_message_id },
    };

    if (attachmentIds.length > 0) {
      mailData.attachments = attachmentIds.map(id => ({ id }));
    }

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
      throw new Error('Email send failed');
    }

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

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('[Reply] Error:', error);
    if (quotaResult && !quotaResult.exceeded) {
      decrementQuota(db, quotaResult.today);
    }
    return NextResponse.json({ error: 'Failed to send reply' }, { status: 500 });
  }
}
