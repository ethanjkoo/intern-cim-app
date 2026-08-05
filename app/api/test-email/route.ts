import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '../../lib/auth';
import { getZohoAccessToken } from '../../lib/zoho';
import { DEMO_MODE, DEMO_CRM_USER, DEMO_FROM_EMAIL } from '../../lib/demo';

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    if (DEMO_MODE) {
      return NextResponse.json({
        success: true,
        message: `Demo mode — simulated connection as ${DEMO_CRM_USER} (${DEMO_FROM_EMAIL})`,
      });
    }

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
