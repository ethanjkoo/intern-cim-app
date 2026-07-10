import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../lib/auth';

export const GET = withAuth(async (_req: NextRequest, db: Database.Database) => {
  const deals = db.prepare('SELECT * FROM deals ORDER BY created_at DESC').all() as Record<string, unknown>[];
  const buyers = db.prepare(`
    SELECT b.*,
      (SELECT subject FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_subject,
      (SELECT has_attachment FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_has_attachment
    FROM buyers b
  `).all() as Record<string, unknown>[];

  const buyersByDeal = new Map<unknown, Record<string, unknown>[]>();
  for (const b of buyers) {
    const list = buyersByDeal.get(b.deal_id);
    if (list) list.push(b); else buyersByDeal.set(b.deal_id, [b]);
  }

  const dealsWithBuyers = deals.map(deal => ({
    ...deal,
    buyers: buyersByDeal.get(deal.id) ?? [],
  }));

  return NextResponse.json({ deals: dealsWithBuyers });
}, 'Failed to fetch deals');

const VALID_MODES = new Set(['automatic', 'manual', 'hybrid']);

export const POST = withAuth(async (req: NextRequest, db: Database.Database) => {
  const { name, teaserFile, cimFile, ndaFile, color, emoji, logo, mode } = await req.json();

  const result = db.prepare(`
    INSERT INTO deals (name, teaser_file, cim_file, nda_file, color, emoji, logo, mode)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, teaserFile || '', cimFile || '', ndaFile || '', color || '', emoji || '', logo || '',
    VALID_MODES.has(mode) ? mode : 'automatic');

  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(result.lastInsertRowid);
  return NextResponse.json({ deal });
}, 'Failed to create deal');
