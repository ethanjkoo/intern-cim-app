// Canonical buyer status vocabularies — the single source of truth for the
// client Buyer type, API validation, and UI. The DB stores these exact strings.
//
// Watch the two "signed" spellings: nda_status uses 'nda_signed' (matching the
// classifier's EmailStatus), while reply_type uses 'signed'. They are different
// axes; mixing them up is what previously made the manual-mode Signed checkbox
// silently fail validation.

export const TEASER_STATUSES = ['pending', 'sent', 'resent'] as const;
export const NDA_STATUSES = ['none', 'sent', 'replied', 'redlined', 'nda_signed', 'declined'] as const;
export const CIM_STATUSES = ['none', 'sent'] as const;
export const REPLY_TYPES = ['', 'signed', 'redlined', 'declined'] as const;

export type TeaserStatus = (typeof TEASER_STATUSES)[number];
export type NdaStatus = (typeof NDA_STATUSES)[number];
export type CimStatus = (typeof CIM_STATUSES)[number];
export type ReplyType = (typeof REPLY_TYPES)[number];
