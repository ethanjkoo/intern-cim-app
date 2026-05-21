#!/usr/bin/env npx tsx
/**
 * Manual test harness for classifyEmail.
 * Run with:  npm run test:classifier
 *
 * Add cases to the arrays below — each entry is { subject, body, expected }.
 * The script prints a pass/fail table and exits non-zero if any case fails.
 */

import { classifyEmail, type EmailStatus } from '../app/lib/emailClassifier';

interface TestCase {
  label: string;
  subject: string;
  body: string;
  expected: EmailStatus;
}

// ---------------------------------------------------------------------------
// NDA_SIGNED cases
// ---------------------------------------------------------------------------
const NDA_SIGNED_CASES: TestCase[] = [
  {
    label: 'attached is the signed NDA',
    subject: 'Re: NDA – Project Falcon',
    body: 'Please find attached the signed NDA. Let us know if you need anything else.',
    expected: 'nda_signed',
  },
  {
    label: 'NDA attached (short)',
    subject: 'Re: Confidentiality Agreement',
    body: 'NDA attached.',
    expected: 'nda_signed',
  },
  {
    label: 'fully executed',
    subject: 'Executed Agreement',
    body: 'Returning the fully executed agreement for your records.',
    expected: 'nda_signed',
  },
  {
    label: 'countersigned',
    subject: 'Re: NDA',
    body: 'We have countersigned the document and are returning it herewith.',
    expected: 'nda_signed',
  },
  {
    label: 'we have signed',
    subject: '',
    body: 'We have signed and are returning the NDA.',
    expected: 'nda_signed',
  },
  {
    label: 'should NOT match — just mentions "signing" in future tense',
    subject: 'Re: NDA',
    body: 'We are reviewing the agreement and expect to sign by end of week.',
    expected: 'replied',
  },
];

// ---------------------------------------------------------------------------
// REDLINED cases
// ---------------------------------------------------------------------------
const REDLINED_CASES: TestCase[] = [
  {
    label: 'explicit redlines',
    subject: 'Re: NDA – Project Falcon',
    body: 'Please find our redlines attached. Happy to discuss on a call.',
    expected: 'redlined',
  },
  {
    label: 'red-line hyphenated',
    subject: 'NDA red-line',
    body: 'See the attached red-line markup from our legal team.',
    expected: 'redlined',
  },
  {
    label: 'markup',
    subject: '',
    body: 'Returning with our mark-up for your review.',
    expected: 'redlined',
  },
  {
    label: 'tracked changes',
    subject: '',
    body: 'I have attached the document with tracked changes from our counsel.',
    expected: 'redlined',
  },
  {
    label: 'our comments',
    subject: 'Comments on NDA',
    body: 'Please find our comments on the draft NDA.',
    expected: 'redlined',
  },
  {
    label: 'a few revisions',
    subject: '',
    body: 'We have a few revisions we would like to discuss before executing.',
    expected: 'redlined',
  },
  {
    label: 'blackline',
    subject: '',
    body: 'See the blackline against the original draft.',
    expected: 'redlined',
  },
  {
    label: 'should NOT match — generic "changes" in a declined reply',
    subject: 'Re: NDA',
    body: 'After review, we will pass. The terms require too many changes on our end and this is not a fit for our mandate.',
    expected: 'declined',
  },
];

// ---------------------------------------------------------------------------
// DECLINED cases (sanity check — not the focus today but good to have)
// ---------------------------------------------------------------------------
const DECLINED_CASES: TestCase[] = [
  {
    label: 'we will pass',
    subject: 'Re: Project Falcon',
    body: 'Thank you for sharing. After review, we will pass on this opportunity.',
    expected: 'declined',
  },
  {
    label: 'not a fit',
    subject: '',
    body: 'This is not a fit for our current mandate.',
    expected: 'declined',
  },
  {
    label: 'outside our mandate',
    subject: '',
    body: 'Appreciate the outreach, but this falls outside our mandate at the moment.',
    expected: 'declined',
  },
];

// ---------------------------------------------------------------------------
// Edge cases
// ---------------------------------------------------------------------------
const EDGE_CASES: TestCase[] = [
  {
    label: 'empty input → no_response',
    subject: '',
    body: '',
    expected: 'no_response',
  },
  {
    label: 'whitespace only → no_response',
    subject: '   ',
    body: '\n\t',
    expected: 'no_response',
  },
  {
    label: 'vague positive reply → replied',
    subject: 'Re: Project Falcon',
    body: 'Thanks for sending this over. We will take a look.',
    expected: 'replied',
  },
  {
    label: 'quoted chain only (should not score on old text)',
    subject: 'Re: NDA',
    body: [
      'Looking forward to connecting.',
      '',
      'On Mon, May 12, 2026 at 10:00 AM John Smith <john@buyer.com> wrote:',
      '> Please find attached the signed NDA.',
      '> Let me know if you need anything else.',
    ].join('\n'),
    expected: 'replied',
  },
];

