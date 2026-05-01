// Required .env.local variables:
//
//   ZOHO_CLIENT_ID       — from Zoho API Console (OAuth client)
//   ZOHO_CLIENT_SECRET   — from Zoho API Console
//   ZOHO_REFRESH_TOKEN   — obtained via Zoho OAuth flow (offline_access scope)
//   ZOHO_FROM_EMAIL      — your Zoho CRM user email (shown in GET response)
//   ZOHO_FROM_NAME       — display name for outgoing emails (default: Ardent Advisory Group)
//
//   RESEND_API_KEY       — from resend.com dashboard
//   RESEND_FROM_EMAIL    — verified sender address in Resend (must match a verified domain)
//                          e.g. deals@ardentadvisory.com
//                          For initial testing only, use: onboarding@resend.dev
//                          (Resend only delivers test emails to the account owner's address)

import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '../lib/email';

const ZOHO_CLIENT_ID = process.env.ZOHO_CLIENT_ID;
const ZOHO_CLIENT_SECRET = process.env.ZOHO_CLIENT_SECRET;
const ZOHO_REFRESH_TOKEN = process.env.ZOHO_REFRESH_TOKEN;
const ZOHO_FROM_EMAIL = process.env.ZOHO_FROM_EMAIL;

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
  if (!data.access_token) throw new Error(`Failed to get access token: ${JSON.stringify(data)}`);
  return data.access_token;
}

export async function GET() {
  try {
    if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN || !ZOHO_FROM_EMAIL) {
      return NextResponse.json({
        connected: false,
        message: 'Zoho credentials not configured — check .env.local',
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

    return NextResponse.json({
      connected: true,
      message: 'Zoho CRM is connected and ready',
      fromEmail: ZOHO_FROM_EMAIL,
      user: data.users[0].full_name,
    });

  } catch (error) {
    return NextResponse.json({
      connected: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { emailType, buyer, dealName, subject, emailBody } = body;

    if (!emailType || !buyer?.email || !subject || !emailBody) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    await sendEmail({
      to: buyer.email,
      toName: buyer.name,
      subject,
      body: emailBody,
    });

    console.log(`[Email] Sent ${emailType} to ${buyer.name} <${buyer.email}> — deal: ${dealName}`);
    return NextResponse.json({ success: true, message: `${emailType} email sent to ${buyer.name}` });

  } catch (error) {
    console.error('[Email] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
