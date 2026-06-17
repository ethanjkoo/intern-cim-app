import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../lib/auth';

export const GET = withAuth(async (req: NextRequest, db: Database.Database) => {
  const { searchParams } = new URL(req.url);
  const dealId = searchParams.get('dealId');
  if (!dealId) return NextResponse.json({ error: 'dealId is required' }, { status: 400 });
  const limitRaw = parseInt(searchParams.get('limit') ?? '200', 10);
  const offsetRaw = parseInt(searchParams.get('offset') ?? '0', 10);
  const limit = Math.min(isNaN(limitRaw) ? 200 : Math.max(1, limitRaw), 500);
  const offset = isNaN(offsetRaw) ? 0 : Math.max(0, offsetRaw);
  const entries = db.prepare(`
    SELECT a.id, a.deal_id AS dealId, a.buyer_id AS buyerId,
           b.name AS buyerName,
           a.action, a.details, a.created_at AS createdAt
    FROM activity_log a
    LEFT JOIN buyers b ON b.id = a.buyer_id
    WHERE a.deal_id = ?
    ORDER BY a.created_at DESC
    LIMIT ? OFFSET ?
  `).all(dealId, limit, offset);
  return NextResponse.json(entries);
}, 'Failed to fetch activity');

export const POST = withAuth(async (req: NextRequest, db: Database.Database) => {
  const { dealId, buyerId, action, details } = await req.json();
  if (!dealId || !action) {
    return NextResponse.json({ error: 'Missing dealId or action' }, { status: 400 });
  }
  db.prepare(
    'INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)'
  ).run(dealId, buyerId ?? null, action, details ?? '');
  return NextResponse.json({ success: true });
}, 'Failed to log activity');
