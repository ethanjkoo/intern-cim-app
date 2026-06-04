import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { classifyEmail, classifyEmailDebug, isAutoReply, subjectMatchesDeal } from '../../../lib/emailClassifier';
import { getSessionUser } from '../../../lib/auth';

interface VirtualEmail {
  subject: string;
  body: string;
  fromEmail: string;
  hasAttachment: boolean;
  receivedAt?: string;
}

interface BuyerRow {
  id: number;
  name: string;
  email: string;
  nda_status: string;
  reply_type: string;
  last_reply_at: string;
  pinned: number;
}

const STATUS_RANK: Record<string, number> = {
  nda_signed: 4, redlined: 3, declined: 2, replied: 1, no_response: 0, none: 0,
};
const REPLY_RANK: Record<string, number> = { signed: 3, redlined: 2, declined: 2 };

function higherStatus(a: string, b: string): string {
  return (STATUS_RANK[a] ?? 0) >= (STATUS_RANK[b] ?? 0) ? a : b;
}

export async function POST(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { dealId, emails } = await req.json() as { dealId: number; emails: VirtualEmail[] };

  if (!dealId || !Array.isArray(emails)) {
    return NextResponse.json({ error: 'dealId and emails array are required' }, { status: 400 });
  }

  const db = getDb();
  const deal = db.prepare('SELECT id, name FROM deals WHERE id = ?').get(dealId) as { id: number; name: string } | undefined;
  if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

  const buyers = db.prepare(
    'SELECT id, name, email, nda_status, reply_type, last_reply_at, pinned FROM buyers WHERE deal_id = ? ORDER BY id ASC'
  ).all(dealId) as BuyerRow[];

  // Classify all emails up front so the UI can show them regardless of buyer match.
  const classifiedEmails = emails.map((email, idx) => {
    const autoReply = isAutoReply(email.subject, email.body);
    const rawStatus = autoReply
      ? 'replied'
      : classifyEmail(email.subject, email.body);
    const status = rawStatus === 'nda_signed' && !email.hasAttachment ? 'replied' : rawStatus;
    const debug = classifyEmailDebug(email.subject, email.body);
    const matchesDeal = subjectMatchesDeal(email.subject, deal.name);

    const finalResult = classifyEmail(email.subject, email.body);
    const usedFullThread = debug.result === 'replied' && finalResult === 'nda_signed';

    return {
      idx,
      subject: email.subject,
      fromEmail: email.fromEmail,
      hasAttachment: email.hasAttachment,
      autoReply,
      matchesDeal,
      rawStatus,
      status,
      pass: usedFullThread ? 2 : 1,
      scores: debug.scores,
      firingRules: debug.firingRules,
    };
  });

  // Simulate per-buyer field updates (in-memory, no DB writes).
  const buyerResults = buyers.map(buyer => {
    // Work on a mutable copy so we can track progressive state changes.
    const state = {
      nda_status: buyer.nda_status,
      reply_type: buyer.reply_type,
      last_reply_at: buyer.last_reply_at,
    };

    const matchedEmails = classifiedEmails.filter(e => e.matchesDeal);
    const changes: Array<{
      emailIdx: number;
      subject: string;
      status: string;
      fieldChanges: Record<string, { from: string; to: string }>;
      skippedPinned: boolean;
    }> = [];

    for (const email of matchedEmails) {
      const fieldChanges: Record<string, { from: string; to: string }> = {};
      const skippedPinned = buyer.pinned === 1;

      if (!skippedPinned) {
        const receivedAt = email.idx.toString(); // deterministic ordering for sim

        // last_reply_at
        if (!state.last_reply_at) {
          fieldChanges.last_reply_at = { from: '', to: '(this email)' };
          state.last_reply_at = receivedAt;
        }

        // reply_type
        const classifiedReplyType =
          email.status === 'nda_signed' ? 'signed' :
          email.status === 'redlined'   ? 'redlined' :
          email.status === 'declined'   ? 'declined' : null;

        if (classifiedReplyType) {
          const currentRank = REPLY_RANK[state.reply_type] ?? 0;
          const newRank = REPLY_RANK[classifiedReplyType] ?? 0;
          const shouldUpdate =
            newRank > currentRank ||
            (newRank === 2 && currentRank === 2 && classifiedReplyType !== state.reply_type);
          if (shouldUpdate) {
            fieldChanges.reply_type = { from: state.reply_type || '(none)', to: classifiedReplyType };
            state.reply_type = classifiedReplyType;
          }
        }

        // nda_status
        const newStatus = higherStatus(email.status, state.nda_status);
        if (newStatus !== state.nda_status && STATUS_RANK[newStatus] > STATUS_RANK['replied']) {
          fieldChanges.nda_status = { from: state.nda_status || 'none', to: newStatus };
          state.nda_status = newStatus;
        }
      }

      if (Object.keys(fieldChanges).length > 0 || skippedPinned) {
        changes.push({ emailIdx: email.idx, subject: email.subject, status: email.status, fieldChanges, skippedPinned });
      }
    }

    return {
      id: buyer.id,
      name: buyer.name,
      email: buyer.email,
      pinned: buyer.pinned === 1,
      currentState: {
        nda_status: buyer.nda_status,
        reply_type: buyer.reply_type,
        last_reply_at: buyer.last_reply_at,
      },
      proposedState: state,
      changes,
      matchedEmailCount: matchedEmails.length,
    };
  });

  return NextResponse.json({
    deal: { id: deal.id, name: deal.name },
    classifiedEmails,
    buyerResults,
  });
}
