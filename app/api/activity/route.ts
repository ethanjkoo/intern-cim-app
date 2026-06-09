import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../lib/db';
import { getSessionUser } from '../../lib/auth';

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const dealId = searchParams.get('dealId');
    if (!dealId) return NextResponse.json({ error: 'dealId is required' }, { status: 400 });
    const limit = Math.min(parseInt(searchParams.get('limit') ?? '200', 10), 500);
    const offset = parseInt(searchParams.get('offset') ?? '0', 10);
    const db = getDb();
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
  } catch {
    return NextResponse.json({ error: 'Failed to fetch activity' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { dealId, buyerId, action, details } = await req.json();
    if (!dealId || !action) {
      return NextResponse.json({ error: 'Missing dealId or action' }, { status: 400 });
    }
    const db = getDb();
    db.prepare(
      'INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)'
    ).run(dealId, buyerId ?? null, action, details ?? '');
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to log activity' }, { status: 500 });
  }
}
