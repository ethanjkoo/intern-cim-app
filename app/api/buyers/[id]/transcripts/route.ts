import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../../../lib/auth';
import { logActivity, ActivityAction } from '../../../../lib/activityLogger';

type RouteCtx = { params: Promise<{ id: string }> };

// Cap stored transcript text to keep the SQLite row sane (~2 MB of text).
const MAX_CONTENT_LENGTH = 2_000_000;

export const GET = withAuth(async (_req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const transcripts = db
    .prepare('SELECT id, buyer_id, deal_id, title, content, source, created_at FROM transcripts WHERE buyer_id = ? ORDER BY created_at DESC, id DESC')
    .all(id);
  return NextResponse.json({ transcripts });
}, 'Failed to fetch transcripts');

export const POST = withAuth(async (req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;

  const buyer = db.prepare('SELECT id, deal_id, name FROM buyers WHERE id = ?').get(id) as
    | { id: number; deal_id: number; name: string }
    | undefined;
  if (!buyer) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

  const body = await req.json();
  const content = typeof body.content === 'string' ? body.content : '';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim() : 'manual';
  const externalId = typeof body.externalId === 'string' ? body.externalId : '';

  if (!content.trim()) return NextResponse.json({ error: 'Transcript content is empty' }, { status: 400 });
  if (content.length > MAX_CONTENT_LENGTH) return NextResponse.json({ error: 'Transcript is too large' }, { status: 400 });

  const result = db
    .prepare('INSERT INTO transcripts (buyer_id, deal_id, title, content, source, external_id) VALUES (?, ?, ?, ?, ?, ?)')
    .run(buyer.id, buyer.deal_id, title, content, source, externalId);

  logActivity(db, buyer.deal_id, buyer.id, ActivityAction.TRANSCRIPT_ADDED, { title: title || '(untitled)', source });

  const transcript = db
    .prepare('SELECT id, buyer_id, deal_id, title, content, source, created_at FROM transcripts WHERE id = ?')
    .get(result.lastInsertRowid);
  return NextResponse.json({ transcript });
}, 'Failed to add transcript');
