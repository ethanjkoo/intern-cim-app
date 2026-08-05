import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/app/lib/auth';
import { getZohoAccessToken } from '@/app/lib/zoho';
import { DEMO_MODE, demoContactPage } from '@/app/lib/demo';

export type ZohoContact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
  module: string;
};

function parseContact(c: Record<string, unknown>): ZohoContact {
  return {
    id: c.id as string,
    name: (c.Full_Name as string) ?? '—',
    email: (c.Email as string) ?? '',
    company: typeof c.Account_Name === 'object' && c.Account_Name !== null
      ? (c.Account_Name as { name: string }).name
      : (c.Account_Name as string) ?? '',
    title: (c.Title as string) ?? '',
    module: 'Contacts',
  };
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const search   = searchParams.get('search') || '';
    const industry = searchParams.get('industry') || '';
    const page     = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const perPage  = Math.min(200, Math.max(1, parseInt(searchParams.get('per_page') || '50', 10)));

    // Demo mode serves a fixture directory through the same filter/paginate
    // contract, so the CRM picker and /contacts behave identically without a CRM.
    if (DEMO_MODE) {
      return NextResponse.json(demoContactPage({ search, industry, page, perPage }));
    }

    const accessToken = await getZohoAccessToken();

    const fields = 'Full_Name,Email,Account_Name,Title';
    let base: string;

    if (industry) {
      base = `https://www.zohoapis.com/crm/v2/Contacts/search?criteria=(Industry:equals:${encodeURIComponent(industry)})&fields=${fields}`;
    } else if (search) {
      base = `https://www.zohoapis.com/crm/v2/Contacts/search?word=${encodeURIComponent(search)}&fields=${fields}`;
    } else {
      base = `https://www.zohoapis.com/crm/v2/Contacts?fields=${fields}&sort_by=Full_Name&sort_order=asc`;
    }

    const url = `${base}&per_page=${perPage}&page=${page}`;

    const res = await fetch(url, {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    const data = await res.json();

    if (!data.data?.length) {
      return NextResponse.json({ contacts: [], hasMore: false });
    }

    const contacts = data.data.map(parseContact);
    const hasMore = data.info?.more_records === true;

    return NextResponse.json({ contacts, hasMore });
  } catch (error) {
    console.error('[Zoho CRM] Contacts error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch contacts' },
      { status: 500 }
    );
  }
}
