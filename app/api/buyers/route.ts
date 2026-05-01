import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../lib/db';

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const { dealId, name, email, company, zohoRecordId, zohoModule } = await req.json();

    const result = db.prepare(`
      INSERT INTO buyers (deal_id, name, email, company, zoho_record_id, zoho_module)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(dealId, name, email, company || '', zohoRecordId || '', zohoModule || 'Contacts');

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(result.lastInsertRowid);
    return NextResponse.json({ buyer });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to add buyer' }, { status: 500 });
  }
}
