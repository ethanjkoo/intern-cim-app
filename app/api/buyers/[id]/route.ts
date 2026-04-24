import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const db = getDb();
    const { teaserStatus, ndaStatus, cimStatus } = await req.json();

    db.prepare(`
      UPDATE buyers SET teaser_status = ?, nda_status = ?, cim_status = ?
      WHERE id = ?
    `).run(teaserStatus, ndaStatus, cimStatus, params.id);

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(params.id);
    return NextResponse.json({ buyer });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update buyer' }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const db = getDb();
    db.prepare('DELETE FROM buyers WHERE id = ?').run(params.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete buyer' }, { status: 500 });
  }
}