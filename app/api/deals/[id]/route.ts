
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();
    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
    if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

    const buyers = db.prepare('SELECT * FROM buyers WHERE deal_id = ?').all(id);
    const log = db.prepare('SELECT * FROM activity_log WHERE deal_id = ? ORDER BY created_at DESC').all(id);

    return NextResponse.json({ deal: { ...deal, buyers }, log });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch deal' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();
    const { name, teaserFile, cimFile, ndaFile, stage } = await req.json();

    db.prepare(`
      UPDATE deals SET name = ?, teaser_file = ?, cim_file = ?, nda_file = ?, stage = ?
      WHERE id = ?
    `).run(name, teaserFile || '', cimFile || '', ndaFile || '', stage, id);

    const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(id);
    const buyers = db.prepare('SELECT * FROM buyers WHERE deal_id = ?').all(id);

    return NextResponse.json({ deal: { ...(deal as object), buyers } });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update deal' }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();
    db.prepare('DELETE FROM deals WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete deal' }, { status: 500 });
  }
}
