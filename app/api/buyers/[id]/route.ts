import { NextRequest, NextResponse } from 'next/server';
import type Database from 'better-sqlite3';
import { withAuth } from '../../../lib/auth';
import { logActivity } from '../../../lib/activityLogger';
import { TEASER_STATUSES, NDA_STATUSES, CIM_STATUSES, REPLY_TYPES } from '../../../lib/buyerStatus';

type RouteCtx = { params: Promise<{ id: string }> };

const VALID_TEASER_STATUS = new Set<string>(TEASER_STATUSES);
const VALID_NDA_STATUS    = new Set<string>(NDA_STATUSES);
const VALID_CIM_STATUS    = new Set<string>(CIM_STATUSES);
const VALID_REPLY_TYPE    = new Set<string>(REPLY_TYPES);

export const PUT = withAuth(async (req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;

  const current = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!current) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });

  const body = await req.json();

  const teaserStatus = body.teaserStatus !== undefined ? String(body.teaserStatus) : String(current.teaser_status);
  const ndaStatus    = body.ndaStatus    !== undefined ? String(body.ndaStatus)    : String(current.nda_status);
  const cimStatus    = body.cimStatus    !== undefined ? String(body.cimStatus)    : String(current.cim_status);
  const replyType    = body.replyType    !== undefined ? String(body.replyType)    : String(current.reply_type ?? '');

  if (!VALID_TEASER_STATUS.has(teaserStatus)) return NextResponse.json({ error: 'Invalid teaserStatus' }, { status: 400 });
  if (!VALID_NDA_STATUS.has(ndaStatus))       return NextResponse.json({ error: 'Invalid ndaStatus' }, { status: 400 });
  if (!VALID_CIM_STATUS.has(cimStatus))       return NextResponse.json({ error: 'Invalid cimStatus' }, { status: 400 });
  if (!VALID_REPLY_TYPE.has(replyType))       return NextResponse.json({ error: 'Invalid replyType' }, { status: 400 });

  if (body.lastReplyAt !== undefined && typeof body.lastReplyAt !== 'string') {
    return NextResponse.json({ error: 'Invalid lastReplyAt' }, { status: 400 });
  }

  const pinned      = body.pinned      !== undefined ? (body.pinned ? 1 : 0) : current.pinned ?? 0;
  const lastReplyAt = body.lastReplyAt !== undefined ? body.lastReplyAt       : current.last_reply_at;
  const hasNewReply = body.hasNewReply !== undefined ? (body.hasNewReply ? 1 : 0) : current.has_new_reply ?? 0;

  db.prepare(
    'UPDATE buyers SET teaser_status = ?, nda_status = ?, cim_status = ?, reply_type = ?, pinned = ?, last_reply_at = ?, has_new_reply = ? WHERE id = ?'
  ).run(teaserStatus, ndaStatus, cimStatus, replyType, pinned, lastReplyAt, hasNewReply, id);

  const buyer = db.prepare('SELECT * FROM buyers WHERE id = ?').get(id);
  return NextResponse.json({ buyer });
}, 'Failed to update buyer');

export const DELETE = withAuth(async (_req: NextRequest, db: Database.Database, { params }: RouteCtx) => {
  const { id } = await params;
  const buyer = db.prepare('SELECT id, deal_id, name, email FROM buyers WHERE id = ?').get(id) as { id: number; deal_id: number; name: string; email: string } | undefined;
  if (!buyer) return NextResponse.json({ error: 'Buyer not found' }, { status: 404 });
  logActivity(db, buyer.deal_id, buyer.id, 'buyer_deleted', { name: buyer.name, email: buyer.email });
  db.prepare('DELETE FROM buyers WHERE id = ?').run(id);
  return NextResponse.json({ success: true });
}, 'Failed to delete buyer');
