import { NextResponse } from 'next/server';
import { getZohoAccessToken } from '@/app/lib/zoho';

export type ZohoContact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
};

export async function GET() {
  try {
    const accessToken = await getZohoAccessToken();

    const res = await fetch(
      'https://www.zohoapis.com/crm/v2/Contacts' +
        '?fields=Full_Name,Email,Account_Name,Title' +
        '&per_page=200' +
        '&sort_by=Full_Name&sort_order=asc',
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } }
    );

    const data = await res.json();
    console.log(`[Zoho CRM] Contacts fetch — status: ${res.status}, count: ${data.data?.length ?? 0}`);

    if (!data.data) {
      return NextResponse.json({ contacts: [] });
    }

    const contacts: ZohoContact[] = data.data.map((c: Record<string, string>) => ({
      id: c.id,
      name: c.Full_Name ?? '—',
      email: c.Email ?? '',
      company: c.Account_Name ?? '',
      title: c.Title ?? '',
    }));

    return NextResponse.json({ contacts });
  } catch (error) {
    console.error('[Zoho CRM] Contacts error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch contacts' },
      { status: 500 }
    );
  }
}
