import type Database from 'better-sqlite3';
import { classifyEmail, isAutoReply } from './emailClassifier';

export interface ZohoEmail {
  message_id: string;
  subject: string;
  content: string;
  sent: boolean;
  from: { email: string; user_name: string };
  time: string;
  attachments?: Array<unknown>;
  attachment?: Array<unknown> | Record<string, unknown>;
  has_attachment?: boolean | number;
  attachment_count?: number;
}

export interface BuyerRow {
  id: number;
  deal_id: number;
  name: string;
  email: string;
  zoho_record_id: string;
  zoho_module: string;
  nda_status: string;
  last_reply_at: string;
  reply_type: string;
  pinned: number;
}

export interface SyncDeps {
  insertEvent: Database.Statement;
  insertActivity: Database.Statement;
  updateNdaStatus: Database.Statement;
  updateReplyStamp: Database.Statement;
  setReplyType: Database.Statement;
  setHasNewReply: Database.Statement;
  REPLY_RANK: Record<string, number>;
  STATUS_RANK: Record<string, number>;
  higherStatus: (a: string, b: string) => string;
}

export const STATUS_RANK: Record<string, number> = {
  nda_signed: 4, redlined: 3, declined: 2, replied: 1, no_response: 0, none: 0,
};

export const REPLY_RANK: Record<string, number> = {
  signed: 3, redlined: 2, declined: 2,
};

export function higherStatus(a: string, b: string): string {
  return (STATUS_RANK[a] ?? 0) >= (STATUS_RANK[b] ?? 0) ? a : b;
}

export function resolveAttachment(email: ZohoEmail): boolean {
  return (
    (Array.isArray(email.attachments) && email.attachments.length > 0) ||
    (Array.isArray(email.attachment) && email.attachment.length > 0) ||
    email.has_attachment === true || email.has_attachment === 1 ||
    (typeof email.attachment_count === 'number' && email.attachment_count > 0)
  );
}

export function resolveClassification(
  subject: string,
  body: string,
  hasAttachment: boolean,
): { status: string; classifiedReplyType: 'signed' | 'redlined' | 'declined' | null } {
  const autoReply = isAutoReply(subject, body);
  const rawStatus = autoReply ? 'replied' : classifyEmail(subject, body);
  // nda_signed keywords without an attachment → route to safebox for manual review
  const status = rawStatus === 'nda_signed' && !hasAttachment ? 'replied' : rawStatus;
  const classifiedReplyType =
    status === 'nda_signed' ? 'signed' :
    status === 'redlined'   ? 'redlined' :
    status === 'declined'   ? 'declined' :
    null;
  return { status, classifiedReplyType };
}

/**
 * Runs the sync transaction for a single new (unseen) email matched to a buyer.
 * Shared between the main buyer loop and the domain-expansion loop — the two
 * differ only in `fromEmail`, `activityAction`, `activityDetails`, and whether
 * a reply-type update should add to `updatedBuyerIds`.
 */
export function runSyncTransaction(
  db: Database.Database,
  params: {
    messageId: string;
    dealId: number;
    buyer: BuyerRow;
    status: string;
    classifiedReplyType: 'signed' | 'redlined' | 'declined' | null;
    subject: string;
    receivedAt: string;
    hasAttachment: boolean;
    fromEmail: string;
    activityAction: string;
    activityDetails: Record<string, unknown>;
    updatedBuyerIds: Set<number>;
    addToUpdatedOnClassify: boolean;
  },
  deps: SyncDeps,
): void {
  db.transaction(() => {
    const {
      messageId, dealId, buyer, status, classifiedReplyType,
      subject, receivedAt, hasAttachment, fromEmail,
      activityAction, activityDetails,
      updatedBuyerIds, addToUpdatedOnClassify,
    } = params;

    deps.insertEvent.run(
      messageId, dealId, buyer.id, 'in', status,
      subject, receivedAt, hasAttachment ? 1 : 0, fromEmail,
    );

    // Pinned buyers are manually classified — skip all field updates so
    // sync can never overwrite a manual placement.
    if (buyer.pinned) return;

    deps.updateReplyStamp.run(receivedAt, buyer.id, receivedAt);

    if (classifiedReplyType) {
      const currentRank = deps.REPLY_RANK[buyer.reply_type] ?? 0;
      const newRank = deps.REPLY_RANK[classifiedReplyType] ?? 0;
      const shouldUpdate =
        newRank > currentRank ||
        (newRank === 2 && currentRank === 2 && classifiedReplyType !== buyer.reply_type);
      if (shouldUpdate) {
        deps.setReplyType.run(classifiedReplyType, buyer.id);
        deps.setHasNewReply.run(0, buyer.id);
        buyer.reply_type = classifiedReplyType;
        deps.insertActivity.run(dealId, buyer.id, activityAction, JSON.stringify(activityDetails));
        if (addToUpdatedOnClassify) updatedBuyerIds.add(buyer.id);
      }
    } else if (buyer.reply_type) {
      // Low-signal email for an already-classified buyer — flag it for attention
      deps.setHasNewReply.run(1, buyer.id);
    }

    const newStatus = deps.higherStatus(status, buyer.nda_status);
    if (newStatus !== buyer.nda_status && deps.STATUS_RANK[newStatus] > deps.STATUS_RANK['replied']) {
      deps.updateNdaStatus.run(newStatus, buyer.id);
      buyer.nda_status = newStatus;
      updatedBuyerIds.add(buyer.id);
    } else if (!buyer.last_reply_at || buyer.last_reply_at < receivedAt) {
      if (!buyer.last_reply_at) updatedBuyerIds.add(buyer.id);
      buyer.last_reply_at = receivedAt;
    }
  })();
}
