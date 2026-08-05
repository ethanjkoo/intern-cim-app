// Required .env.local variables:
//
//   ZOHO_CLIENT_ID       — from Zoho API Console (OAuth client)
//   ZOHO_CLIENT_SECRET   — from Zoho API Console
//   ZOHO_REFRESH_TOKEN   — obtained via Zoho OAuth flow (offline_access scope)
//   ZOHO_FROM_EMAIL      — your Zoho CRM user email (shown in GET response)
//   ZOHO_FROM_NAME       — display name for outgoing emails (default: Ardent Advisory Group)
//
// Required OAuth scopes:
//   ZohoCRM.modules.contacts.READ  — read CRM contacts/leads
//   ZohoCRM.users.READ             — verify connection (GET /users?type=CurrentUser)
//   ZohoCRM.send_mail.all.CREATE   — send email via CRM record (v8 Send Mail API)

import { NextRequest, NextResponse } from 'next/server';
import { getDb, checkQuota, incrementQuota, decrementQuota } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { getZohoAccessToken } from '../lib/zoho';
import { uploadToZFS } from '../lib/zohoUpload';
import { DEMO_MODE, DEMO_CRM_USER, DEMO_FROM_EMAIL, demoLatency } from '../lib/demo';
import { recordDemoSend } from '../lib/demoMail';

const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