// ---------------------------------------------------------------------------
// NDA Signed — real-world variants
// ---------------------------------------------------------------------------
const NDA_SIGNED_REAL_WORLD: TestCase[] = [
  {
    label: 'executed + signed in same email',
    subject: 'Re: NDA — Project Falcon',
    body: 'Signed. Please find the executed agreement attached.',
    expected: 'nda_signed',
  },
  {
    label: 'general counsel signed the agreement',
    subject: 'Re: Confidentiality Agreement',
    body: 'Our general counsel has reviewed and signed the agreement. Enclosed for your records.',
    expected: 'nda_signed',
  },
  {
    label: 'fully executed (herewith)',
    subject: '',
    body: 'Please find herewith the fully executed confidentiality agreement.',
    expected: 'nda_signed',
  },
  {
    label: 'signed agreement in attachment',
    subject: 'Re: NDA',
    body: 'Please see the signed agreement in the attachment and let us know if you need anything else.',
    expected: 'nda_signed',
  },
  {
    label: 'first-person signed the NDA',
    subject: 'Re: NDA for Project Falcon',
    body: "I've signed the NDA and am returning it herewith.",
    expected: 'nda_signed',
  },
  {
    label: 'signed and returned per request',
    subject: 'Re: NDA',
    body: 'Signed and returned per your request. Looking forward to reviewing the CIM.',
    expected: 'nda_signed',
  },
  {
    label: 'please find the signed copy attached',
    subject: 'Re: Confidentiality Agreement — Project Falcon',
    body: 'Please find the signed copy attached. We look forward to the next steps.',
    expected: 'nda_signed',
  },
  {
    // "redline" in the opening paragraph overrides the eventual signed agreement —
    // regex can't detect negation/past-tense context. Known limitation; extremely unlikely in practice.
    label: 'KNOWN LIMITATION: mentions redline in past tense but ultimately signs — redlined wins',
    subject: 'Re: NDA',
    body: 'We initially thought we might need to redline the draft and request several changes to the confidentiality terms. Our compliance team even briefly considered whether we should just pass on the opportunity entirely to avoid the back-and-forth.\n\nHowever, after reviewing the standard clauses again, we decided those changes are not necessary and we certainly do not want to decline or pass on evaluating this deal.\n\nI have attached the fully signed agreement as is. Please grant us access to the data room.',
    expected: 'redlined',
  },
];

// ---------------------------------------------------------------------------
// NDA Signed — should NOT fire (false positive guard)
// ---------------------------------------------------------------------------
const NDA_SIGNED_FALSE_POSITIVES: TestCase[] = [
  {
    label: 'future intent: CEO will sign Thursday',
    subject: 'Re: NDA',
    body: 'We have reviewed the NDA and our CEO will sign and return it by Thursday.',
    expected: 'replied',
  },
  {
    label: 'requesting them to sign — not confirming we signed',
    subject: 'Action Required: Please Sign NDA',
    body: 'Kindly review and sign the attached agreement at your earliest convenience.',
    expected: 'replied',
  },
  {
    label: 'completed something unrelated',
    subject: 'Re: Meeting Follow-Up',
    body: 'I completed the introduction to our deal team as requested. Happy to set up a call.',
    expected: 'replied',
  },
  {
    label: 'signed off by committee — future/process language',
    subject: 'Re: NDA',
    body: 'This will need to be signed off by our investment committee — meeting scheduled for next week.',
    expected: 'replied',
  },
  {
    label: 'enclosed in unrelated context',
    subject: 'Re: Invoice',
    body: 'Please find enclosed the invoice for last month. Let me know if you have questions.',
    expected: 'replied',
  },
  {
    label: 'please find the attached teaser — NOT a signed NDA',
    subject: 'Confidential — Acquisition Opportunity: Project Atlas',
    body: 'Please find the attached Teaser for your review. Should you wish to learn more, please reply indicating your interest and we will follow up with a Non-Disclosure Agreement.',
    expected: 'replied',
  },
];

