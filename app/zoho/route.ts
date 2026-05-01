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
import { getDb } from '../lib/db';

const ZOHO_CLIENT_ID = process.env.ZOHO_CLIENT_ID;
const ZOHO_CLIENT_SECRET = process.env.ZOHO_CLIENT_SECRET;
const ZOHO_REFRESH_TOKEN = process.env.ZOHO_REFRESH_TOKEN;
const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

let cachedToken: string | null = null;
let tokenExpiry: number | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && tokenExpiry && Date.now() < tokenExpiry - 300000) {
    console.log('[Zoho] Using cached token');
    return cachedToken;
  }
  console.log('[Zoho] Fetching new token');
  const res = await fetch('https://accounts.zoho.com/oauth/v2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: ZOHO_CLIENT_ID!,
      client_secret: ZOHO_CLIENT_SECRET!,
      refresh_token: ZOHO_REFRESH_TOKEN!,
    }),
  });
  const data = await res.json();
  if (!data.access_token) throw new Error(`Failed to get access token: ${JSON.stringify(data)}`);
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + 55 * 60 * 1000;
  return cachedToken!;
}

async function uploadToZFS(fileBuffer: Buffer, fileName: string, accessToken: string): Promise<string> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(fileBuffer)], { type: 'application/octet-stream' });
  formData.append('file', blob, fileName);

  const res = await fetch('https://content.zoho.com/crm/v2/upload', {
    method: 'POST',
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      feature: 'send_mail',
    },
    body: formData,
  });
  const data = await res.json();
  if (!data.attachment?.[0]?.encrypted_key) {
    throw new Error(`ZFS upload failed: ${JSON.stringify(data)}`);
  }
  return data.attachment[0].encrypted_key as string;
}

async function sendZohoMail(params: {
  module: string;
  recordId: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  encryptedKey?: string;
  fileName?: string;
  accessToken: string;
}): Promise<void> {
  const { module, recordId, toEmail, toName, subject, body, encryptedKey, fileName, accessToken } = params;

  const mailData: Record<string, unknown> = {
    from: { user_name: ZOHO_FROM_NAME, email: ZOHO_FROM_EMAIL },
    to: [{ user_name: toName, email: toEmail }],
    subject,
    content: body,
    mail_format: 'text',
  };

  if (encryptedKey && fileName) {
    mailData.attachments = [{ encrypted_key: encryptedKey, file_name: fileName }];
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
    if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN || !ZOHO_FROM_EMAIL) {
      return NextResponse.json({
        connected: false,
        message: 'Zoho credentials not configured — check .env.local',
        quotaToday: 0,
      });
    }

    const accessToken = await getAccessToken();

    const res = await fetch('https://www.zohoapis.com/crm/v2/users?type=CurrentUser', {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    const data = await res.json();

    if (!data.users?.[0]) {
      throw new Error(`CRM connection failed: ${JSON.stringify(data)}`);
    }

    const db = getDb();
    const today = new Date().toISOString().slice(0, 10);
    const quotaRow = db.prepare('SELECT sent_count FROM email_quota WHERE date = ?').get(today) as { sent_count: number } | undefined;
    const quotaToday = quotaRow?.sent_count ?? 0;

    return NextResponse.json({
      connected: true,
      message: 'Zoho CRM is connected and ready',
      fromEmail: ZOHO_FROM_EMAIL,
      user: data.users[0].full_name,
      quotaToday,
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
    const { emailType, buyer, dealName, subject, emailBody, fileBase64, fileName, zohoRecordId, zohoModule } = body;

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
    const today = new Date().toISOString().slice(0, 10);
    const quotaRow = db.prepare('SELECT sent_count FROM email_quota WHERE date = ?').get(today) as { sent_count: number } | undefined;
    const quotaToday = quotaRow?.sent_count ?? 0;

    if (quotaToday >= 100) {
      return NextResponse.json({ error: 'Daily email quota of 100 reached — try again tomorrow' }, { status: 429 });
    }

    const accessToken = await getAccessToken();

    let encryptedKey: string | undefined;
    if (fileBase64 && fileName) {
      const fileBuffer = Buffer.from(fileBase64, 'base64');
      encryptedKey = await uploadToZFS(fileBuffer, fileName, accessToken);
    }

    await sendZohoMail({
      module: zohoModule,
      recordId: zohoRecordId,
      toEmail: buyer.email,
      toName: buyer.name,
      subject,
      body: emailBody,
      encryptedKey,
      fileName,
      accessToken,
    });

    db.prepare(`
      INSERT INTO email_quota (date, sent_count) VALUES (?, 1)
      ON CONFLICT(date) DO UPDATE SET sent_count = sent_count + 1
    `).run(today);

    console.log(`[Zoho Mail] Sent ${emailType} to ${buyer.name} <${buyer.email}> — deal: ${dealName}`);
    return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name}` });

  } catch (error) {
    console.error('[Zoho Mail] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
