import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../lib/db';
import { getSessionUser } from '../../lib/auth';

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const db = getDb();
    const { dealId, name, email, company, zohoRecordId, zohoModule } = await req.json();

    const result = db.prepare(`
      INSERT INTO buyers (deal_id, name, email, company, zoho_record_id, zoho_module)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(dealId, name, email, company || '', zohoRecordId || '', zohoModule || 'Contacts');

    db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)')
      .run(dealId, result.lastInsertRowid, 'buyer_added', JSON.stringify({ name, email, company: company || '' }));

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(result.lastInsertRowid);
    return NextResponse.json({ buyer });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to add buyer' }, { status: 500 });
  }
}
