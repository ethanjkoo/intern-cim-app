import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getSessionUser } from '../../../lib/auth';

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const buyerIdRaw = parseInt(searchParams.get('buyerId') ?? '', 10);
  if (!buyerIdRaw || isNaN(buyerIdRaw)) return NextResponse.json({ error: 'buyerId required' }, { status: 400 });

  const db = getDb();
  const buyerExists = db.prepare('SELECT id FROM buyers WHERE id = ?').get(buyerIdRaw);
  if (!buyerExists) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

  const buyerId = buyerIdRaw;

  const events = db.prepare(`
    SELECT id, direction, classified_status, subject, received_at, has_attachment, from_email, body
    FROM email_events
    WHERE buyer_id = ?
    ORDER BY received_at ASC, created_at ASC
  `).all(buyerId) as {
    id: number;
    direction: 'in' | 'out';
    classified_status: string;
    subject: string;
    received_at: string;
    has_attachment: number;
    from_email: string;
    body: string;
  }[];

  return NextResponse.json({ events });
}
