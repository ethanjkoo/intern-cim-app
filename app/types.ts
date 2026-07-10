import type { Templates } from './lib/defaultSettings';

export type Buyer = {
  id?: number;
  name: string;
  email: string;
  company: string;
  // Must stay in sync with VALID_TEASER_STATUS in app/api/buyers/[id]/route.ts
  teaserStatus: 'pending' | 'sent' | 'resent';
  ndaStatus: 'none' | 'sent' | 'signed' | 'declined';
  cimStatus: 'none' | 'sent';
  zohoRecordId?: string;
  zohoModule?: string;
  lastReplyAt?: string;
  lastReplySubject?: string;
  lastReplyHasAttachment?: boolean;
  replyType?: 'signed' | 'redlined' | 'declined' | '';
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
