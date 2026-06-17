import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { getBuyersWithLastReply } from '../../../lib/db';
import { withAuth } from '../../../lib/auth';
import { logActivity } from '../../../lib/activityLogger';

type RouteCtx = { params: Promise<{ id: string }> };

export const GET = withAuth(async (_req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
  if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

  const buyers = getBuyersWithLastReply(db, id);
  const log = db.prepare('SELECT * FROM activity_log WHERE deal_id = ? ORDER BY created_at DESC').all(id);

  return NextResponse.json({ deal: { ...deal, buyers }, log });
}, 'Failed to fetch deal');

export const PUT = withAuth(async (req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const { name, teaserFile, cimFile, ndaFile, stage, color, emoji, logo, mode } = await req.json();

  const current = db.prepare('SELECT stage FROM deals WHERE id = ?').get(id) as { stage: string } | undefined;

  db.prepare(`
    UPDATE deals SET name = ?, teaser_file = ?, cim_file = ?, nda_file = ?, stage = ?, color = ?, emoji = ?, logo = ?, mode = ?
    WHERE id = ?
  `).run(name, teaserFile || '', cimFile || '', ndaFile || '', stage, color || '', emoji || '', logo || '', mode || 'automatic', id);

  if (current && stage && stage !== current.stage) {
    logActivity(db, id, null, 'deal_stage_changed', { from: current.stage, to: stage });
  }

  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
  const buyers = getBuyersWithLastReply(db, id);

  return NextResponse.json({ deal: { ...(deal as Record<string, unknown>), buyers } });
}, 'Failed to update deal');

export const DELETE = withAuth(async (_req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const result = db.prepare('DELETE FROM deals WHERE id = ?').run(id);
  if (result.changes === 0) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}, 'Failed to delete deal');
