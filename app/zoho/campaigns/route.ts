// GET /zoho/campaigns
// Lists Zoho Campaigns mailing lists so buyers can be imported from them.
//
// Requires OAuth scope: ZohoCampaigns.mailinglists.READ
// Add this scope to your Zoho API Console OAuth app and re-generate the refresh token.

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/app/lib/auth';
import { getZohoAccessToken } from '@/app/lib/zoho';

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const accessToken = await getZohoAccessToken();

    const res = await fetch(
      'https://campaigns.zoho.com/api/v1.1/getmailinglists?resfmt=JSON&range=100&fromindex=1',
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
    );
    const data = await res.json();

    if (data.status === 'error') {
      return NextResponse.json(
        { error: data.message || 'Zoho Campaigns error — ensure ZohoCampaigns.mailinglists.READ scope is granted' },
        { status: 500 }
      );
    }

    const lists = (data.list_of_details || []).map((l: Record<string, unknown>) => ({
      listKey: l.listkey as string,
      name: l.listname as string,
      subscriberCount: Number(l.noofsubscribers) || 0,
    }));

    return NextResponse.json({ lists });
  } catch (error) {
    console.error('[Zoho Campaigns] Lists error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch campaign lists' },
      { status: 500 }
    );
  }
}