async function sendZohoMail(params: {
  module: string;
  recordId: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  fileIds?: string[];
  inReplyToMessageId?: string;
  accessToken: string;
}): Promise<void> {
  const { module, recordId, toEmail, toName, subject, body, fileIds, inReplyToMessageId, accessToken } = params;

  const mailData: Record<string, unknown> = {
    from: { user_name: ZOHO_FROM_NAME, email: ZOHO_FROM_EMAIL },
    to: [{ user_name: toName, email: toEmail }],
    subject,
    content: body,
    mail_format: 'text',
  };

  if (fileIds && fileIds.length > 0) {
    mailData.attachments = fileIds.map(id => ({ id }));
  }

  if (inReplyToMessageId) {
    mailData.in_reply_to = { message_id: inReplyToMessageId };
  }

  const res = await fetch(`https://www.zohoapis.com/crm/v8/${module}/${recordId}/actions/send_mail`, {
    method: 'POST',
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: [mailData] }),
  });

  const data = await res.json();
  const status = data.data?.[0]?.status ?? data.status;
  if (status !== 'success') {
    throw new Error(`Send mail failed: ${JSON.stringify(data)}`);
  }
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    // Demo mode reports a healthy connection so the UI drops its "not connected"
    // banner. No credentials exist and none are needed — nothing here calls Zoho.
    if (DEMO_MODE) {
      const { count } = checkQuota(getDb());
      return NextResponse.json({
        connected: true,
        message: 'Demo mode — simulated Zoho connection, no email is sent',
        fromEmail: DEMO_FROM_EMAIL,
        user: DEMO_CRM_USER,
        quotaToday: count,
        scopes: 'demo',
      });
    }

    if (!process.env.ZOHO_CLIENT_ID || !process.env.ZOHO_CLIENT_SECRET || !process.env.ZOHO_REFRESH_TOKEN || !ZOHO_FROM_EMAIL) {
      return NextResponse.json({
        connected: false,
        message: 'Zoho credentials not configured — check .env.local',
        quotaToday: 0,
      });
    }

    const accessToken = await getZohoAccessToken();

    const res = await fetch('https://www.zohoapis.com/crm/v2/users?type=CurrentUser', {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    const data = await res.json();

    if (!data.users?.[0]) {
      throw new Error('CRM connection failed');
    }

    // Check scopes via token introspect — non-fatal if endpoint unavailable
    let scopes: string | null = null;
    try {
      const introspectRes = await fetch('https://accounts.zoho.com/oauth/v2/introspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          token: accessToken,
          client_id: process.env.ZOHO_CLIENT_ID!,
          client_secret: process.env.ZOHO_CLIENT_SECRET!,
        }),
      });
      const introspect = await introspectRes.json();
      scopes = introspect.scope ?? introspect.scopes ?? null;
    } catch {
      scopes = null;
    }

    const { count: quotaToday } = checkQuota(getDb());

    return NextResponse.json({
      connected: true,
      message: 'Zoho CRM is connected and ready',
      fromEmail: ZOHO_FROM_EMAIL,
      user: data.users[0].full_name,
      quotaToday,
      scopes,
    });

  } catch (error) {
    console.error('[Zoho] Connection check failed:', error);
    return NextResponse.json({
      connected: false,
      message: 'Connection failed',
      quotaToday: 0,
    });
  }
}

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = getDb();
  let quota: ReturnType<typeof checkQuota> | undefined;
  try {
    const body = await req.json();
    const { emailType, buyer, dealId, subject, emailBody, filesBase64, fileNames, zohoRecordId, zohoModule, fresh } = body;

    if (!emailType || !buyer?.email || !subject || !emailBody) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Demo buyers imported from a spreadsheet have no CRM record, and in demo mode
    // there is no CRM to link them to — so this requirement is dropped there.
    if (!DEMO_MODE && (!zohoRecordId || !zohoModule)) {
      return NextResponse.json(
        { error: 'Missing zohoRecordId or zohoModule — buyer must be linked to a CRM record' },
        { status: 400 }
      );
    }

    // Reserve a quota slot atomically (check + increment in one transaction) so
    // concurrent sends at the limit can't both pass the check. Rolled back in
    // the catch below if the send never happens.
    quota = db.transaction(() => {
      const q = checkQuota(db);
      if (!q.exceeded) incrementQuota(db, q.today);
      return q;
    })();
    if (quota.exceeded) {
      return NextResponse.json({ error: 'Daily email quota of 100 reached — try again tomorrow' }, { status: 429 });
    }

    // Demo mode stops here: the quota slot is spent and the send is journalled, but
    // no token is fetched, no file is uploaded and no mail leaves. The guard sits
    // above getZohoAccessToken() so a demo deployment cannot send even by accident.
    if (DEMO_MODE) {
      await demoLatency();
      if (dealId && buyer?.id) {
        const deal = db.prepare('SELECT name FROM deals WHERE id = ?').get(dealId) as { name: string } | undefined;
        recordDemoSend(db, {
          dealId: Number(dealId),
          buyerId: Number(buyer.id),
          buyerEmail: buyer.email,
          buyerName: buyer.name,
          dealName: deal?.name ?? '',
          emailType,
          subject,
          body: emailBody,
        });
      }
      return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name} (simulated)` });
    }

    // fresh=true → new inbox thread (resend). Otherwise thread into the latest inbound reply.
    const latestInbound = fresh ? undefined : db.prepare(`
      SELECT zoho_message_id FROM email_events
      WHERE deal_id = ? AND buyer_id = ? AND direction = 'in'
      ORDER BY received_at DESC LIMIT 1
    `).get(dealId, buyer?.id) as { zoho_message_id: string } | undefined;

    const accessToken = await getZohoAccessToken();

    // Upload each file to ZFS in parallel — base64 → encrypted ID → attach → discarded, no disk write.
    const fileIds: string[] = [];
    if (Array.isArray(filesBase64) && Array.isArray(fileNames)) {
      const uploaded = await Promise.all(
        filesBase64.map(async (b64: string, idx: number) => {
          if (b64 && fileNames[idx]) {
            return await uploadToZFS(Buffer.from(b64, 'base64'), fileNames[idx], accessToken);
          }
          return null;
        })
      );
      fileIds.push(...uploaded.filter((id): id is string => !!id));
    }

    await sendZohoMail({
      module: zohoModule,
      recordId: zohoRecordId,
      toEmail: buyer.email,
      toName: buyer.name,
      subject,
      body: emailBody,
      fileIds,
      inReplyToMessageId: latestInbound?.zoho_message_id,
      accessToken,
    });

    return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name}` });

  } catch (error) {
    console.error('[Zoho Mail] Error:', error);
    // Release the reserved quota slot — the email was never sent.
    if (quota && !quota.exceeded) decrementQuota(db, quota.today);
    return NextResponse.json({ error: 'Failed to send email' }, { status: 500 });
  }
}
