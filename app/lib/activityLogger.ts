import type Database from 'better-sqlite3';

export const ActivityAction = {
  BUYER_ADDED:           'buyer_added',
  BUYER_DELETED:         'buyer_deleted',
  BUYER_MOVED:           'buyer_moved',
  BUYER_UNPINNED:        'buyer_unpinned',
  BUYER_STATUS_CHANGED:  'buyer_status_changed',
  DEAL_STAGE_CHANGED:    'deal_stage_changed',
  TEASER_SENT:           'teaser_sent',
  TEASER_RESENT:         'teaser_resent',
  NDA_SENT:              'nda_sent',
  CIM_SENT:              'cim_sent',
  THANKYOU_SENT:         'thankyou_sent',
  FOLLOWUP_SENT:         'followup_sent',
  NDA_REDLINE_ACCEPTED:  'nda_redline_accepted',
  NDA_REDLINE_DECLINED:  'nda_redline_declined',
  EMAIL_SYNC_CLASSIFIED: 'email_sync_classified',
  EMAIL_SYNC_DOMAIN_EXP: 'email_sync_domain_expansion',
  SYNC_COMPLETED:        'sync_completed',
  TRANSCRIPT_ADDED:      'transcript_added',
  TRANSCRIPT_DELETED:    'transcript_deleted',
} as const;

export type ActivityAction = typeof ActivityAction[keyof typeof ActivityAction];

export function logActivity(
  db: Database.Database,
  dealId: number | string,
  buyerId: number | null,
  action: ActivityAction | string,
  details: string | Record<string, unknown>,
): void {
  const detailsStr = typeof details === 'string' ? details : JSON.stringify(details);
  db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)')
    .run(dealId, buyerId, action, detailsStr);
}