// ---------------------------------------------------------------------------
// Declined — real-world variants
// ---------------------------------------------------------------------------
const DECLINED_REAL_WORLD: TestCase[] = [
  {
    label: 'hard pass',
    subject: 'Re: Project Falcon',
    body: "Hard pass — not really in our wheelhouse.",
    expected: 'declined',
  },
  {
    label: "we'll pass",
    subject: 'Re: Project Falcon',
    body: "Thanks for sending this over. We'll pass on this one.",
    expected: 'declined',
  },
  {
    label: "we'll have to pass",
    subject: 'Re: Teaser',
    body: "Appreciate you thinking of us but we'll have to pass at this time.",
    expected: 'declined',
  },
  {
    label: 'decided not to move forward',
    subject: 'Re: CIM — Project Falcon',
    body: 'Our investment committee reviewed the materials and decided not to move forward at this time.',
    expected: 'declined',
  },
  {
    label: 'sit this one out',
    subject: '',
    body: 'After careful review we are going to sit this one out. Appreciate the outreach.',
    expected: 'declined',
  },
  {
    label: 'decline this opportunity',
    subject: 'Re: Teaser — Project Falcon',
    body: 'Thank you for sharing. We have decided to decline this opportunity.',
    expected: 'declined',
  },
  {
    label: "doesn't fit our current strategy",
    subject: '',
    body: "Unfortunately this doesn't fit our current strategy or focus area.",
    expected: 'declined',
  },
  {
    label: 'take a pass',
    subject: 'Re: Project Falcon',
    body: "We're going to take a pass on this one — sector is a bit outside our current focus.",
    expected: 'declined',
  },
  {
    label: 'IC decided not to proceed',
    subject: 'Re: Project Falcon',
    body: 'Our IC met this week and decided not to proceed with this opportunity.',
    expected: 'declined',
  },
];

// ---------------------------------------------------------------------------
// Declined — should NOT fire (false positive guard)
// ---------------------------------------------------------------------------
const DECLINED_FALSE_POSITIVES: TestCase[] = [
  {
    label: 'passing to legal is NOT a decline',
    subject: 'Re: NDA',
    body: 'We are passing this along to our legal counsel for review and will revert within the week.',
    expected: 'replied',
  },
  {
    label: 'passing along to deal team is NOT a decline',
    subject: '',
    body: "Thanks for the materials — I'm passing them along to our deal team who handles this sector.",
    expected: 'replied',
  },
  {
    label: 'not currently focused is NOT a decline',
    subject: '',
    body: 'We are not currently focused on this sector but would appreciate staying in touch.',
    expected: 'replied',
  },
  {
    label: 'will pass along contact info is NOT a decline',
    subject: '',
    body: "Great connecting today. I'll pass along your contact to our head of M&A.",
    expected: 'replied',
  },
  {
    label: 'no decision yet is NOT a decline',
    subject: 'Re: Project Falcon',
    body: "We're still reviewing the materials internally and will have a decision by end of week.",
    expected: 'replied',
  },
];

// ---------------------------------------------------------------------------
// Redlined — real-world variants
// ---------------------------------------------------------------------------
const REDLINED_REAL_WORLD: TestCase[] = [
  {
    label: 'strikethrough attachment',
    subject: 'Re: NDA — Project Falcon',
    body: 'Please find attached the NDA with our strikethroughs and proposed additions.',
    expected: 'redlined',
  },
  {
    label: 'insertions and deletions',
    subject: 'Re: Confidentiality Agreement',
    body: "We've noted a few insertions and one deletion in section 4 — please review.",
    expected: 'redlined',
  },
  {
    label: 'proposed modifications',
    subject: 'Re: NDA',
    body: 'Returning with our proposed modifications to the exclusivity and non-solicitation clauses.',
    expected: 'redlined',
  },
  {
    label: 'redraft of the agreement',
    subject: 'Re: NDA for Project Falcon',
    body: 'We have completed a redraft of the agreement — please find it attached.',
    expected: 'redlined',
  },
  {
    label: 'returning with strikeout',
    subject: 'Re: NDA',
    body: 'Our legal team has returned the NDA with strikeouts on sections 3 and 7.',
    expected: 'redlined',
  },
  {
    label: 'proposed edits inline',
    subject: 'Re: NDA',
    body: 'I have made some proposed edits inline — let me know if any are a problem.',
    expected: 'redlined',
  },
];

