#!/usr/bin/env npx tsx
/**
 * Seeds a 50-buyer MOCK deal for testing the Sync Replies flow WITHOUT Zoho.
 *
 *   npx tsx bin/seed-mock-sync.ts            # create the mock deal
 *   CLEANUP=1 npx tsx bin/seed-mock-sync.ts  # delete all mock deals
 *   BUYERS=50 npx tsx bin/seed-mock-sync.ts  # override buyer count (default 50)
 *
 * How it works
 * ------------
 * All buyers start with the teaser "sent" and no reply, so they all sit in the
 * "Not Replied" bucket. The script also pre-seeds mocked inbound replies into the
 * `mock_inbound_emails` table for most buyers. When you open the deal and click
 * "↩ Sync Replies", GET /api/emails/sync detects the mock rows and runs the SAME
 * classifier + bucket logic the real Zoho sync uses — moving each replier into the
 * right box (NDA Signed / Redlined / Declined / Safebox). The rest stay in Not
 * Replied. A few buyers are pre-placed directly into CIM Sent so that box is shown.
 *
 * Re-clicking Sync is idempotent (replies dedupe on message_id via email_events).
 * Run with CLEANUP=1 afterwards to remove the seeded deal(s) entirely.
 *
 * NOTE: restart the dev server once after pulling these changes so the new route
 * branch and the mock_inbound_emails table migration are live.
 */

