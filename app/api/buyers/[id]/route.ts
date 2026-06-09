import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getSessionUser } from '../../../lib/auth';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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
    const hasNewReply  = body.hasNewReply   !== undefined ? (body.hasNewReply ? 1 : 0) : current.has_new_reply ?? 0;

    db.prepare(
      'UPDATE buyers SET teaser_status = ?, nda_status = ?, cim_status = ?, reply_type = ?, pinned = ?, last_reply_at = ?, has_new_reply = ? WHERE id = ?'
    ).run(teaserStatus, ndaStatus, cimStatus, replyType, pinned, lastReplyAt, hasNewReply, id);

    const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id);
    return NextResponse.json({ buyer });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update buyer' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { id } = await params;
    const db = getDb();
    const buyer = db.prepare('SELECT id, deal_id, name, email FROM buyers WHERE id = ?').get(id) as { id: number; deal_id: number; name: string; email: string } | undefined;
    if (buyer) {
      db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)')
        .run(buyer.deal_id, buyer.id, 'buyer_deleted', JSON.stringify({ name: buyer.name, email: buyer.email }));
    }
    db.prepare('DELETE FROM buyers WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete buyer' }, { status: 500 });
  }
}
