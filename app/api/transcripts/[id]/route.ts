import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../../lib/auth';
import { logActivity, ActivityAction } from '../../../lib/activityLogger';

type RouteCtx = { params: Promise<{ id: string }> };

export const DELETE = withAuth(async (_req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;

  const transcript = db
    .prepare('SELECT id, buyer_id, deal_id, title FROM transcripts WHERE id = ?')
    .get(id) as { id: number; buyer_id: number; deal_id: number; title: string } | undefined;
  if (!transcript) return NextResponse.json({ error: 'Transcript not found' }, { status: 404 });

  db.prepare('DELETE FROM transcripts WHERE id = ?').run(id);
  logActivity(db, transcript.deal_id, transcript.buyer_id, ActivityAction.TRANSCRIPT_DELETED, { title: transcript.title || '(untitled)' });

  return NextResponse.json({ success: true });
}, 'Failed to delete transcript');
