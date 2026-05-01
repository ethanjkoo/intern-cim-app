import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../lib/db';

export async function POST(req: NextRequest) {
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