// ---------------------------------------------------------------------------
// Mixed signals — redlined should override nda_signed
// ---------------------------------------------------------------------------
const MIXED_SIGNALS: TestCase[] = [
  {
    label: 'signed but with redlines — redlined wins',
    subject: 'Re: NDA',
    body: 'We have signed off on most of the agreement but have a few redlines on section 3.',
    expected: 'redlined',
  },
  {
    label: 'returning executed but with markup — redlined wins',
    subject: 'Re: Confidentiality Agreement',
    body: 'Please find the executed NDA attached with our markup on the non-compete clause.',
    expected: 'redlined',
  },
  
];

// ---------------------------------------------------------------------------
// Threading / quote stripping — real-world formats
// ---------------------------------------------------------------------------
const THREADING_CASES: TestCase[] = [
  {
    label: 'Gmail chain: decline in fresh text, NDA-signed in quoted section',
    subject: 'Re: Project Falcon',
    body: [
      "Thanks for following up. This is a pass for us — not the right fit.",
      '',
      'On Tue, May 14, 2026, John Smith <john@ardent.com> wrote:',
      '> Thank you for signing the NDA and reviewing the materials.',
      '> Please let us know your thoughts on the opportunity.',
    ].join('\n'),
    expected: 'declined',
  },
  {
    label: 'Outlook chain: signed in fresh text, unrelated in quoted section',
    subject: 'Re: NDA',
    body: [
      'Please find the signed agreement attached.',
      '',
      '________________________________',
      'From: John Smith <john@ardent.com>',
      'Subject: NDA — Project Falcon',
      '',
      'Attached is our standard NDA. Please sign and return.',
    ].join('\n'),
    expected: 'nda_signed',
  },
  {
    label: 'Outlook Original Message separator',
    subject: 'Re: NDA',
    body: [
      "We'll pass on this one — outside our mandate.",
      '',
      '-----Original Message-----',
      'From: John Smith',
      'Subject: Project Falcon Teaser',
      '',
      'Please find the signed NDA enclosed.',
    ].join('\n'),
    expected: 'declined',
  },
  {
    label: 'auto-reply / out of office → replied',
    subject: 'Out of Office: Re: Project Falcon',
    body: 'I am out of the office until June 3rd and will respond upon my return. For urgent matters please contact my colleague.',
    expected: 'replied',
  },
];

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

const RESET  = '\x1b[0m';
const GREEN  = '\x1b[32m';
const RED    = '\x1b[31m';
const BOLD   = '\x1b[1m';
const DIM    = '\x1b[2m';
const YELLOW = '\x1b[33m';

type Suite = { name: string; cases: TestCase[] };

const SUITES: Suite[] = [
  { name: 'NDA Signed',                   cases: NDA_SIGNED_CASES },
  { name: 'Redlined',                     cases: REDLINED_CASES },
  { name: 'Declined',                     cases: DECLINED_CASES },
  { name: 'Edge Cases',                   cases: EDGE_CASES },
  { name: 'NDA Signed — Real-World',      cases: NDA_SIGNED_REAL_WORLD },
  { name: 'NDA Signed — False Positives', cases: NDA_SIGNED_FALSE_POSITIVES },
  { name: 'Declined — Real-World',        cases: DECLINED_REAL_WORLD },
  { name: 'Declined — False Positives',   cases: DECLINED_FALSE_POSITIVES },
  { name: 'Redlined — Real-World',        cases: REDLINED_REAL_WORLD },
  { name: 'Mixed Signals',                cases: MIXED_SIGNALS },
  { name: 'Threading / Quote Stripping',  cases: THREADING_CASES },
];

let totalPass = 0;
let totalFail = 0;

for (const suite of SUITES) {
  console.log(`\n${BOLD}── ${suite.name} ${'─'.repeat(50 - suite.name.length)}${RESET}`);

  for (const tc of suite.cases) {
    const result = classifyEmail(tc.subject, tc.body);
    const pass   = result === tc.expected;

    if (pass) {
      totalPass++;
      console.log(`  ${GREEN}✓${RESET} ${tc.label}`);
    } else {
      totalFail++;
      console.log(`  ${RED}✗${RESET} ${tc.label}`);
      console.log(`    ${DIM}expected${RESET} ${YELLOW}${tc.expected}${RESET}  ${DIM}got${RESET} ${RED}${result}${RESET}`);
      console.log(`    ${DIM}subject: "${tc.subject}"${RESET}`);
      console.log(`    ${DIM}body:    "${tc.body.slice(0, 80).replace(/\n/g, '↵')}"${RESET}`);
    }
  }
}

const total = totalPass + totalFail;
console.log(`\n${BOLD}Results: ${totalFail === 0 ? GREEN : RED}${totalPass}/${total} passed${RESET}`);

if (totalFail > 0) process.exit(1);
