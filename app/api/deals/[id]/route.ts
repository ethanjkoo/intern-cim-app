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

const VALID_STAGES = new Set(['upload', 'outreach', 'nda', 'complete']);
const VALID_MODES  = new Set(['automatic', 'manual', 'hybrid']);

export const PUT = withAuth(async (req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const body = await req.json();

  const current = db.prepare('SELECT * FROM deals WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!current) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

  // Partial update: fields absent from the body keep their current value.
  const pick = (key: string, col: string) => body[key] !== undefined ? String(body[key]) : String(current[col] ?? '');
  const name       = pick('name', 'name');
  const teaserFile = pick('teaserFile', 'teaser_file');
  const cimFile    = pick('cimFile', 'cim_file');
  const ndaFile    = pick('ndaFile', 'nda_file');
  const stage      = pick('stage', 'stage');
  const color      = pick('color', 'color');
  const emoji      = pick('emoji', 'emoji');
  const logo       = pick('logo', 'logo');
  const mode       = pick('mode', 'mode') || 'automatic';

  if (!name.trim()) return NextResponse.json({ error: 'name cannot be empty' }, { status: 400 });
  if (!VALID_STAGES.has(stage)) return NextResponse.json({ error: 'Invalid stage' }, { status: 400 });
  if (!VALID_MODES.has(mode))   return NextResponse.json({ error: 'Invalid mode' }, { status: 400 });

  db.prepare(`
    UPDATE deals SET name = ?, teaser_file = ?, cim_file = ?, nda_file = ?, stage = ?, color = ?, emoji = ?, logo = ?, mode = ?
    WHERE id = ?
  `).run(name, teaserFile, cimFile, ndaFile, stage, color, emoji, logo, mode, id);

  if (stage !== current.stage) {
    logActivity(db, id, null, 'deal_stage_changed', { from: String(current.stage), to: stage });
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
