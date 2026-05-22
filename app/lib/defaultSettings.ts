export type EmailTemplate = { subject: string; body: string };

export type Templates = {
  teaser: EmailTemplate;
  nda: EmailTemplate;
  cim: EmailTemplate;
  thankyou: EmailTemplate;
  followup: EmailTemplate;
  redline_accept: EmailTemplate;
  redline_decline: EmailTemplate;
};

export type Company = {
  name: string;
  website: string;
  phone: string;
  address: string;
  signature: string;
};

export const defaultCompany: Company = {
  name: 'Ardent Advisory Group',
  website: '',
  phone: '',
  address: '',
  signature: 'Best regards,\nArdent Advisory Group',
};

export const defaultTemplates: Templates = {
  teaser: {
    subject: 'Confidential — Acquisition Opportunity: [Deal Name]',
    body: `Dear [Buyer Name],\n\nArdent Advisory Group is pleased to present a compelling acquisition opportunity on behalf of a confidential client.\n\nPlease find the attached Teaser for your review. Should you wish to learn more, please reply indicating your interest and we will follow up with a Non-Disclosure Agreement.\n\nThis communication is strictly confidential.\n\n[Signature]`,
  },
  nda: {
    subject: 'Next Steps — NDA for [Deal Name]',
    body: `Dear [Buyer Name],\n\nThank you for your interest in this opportunity. Please find attached a Non-Disclosure Agreement for your review and signature.\n\nOnce executed, we will provide you with the full Confidential Information Memorandum.\n\n[Signature]`,
  },
  cim: {
    subject: 'Confidential Information Memorandum — [Deal Name]',
    body: `Dear [Buyer Name],\n\nThank you for executing the NDA. Please find attached the full Confidential Information Memorandum for your review.\n\nWe look forward to discussing this opportunity further.\n\n[Signature]`,
  },
  thankyou: {
    subject: 'Thank You — [Deal Name] Opportunity',
    body: `Dear [Buyer Name],\n\nThank you for taking the time to consider this opportunity. We understand it may not be the right fit at this time.\n\nWe hope to work together on a future transaction.\n\n[Signature]`,
  },
  followup: {
    subject: 'Following Up — [Deal Name]',
    body: `Dear [Buyer Name],\n\nI wanted to follow up on my previous email regarding [Deal Name].\n\nPlease let us know if you have had a chance to review the materials or if you have any questions — we would be happy to discuss further.\n\n[Signature]`,
  },
  redline_accept: {
    subject: 'Re: NDA — [Deal Name] (Redlines Accepted)',
    body: `Dear [Buyer Name],\n\nThank you for your revisions. We have reviewed your redlines and are pleased to accept the changes as proposed.\n\nWe look forward to moving forward with this opportunity.\n\n[Signature]`,
  },
  redline_decline: {
    subject: 'Re: NDA — [Deal Name] (Redlines Declined)',
    body: `Dear [Buyer Name],\n\nThank you for your revisions. After careful review, we are unable to accept the proposed changes and would ask that you execute the agreement as originally presented.\n\nPlease don't hesitate to reach out if you have any questions.\n\n[Signature]`,
  },
};
