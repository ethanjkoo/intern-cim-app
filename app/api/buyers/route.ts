import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../lib/auth';
import { logActivity } from '../../lib/activityLogger';

export const POST = withAuth(async (req: NextRequest, db: Database.Database) => {
  const { dealId, name, email, company, zohoRecordId, zohoModule } = await req.json();

  if (!dealId || !name || !email) {
    return NextResponse.json({ error: 'dealId, name, and email are required' }, { status: 400 });
  }

  // Idempotent: a double-save (or Save racing a send) re-posts the same buyer.
  // Return the existing row instead of inserting a duplicate.
  const existing = db.prepare('SELECT * FROM buyers WHERE deal_id = ? AND email = ?').get(dealId, email);
  if (existing) return NextResponse.json({ buyer: existing });

  const result = db.prepare(`
    INSERT INTO buyers (deal_id, name, email, company, zoho_record_id, zoho_module)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(dealId, name, email, company || '', zohoRecordId || '', zohoModule || 'Contacts');

  logActivity(db, dealId, result.lastInsertRowid as number, 'buyer_added', { name, email, company: company || '' });

  const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(result.lastInsertRowid);
  return NextResponse.json({ buyer });
}, 'Failed to add buyer');
