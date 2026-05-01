import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();

    const current = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id) as Record<string, string> | undefined;
    if (!current) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

    const body = await req.json();

    // Merge — only overwrite fields that were explicitly sent
    const teaserStatus = body.teaserStatus ?? current.teaser_status;
    const ndaStatus    = body.ndaStatus    ?? current.nda_status;
    const cimStatus    = body.cimStatus    ?? current.cim_status;

    db.prepare(
      'UPDATE buyers SET teaser_status = ?, nda_status = ?, cim_status = ? WHERE id = ?'
    ).run(teaserStatus, ndaStatus, cimStatus, id);

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id);
    return NextResponse.json({ buyer });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update buyer' }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();
    db.prepare('DELETE FROM buyers WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete buyer' }, { status: 500 });
  }
}
