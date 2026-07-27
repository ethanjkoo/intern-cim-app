import type { Templates } from './lib/defaultSettings';
import type { TeaserStatus, NdaStatus, CimStatus, ReplyType } from './lib/buyerStatus';

export type Buyer = {
  id?: number;
  name: string;
  email: string;
  company: string;
  // Status unions derive from app/lib/buyerStatus.ts — the same constants the
  // API route validates against, so client and server can't drift again.
  teaserStatus: TeaserStatus;
  ndaStatus: NdaStatus;
  cimStatus: CimStatus;
  zohoRecordId?: string;
  zohoModule?: string;
  lastReplyAt?: string;
  lastReplySubject?: string;
  lastReplyHasAttachment?: boolean;
  replyType?: ReplyType;
  pinned?: boolean;
  hasNewReply?: boolean;
  transcriptCount?: number;
};

export type Transcript = {
  id: number;
  buyerId: number;
  dealId: number;
  title: string;
  content: string;
  source: string;
  createdAt: string;
};

export type CrmContact = {
  id: string;
  name: string;
  email: string;
  company: string;
  title: string;
  module: string;
};

export type Deal = {
  id: number;
  name: string;
  teaserFile: string;
  cimFile: string;
  ndaFile: string;
  buyers: Buyer[];
  stage: 'upload' | 'outreach' | 'nda' | 'complete';
  createdAt: string;
  color: string;
  emoji: string;
  logo: string;
  mode?: 'automatic' | 'manual' | 'hybrid';
};

export type NdaBucket = 'noReply' | 'signed' | 'cimSent' | 'redlined' | 'declined' | 'safebox';

export type Modal =
  | { type: 'deal_mode_select' }
  | { type: 'email_preview'; emailType: 'teaser' | 'nda' | 'cim' | 'thankyou' | 'redline_accept' | 'redline_decline'; buyerIndex?: number }
  | { type: 'compose'; emailType: keyof Templates; buyerIndex: number; fresh?: boolean; editOnly?: boolean }
  | { type: 'send_confirm'; count: number }
  | { type: 'send_success'; count: number }
  | { type: 'send_error' }
  | { type: 'email_templates' }
  | { type: 'redline_confirm'; buyerIndex: number; decision: 'accept' | 'decline' }
  | { type: 'resend_all_confirm' }
  | { type: 'email_chain'; buyerIndex: number }
  | { type: 'transcripts'; buyerIndex: number }
  | null;
