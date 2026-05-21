import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../lib/db';

export async function GET() {
  try {
    const db = getDb();
    const deals = db.prepare('SELECT * FROM deals ORDER BY created_at DESC').all() as Record<string, unknown>[];
    const buyers = db.prepare(`
      SELECT b.*,
        (SELECT subject FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_subject
      FROM buyers b
    `).all() as Record<string, unknown>[];

    const dealsWithBuyers = deals.map(deal => ({
      ...deal,
      buyers: buyers.filter(b => b.deal_id === deal.id),
    }));

    return NextResponse.json({ deals: dealsWithBuyers });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch deals' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const db = getDb();
    const { name, teaserFile, cimFile, ndaFile } = await req.json();

    const result = db.prepare(`
      INSERT INTO deals (name, teaser_file, cim_file, nda_file)
      VALUES (?, ?, ?, ?)
    `).run(name, teaserFile || '', cimFile || '', ndaFile || '');

    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(result.lastInsertRowid);
    return NextResponse.json({ deal });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create deal' }, { status: 500 });
  }
}