import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'ardent.db');
const BUYERS = parseInt(process.env.BUYERS || '50', 10);
const NAME_PREFIX = 'MOCK Sync Test';

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Idempotent — matches the app migration so this script works even if the server
// hasn't restarted yet to create the table itself.
db.exec(`
  CREATE TABLE IF NOT EXISTS mock_inbound_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT NOT NULL UNIQUE,
    deal_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    subject TEXT DEFAULT '',
    body TEXT DEFAULT '',
    from_email TEXT DEFAULT '',
    has_attachment INTEGER DEFAULT 0,
    received_at TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

function cleanup() {
  const deals = db.prepare("SELECT id, name FROM deals WHERE name LIKE ?").all(`${NAME_PREFIX}%`) as Array<{ id: number; name: string }>;
  const delMock = db.prepare('DELETE FROM mock_inbound_emails WHERE deal_id = ?');
  const delDeal = db.prepare('DELETE FROM deals WHERE id = ?'); // cascades buyers/events/activity
  for (const d of deals) {
    delMock.run(d.id);
    delDeal.run(d.id);
  }
  console.log(`Deleted ${deals.length} mock deal(s).`);
}

if (process.env.CLEANUP === '1') {
  cleanup();
  process.exit(0);
}

// ── Reply templates, crafted to classify into each bucket ────────────────────
const SIGNED_BODIES = [
  'Hi team,\n\nAttached is the signed NDA. Fully executed copy enclosed.\n\nBest,\n',
  'Please find the executed NDA attached. We have signed and returned it.\n\nThanks,\n',
  'Counter-signed and attached. Looking forward to receiving the CIM.\n\n',
  'We have signed the NDA — signature page attached.\n\nRegards,\n',
];
const REDLINED_BODIES = [
  'Please find our redlines attached. A few comments on the confidentiality section.\n\n',
  'Our legal team returned the NDA with tracked changes and some markups.\n\n',
  'Here are our redlines on the NDA. We proposed a few changes to the term.\n\n',
  'We have made some edits and revisions — see the blackline attached.\n\n',
];
const DECLINED_BODIES = [
  'Thanks for sharing. Unfortunately this is not a fit for us. We will pass.\n\n',
  'After review we are declining — outside our mandate. Not moving forward.\n\n',
  'Appreciate the look, but we are going to pass on this one. Not the right fit.\n\n',
  "We'll have to pass — not interested at this time. Thank you.\n\n",
];
// Safebox: ambiguous / auto-reply / NDA-language-without-attachment.
const SAFEBOX_VARIANTS: Array<{ subjectSuffix: string; body: string; attachment: number }> = [
  { subjectSuffix: '', body: 'Thanks for sending this over. Could you share more on the financials and asking price before we sign anything?\n\n', attachment: 0 },
  { subjectSuffix: '', body: 'Got it, will review internally and circle back next week.\n\n', attachment: 0 },
  { subjectSuffix: ' NDA', body: 'We have signed the NDA, attached is the signed NDA.\n\n', attachment: 0 }, // NDA words but NO attachment → safebox
  { subjectSuffix: ' (Out of office)', body: 'I am currently out of the office and will return on Monday. For urgent matters please contact my assistant.\n\n', attachment: 0 },
  { subjectSuffix: '', body: 'This is an automated reply. I am on vacation until next week.\n\n', attachment: 0 },
];

const stamp = new Date();
const tag = `${stamp.getMonth() + 1}`.padStart(2, '0') + `${stamp.getDate()}`.padStart(2, '0') + '-' +
            `${stamp.getHours()}`.padStart(2, '0') + `${stamp.getMinutes()}`.padStart(2, '0');
const dealName = `${NAME_PREFIX} ${tag}`;

const seed = db.transaction(() => {
  const dealId = (db.prepare(
    "INSERT INTO deals (name, stage, mode) VALUES (?, 'nda', 'automatic')",
  ).run(dealName).lastInsertRowid) as number;

  const insertBuyer = db.prepare(
    "INSERT INTO buyers (deal_id, name, email, company, teaser_status, nda_status, cim_status, reply_type, last_reply_at) VALUES (?, ?, ?, ?, 'sent', ?, ?, ?, ?)",
  );
  const insertMock = db.prepare(
    'INSERT INTO mock_inbound_emails (message_id, deal_id, buyer_id, subject, body, from_email, has_attachment, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );

  // Bucket plan for 50 buyers. Adjust proportionally if BUYERS != 50.
  const plan = {
    signed:   Math.round(BUYERS * 0.24), // 12
    redlined: Math.round(BUYERS * 0.16), // 8
    declined: Math.round(BUYERS * 0.14), // 7
    safebox:  Math.round(BUYERS * 0.10), // 5
    cimSent:  Math.round(BUYERS * 0.06), // 3 — pre-placed, not via sync
  };
  const replyCount = plan.signed + plan.redlined + plan.declined + plan.safebox;
  const noReply = BUYERS - replyCount - plan.cimSent;

  let n = 0;
  const t = (offset: number) => new Date(stamp.getTime() + offset * 60000).toISOString();

  const makeBuyer = (label: string, ndaStatus = 'none', cimStatus = 'none', replyType = '', lastReplyAt = '') => {
    n++;
    const name = `${label} Buyer ${n}`;
    const email = `buyer${n}@example.com`;
    return insertBuyer.run(dealId, name, email, `Company ${n}`, ndaStatus, cimStatus, replyType, lastReplyAt).lastInsertRowid as number;
  };

  // Pre-placed CIM Sent (already past NDA — populates that box without sync)
  for (let i = 0; i < plan.cimSent; i++) {
    makeBuyer('CIM', 'nda_signed', 'sent', 'signed', t(-100 - i));
  }

  // Signed — needs NDA language + an attachment
  for (let i = 0; i < plan.signed; i++) {
    const id = makeBuyer('Signed');
    const email = `buyer${n}@example.com`;
    insertMock.run(`mock-${id}-1`, dealId, id, `Re: ${dealName} — NDA`, SIGNED_BODIES[i % SIGNED_BODIES.length] + `Signed Buyer ${n}`, email, 1, t(i));
  }

  // Redlined
  for (let i = 0; i < plan.redlined; i++) {
    const id = makeBuyer('Redlined');
    const email = `buyer${n}@example.com`;
    insertMock.run(`mock-${id}-1`, dealId, id, `Re: ${dealName} — NDA comments`, REDLINED_BODIES[i % REDLINED_BODIES.length] + `Redlined Buyer ${n}`, email, i % 2, t(i));
  }

  // Declined
  for (let i = 0; i < plan.declined; i++) {
    const id = makeBuyer('Declined');
    const email = `buyer${n}@example.com`;
    insertMock.run(`mock-${id}-1`, dealId, id, `Re: ${dealName}`, DECLINED_BODIES[i % DECLINED_BODIES.length] + `Declined Buyer ${n}`, email, 0, t(i));
  }

  // Safebox — replies that land but don't auto-classify
  for (let i = 0; i < plan.safebox; i++) {
    const v = SAFEBOX_VARIANTS[i % SAFEBOX_VARIANTS.length];
    const id = makeBuyer('Safebox');
    const email = `buyer${n}@example.com`;
    insertMock.run(`mock-${id}-1`, dealId, id, `Re: ${dealName}${v.subjectSuffix}`, v.body + `Safebox Buyer ${n}`, email, v.attachment, t(i));
  }

  // Remaining buyers: teaser sent, no reply → stay in Not Replied
  for (let i = 0; i < noReply; i++) makeBuyer('NoReply');

  return { dealId, plan, noReply, replyCount };
});

const { dealId, plan, noReply } = seed();

console.log(`\nCreated mock deal "${dealName}" (id ${dealId}) with ${BUYERS} buyers.\n`);
console.log('Before sync — all repliers sit in "Not Replied". After clicking Sync Replies:');
console.log(`  NDA Signed : ${plan.signed}   (mock reply + attachment)`);
console.log(`  Redlined   : ${plan.redlined}`);
console.log(`  Declined   : ${plan.declined}`);
console.log(`  Safebox    : ${plan.safebox}   (auto-replies / ambiguous / NDA-without-attachment)`);
console.log(`  CIM Sent   : ${plan.cimSent}   (pre-placed, already past NDA)`);
console.log(`  Not Replied: ${noReply}   (no reply — stay put)`);
console.log(`\nOpen the deal from the dashboard → "${dealName}" → click "↩ Sync Replies".`);
console.log(`Remove it later with:  CLEANUP=1 npx tsx bin/seed-mock-sync.ts\n`);
