
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getSessionUser } from '../../../lib/auth';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { id } = await params;
    const db = getDb();
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
    if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

    const buyers = db.prepare(`
      SELECT b.*,
        (SELECT subject FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_subject,
        (SELECT has_attachment FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_has_attachment
      FROM buyers b WHERE b.deal_id = ?
    `).all(id);
    const log = db.prepare('SELECT * FROM activity_log WHERE deal_id = ? ORDER BY created_at DESC').all(id);

    return NextResponse.json({ deal: { ...deal, buyers }, log });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch deal' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { id } = await params;
    const db = getDb();
    const { name, teaserFile, cimFile, ndaFile, stage, color, emoji, logo, mode } = await req.json();

    const current = db.prepare('SELECT stage FROM deals WHERE id = ?').get(id) as { stage: string } | undefined;

    db.prepare(`
      UPDATE deals SET name = ?, teaser_file = ?, cim_file = ?, nda_file = ?, stage = ?, color = ?, emoji = ?, logo = ?, mode = ?
      WHERE id = ?
    `).run(name, teaserFile || '', cimFile || '', ndaFile || '', stage, color || '', emoji || '', logo || '', mode || 'automatic', id);

    if (current && stage && stage !== current.stage) {
      db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)')
        .run(id, null, 'deal_stage_changed', JSON.stringify({ from: current.stage, to: stage }));
    }

    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
    const buyers = db.prepare(`
      SELECT b.*,
        (SELECT subject FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_subject,
        (SELECT has_attachment FROM email_events WHERE buyer_id = b.id AND direction = 'in' ORDER BY received_at DESC LIMIT 1) AS last_reply_has_attachment
      FROM buyers b WHERE b.deal_id = ?
    `).all(id);

    return NextResponse.json({ deal: { ...(deal as Record<string, unknown>), buyers } });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { id } = await params;
    const db = getDb();
    db.prepare('DELETE FROM deals WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete deal' }, { status: 500 });
  }
}
