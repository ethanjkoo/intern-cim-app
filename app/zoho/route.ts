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
import { getDb, checkQuota, incrementQuota } from '../lib/db';
import { getZohoAccessToken } from '../lib/zoho';

const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

async function uploadToZFS(fileBuffer: Buffer, fileName: string, accessToken: string): Promise<string> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(fileBuffer)], { type: 'application/octet-stream' });
  formData.append('file', blob, fileName);

  const res = await fetch('https://www.zohoapis.com/crm/v8/files', {
    method: 'POST',
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
    },
    body: formData,
  });
  const data = await res.json();
  const fileId = data.data?.[0]?.details?.id;
  if (!fileId) {
    throw new Error(`ZFS upload failed: ${JSON.stringify(data)}`);
  }
  return fileId as string;
}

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

export async function GET() {
  try {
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
      throw new Error(`CRM connection failed: ${JSON.stringify(data)}`);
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
    return NextResponse.json({
      connected: false,
      message: error instanceof Error ? error.message : 'Connection failed',
      quotaToday: 0,
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { emailType, buyer, dealId, dealName, subject, emailBody, filesBase64, fileNames, zohoRecordId, zohoModule, fresh } = body;

    if (!emailType || !buyer?.email || !subject || !emailBody) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!zohoRecordId || !zohoModule) {
      return NextResponse.json(
        { error: 'Missing zohoRecordId or zohoModule — buyer must be linked to a CRM record' },
        { status: 400 }
      );
    }

    const db = getDb();
    const quota = checkQuota(db);
    if (quota.exceeded) {
      return NextResponse.json({ error: 'Daily email quota of 100 reached — try again tomorrow' }, { status: 429 });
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
      await Promise.all(
        filesBase64.map(async (b64: string, idx: number) => {
          if (b64 && fileNames[idx]) {
            const id = await uploadToZFS(Buffer.from(b64, 'base64'), fileNames[idx], accessToken);
            fileIds.push(id);
          }
        })
      );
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

    incrementQuota(db, quota.today);

    console.log(`[Zoho Mail] Sent ${emailType} to ${buyer.name} <${buyer.email}> — deal: ${dealName} (id: ${dealId})`);
    return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name}` });

  } catch (error) {
    console.error('[Zoho Mail] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
