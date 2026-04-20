import { NextRequest, NextResponse } from 'next/server';

const ZOHO_CLIENT_ID = process.env.ZOHO_CLIENT_ID;
const ZOHO_CLIENT_SECRET = process.env.ZOHO_CLIENT_SECRET;
const ZOHO_REFRESH_TOKEN = process.env.ZOHO_REFRESH_TOKEN;
const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;
const ZOHO_FROM_NAME = process.env.ZOHO_FROM_NAME || 'Ardent Advisory Group';

async function getAccessToken(): Promise<string> {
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
  if (!data.access_token) throw new Error(`Failed to get Zoho access token: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function getAccountId(accessToken: string): Promise<string> {
  const res = await fetch('https://mail.zoho.com/api/accounts', {
    headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
  });
  const data = await res.json();
  if (!data.data || data.data.length === 0) throw new Error('No Zoho Mail accounts found');
  return data.data[0].accountId;
}

async function sendEmail({
  accessToken, accountId, to, subject, body,
}: {
  accessToken: string;
  accountId: string;
  to: string;
  subject: string;
  body: string;
}) {
  const res = await fetch(`https://mail.zoho.com/api/accounts/${accountId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fromAddress: ZOHO_FROM_EMAIL,
      toAddress: to,
      subject,
      content: body,
      mailFormat: 'plaintext',
    }),
  });
  const data = await res.json();
  if (data.status?.code !== 200) throw new Error(`Failed to send email: ${JSON.stringify(data)}`);
  return data;
}

export async function POST(req: NextRequest) {
  try {
    if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN || !ZOHO_FROM_EMAIL) {
      return NextResponse.json(
        { error: 'Zoho credentials not configured. Add them to .env.local' },
        { status: 500 }
      );
    }
    const body = await req.json();
    const { emailType, buyer, dealName, subject, emailBody } = body;
    if (!emailType || !buyer?.email || !subject || !emailBody) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }
    const accessToken = await getAccessToken();
    const accountId = await getAccountId(accessToken);
    await sendEmail({ accessToken, accountId, to: buyer.email, subject, body: emailBody });
    console.log(`[Zoho] Sent ${emailType} to ${buyer.name} <${buyer.email}> — deal: ${dealName}`);
    return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name}` });
  } catch (error) {
    console.error('[Zoho] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN || !ZOHO_FROM_EMAIL) {
      return NextResponse.json({ connected: false, message: 'Zoho credentials not configured' });
    }
    const accessToken = await getAccessToken();
    const accountId = await getAccountId(accessToken);
    return NextResponse.json({
      connected: true,
      message: 'Zoho is connected and ready',
      fromEmail: ZOHO_FROM_EMAIL,
      fromName: ZOHO_FROM_NAME,
      accountId,
    });
  } catch (error) {
    return NextResponse.json({
      connected: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    });
  }
}