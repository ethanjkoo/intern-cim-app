import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = getDb();

    const current = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!current) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

    const body = await req.json();

    const teaserStatus = body.teaserStatus  !== undefined ? body.teaserStatus  : current.teaser_status;
    const ndaStatus    = body.ndaStatus     !== undefined ? body.ndaStatus     : current.nda_status;
    const cimStatus    = body.cimStatus     !== undefined ? body.cimStatus     : current.cim_status;
    const replyType    = body.replyType     !== undefined ? body.replyType     : current.reply_type;
    const pinned       = body.pinned        !== undefined ? (body.pinned ? 1 : 0) : current.pinned ?? 0;
    const lastReplyAt  = body.lastReplyAt   !== undefined ? body.lastReplyAt   : current.last_reply_at;

    db.prepare(
      'UPDATE buyers SET teaser_status = ?, nda_status = ?, cim_status = ?, reply_type = ?, pinned = ?, last_reply_at = ? WHERE id = ?'
    ).run(teaserStatus, ndaStatus, cimStatus, replyType, pinned, lastReplyAt, id);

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
