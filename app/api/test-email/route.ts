import { NextResponse } from 'next/server';
import { getZohoAccessToken } from '../../lib/zoho';

export async function POST() {
  try {
    const accessToken = await getZohoAccessToken();
    const res = await fetch('https://www.zohoapis.com/crm/v2/users?type=CurrentUser', {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    const data = await res.json();
    if (!data.users?.[0]) {
      throw new Error(`CRM returned unexpected response: ${JSON.stringify(data)}`);
    }
    return NextResponse.json({
      success: true,
      message: `Connected as ${data.users[0].full_name} (${data.users[0].email})`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[test-zoho]', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
