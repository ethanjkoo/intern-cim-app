// GET /zoho/campaigns/[listKey]/contacts
// Returns subscribers from a Zoho Campaigns mailing list, formatted as CRM contacts.
//
// Requires OAuth scope: ZohoCampaigns.contact.READ

import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/app/lib/auth';
import { getZohoAccessToken } from '@/app/lib/zoho';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ listKey: string }> }
) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { listKey } = await params;
    const accessToken = await getZohoAccessToken();

    const res = await fetch(
      `https://campaigns.zoho.com/api/v1.1/listsubscribers?resfmt=JSON&listkey=${encodeURIComponent(listKey)}&status=active&fromindex=1&range=1000`,
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
    );
    const data = await res.json();

    if (data.status === 'error') {
      return NextResponse.json(
        { error: data.message || 'Zoho Campaigns error — ensure ZohoCampaigns.contact.READ scope is granted' },
        { status: 500 }
      );
    }

    // id is intentionally empty: Campaigns subscribers are NOT CRM records, and a
    // synthetic id here used to get stored as the buyer's zoho_record_id — sync then
    // hit Zoho with a bogus record id on every run and sends failed with a generic
    // error. Empty id = honest "not CRM-linked" state, which the UI already handles
    // (compose shows a warning, sync skips the buyer).
    const contacts = (data.list_of_details || []).map((s: Record<string, unknown>) => ({
      id: '',
      name: [s.First_Name, s.Last_Name].filter(Boolean).join(' ') || (s.contact_email as string),
      email: s.contact_email as string,
      company: (s.Company as string) || '',
      title: (s.Designation as string) || '',
      module: 'Contacts',
    })).filter((c: { email: string }) => !!c.email);

    return NextResponse.json({ contacts, hasMore: false });
  } catch (error) {
    console.error('[Zoho Campaigns] Subscribers error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch subscribers' },
      { status: 500 }
    );
  }
}
