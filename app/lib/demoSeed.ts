// Demo data seeder. Runs from getDb() on every cold start when DEMO_MODE is on,
// because the demo database lives in /tmp and does not survive the instance.
//
// The bucket assignments below are written against the derivation in app/page.tsx:
//   noReply  = !replyType && !lastReplyAt && (hybrid || teaserStatus === 'sent')
//   safebox  = !replyType && lastReplyAt
//   signed   = replyType === 'signed' && cimStatus !== 'sent'
//   cimSent  = replyType === 'signed' && cimStatus === 'sent'
//   redlined = replyType === 'redlined'
//   declined = replyType === 'declined'
// plus pendingUnsent (automatic only) = no reply and teaserStatus !== 'sent'.
//
// Remember the two spellings: nda_status uses 'nda_signed', reply_type uses 'signed'.

import type Database from 'better-sqlite3';
import {
  DEMO_CONTACTS,
  DEMO_DEAL_MARKER,
  DEMO_PASSWORD_HASH,
  DEMO_SESSION_TOKEN,
  DEMO_USERNAME,
} from './demo';
import type { TeaserStatus, NdaStatus, CimStatus, ReplyType } from './buyerStatus';

// ── Canned inbound replies, shaped to classify into each bucket ──────────────
// Lifted from bin/seed-mock-sync.ts so the demo exercises the same classifier
// paths the test harness does.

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

// Replies that land but deliberately do not clear MIN_SCORE, so they park in Safebox.
const SAFEBOX_VARIANTS: { subjectSuffix: string; body: string; attachment: number }[] = [
  { subjectSuffix: '', body: 'Thanks for sending this over. Could you share more on the financials and asking price before we sign anything?\n\n', attachment: 0 },
  { subjectSuffix: '', body: 'Got it, will review internally and circle back next week.\n\n', attachment: 0 },
  { subjectSuffix: ' NDA', body: 'We have signed the NDA, attached is the signed NDA.\n\n', attachment: 0 },
  { subjectSuffix: ' (Out of office)', body: 'I am currently out of the office and will return on Monday. For urgent matters please contact my assistant.\n\n', attachment: 0 },
  { subjectSuffix: '', body: 'This is an automated reply. I am on vacation until next week.\n\n', attachment: 0 },
];

const TRANSCRIPT_BODY = `Intro call — 22 minutes

Attendees: [buyer], Ardent (deal team)

- Buyer has looked at three targets in this space over the last 18 months; lost
  two on price, walked away from the third in diligence over customer concentration.
- Confirmed they can fund from the current vehicle without a co-invest partner.
- Wants to understand the revenue split between the two largest accounts before
  committing to a management meeting.
- Timeline: could move to an IOI within three weeks of receiving the CIM.

Follow-ups: send the CIM once the NDA is countersigned; flag the customer
concentration question to the client ahead of the management session.`;

// Statuses come from the canonical vocabularies, never re-declared as literals here.
type BuyerSpec = {
  teaser: TeaserStatus;
  nda: NdaStatus;
  cim: CimStatus;
  reply: ReplyType;
  repliedMinutesAgo?: number;
  newReply?: boolean;
  pinned?: boolean;
};

export function seedDemoData(db: Database.Database): void {
  // Idempotent: the showpiece deal doubles as the marker.
  const already = db.prepare('SELECT 1 FROM deals WHERE name = ? LIMIT 1').get(DEMO_DEAL_MARKER);
  if (already) return;

  db.transaction(() => {
    seedUserAndSession(db);
    seedSettings(db);

    const harbor = seedHarbor(db);
    seedRidgeline(db);
    seedCopperfield(db);
    seedIronwood(db);
    seedLantern(db);

    seedTranscripts(db, harbor);
  })();
}

// ── Auth ────────────────────────────────────────────────────────────────────

function seedUserAndSession(db: Database.Database): void {
  // Seeding a user here also means seedAdminUser() no-ops (it only runs while the
  // users table is empty), so the default 'admin'/'ArdentAdmin2024!' pair never
  // exists in a demo deployment.
  const userId = db
    .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
    .run(DEMO_USERNAME, DEMO_PASSWORD_HASH).lastInsertRowid as number;

  // A fixed, long-lived session so a visitor's cookie still validates after the
  // instance recycles and this database is rebuilt from nothing.
  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at, ip_address)
    VALUES (?, ?, datetime('now', '+10 years'), 'demo')
  `).run(DEMO_SESSION_TOKEN, userId);
}

function seedSettings(db: Database.Database): void {
  // Templates are left at their defaults — TemplatesContext merges them in. Only
  // the company block is filled so Settings looks configured rather than blank.
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'company',
    JSON.stringify({
      name: 'Ardent Advisory Group',
      website: 'www.ardent-demo.example',
      phone: '(555) 0100',
      address: '1 Harbor Street, Suite 400',
      signature: 'Best regards,\nDemo Advisor\nArdent Advisory Group',
    })
  );
}

// ── Shared insert helpers ───────────────────────────────────────────────────

function minutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60_000).toISOString();
}

function insertDeal(
  db: Database.Database,
  d: { name: string; stage: string; mode: string; color: string; emoji: string; files?: boolean }
): number {
  const files = d.files === false
    ? { teaser: '', cim: '', nda: '' }
    : { teaser: `${d.name} - Teaser.pdf`, cim: `${d.name} - CIM.pdf`, nda: `${d.name} - NDA.pdf` };

  return db.prepare(`
    INSERT INTO deals (name, stage, mode, color, emoji, teaser_file, cim_file, nda_file)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(d.name, d.stage, d.mode, d.color, d.emoji, files.teaser, files.cim, files.nda)
    .lastInsertRowid as number;
}

/**
 * Buyers are drawn from the same fixture directory the CRM picker serves, so a
 * seeded buyer and the contact you'd import by hand are the same person.
 * `contactOffset` keeps each deal on a different slice of the directory.
 */
function insertBuyer(
  db: Database.Database,
  dealId: number,
  contactIdx: number,
  spec: BuyerSpec
): { id: number; email: string; name: string } {
  const c = DEMO_CONTACTS[contactIdx % DEMO_CONTACTS.length];
  const lastReplyAt = spec.repliedMinutesAgo != null ? minutesAgo(spec.repliedMinutesAgo) : '';

  const id = db.prepare(`
    INSERT INTO buyers (
      deal_id, name, email, company,
      teaser_status, nda_status, cim_status, reply_type,
      last_reply_at, has_new_reply, pinned, zoho_record_id, zoho_module
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Contacts')
  `).run(
    dealId, c.name, c.email, c.company,
    spec.teaser, spec.nda, spec.cim, spec.reply,
    lastReplyAt, spec.newReply ? 1 : 0, spec.pinned ? 1 : 0,
    c.id
  ).lastInsertRowid as number;

  return { id, email: c.email, name: c.name };
}

/** An inbound reply already processed — what a past sync would have written. */
function insertInboundEvent(
  db: Database.Database,
  e: {
    dealId: number; buyerId: number; email: string;
    status: string; subject: string; body: string; attachment: number; minutesAgo: number;
  }
): void {
  db.prepare(`
    INSERT INTO email_events (
      zoho_message_id, deal_id, buyer_id, direction, classified_status,
      subject, received_at, has_attachment, from_email, body
    ) VALUES (?, ?, ?, 'in', ?, ?, ?, ?, ?, ?)
  `).run(
    `demo-in-${e.dealId}-${e.buyerId}`, e.dealId, e.buyerId, e.status,
    e.subject, minutesAgo(e.minutesAgo), e.attachment, e.email, e.body
  );
}

/** The outbound teaser, so the email-chain modal shows both sides of the thread. */
function insertOutboundEvent(
  db: Database.Database,
  e: { dealId: number; buyerId: number; dealName: string; minutesAgo: number; kind: string }
): void {
  db.prepare(`
    INSERT INTO email_events (
      zoho_message_id, deal_id, buyer_id, direction, classified_status,
      subject, received_at, has_attachment, from_email, body
    ) VALUES (?, ?, ?, 'out', '', ?, ?, 1, '', ?)
  `).run(
    `demo-out-${e.kind}-${e.dealId}-${e.buyerId}`, e.dealId, e.buyerId,
    e.kind === 'CIM'
      ? `Confidential Information Memorandum — ${e.dealName}`
      : `Confidential — Acquisition Opportunity: ${e.dealName}`,
    minutesAgo(e.minutesAgo),
    `Dear colleague,\n\nPlease find the attached ${e.kind} for ${e.dealName}.\n\nBest regards,\nDemo Advisor\nArdent Advisory Group`
  );
}

/** A pending reply in the mock inbox — picked up the next time Sync runs. */
function insertMockInbound(
  db: Database.Database,
  e: {
    dealId: number; buyerId: number; email: string; dealName: string;
    subjectSuffix: string; body: string; attachment: number; minutesAgo: number;
  }
): void {
  db.prepare(`
    INSERT INTO mock_inbound_emails (
      message_id, deal_id, buyer_id, subject, body, from_email, has_attachment, received_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `demo-mock-${e.dealId}-${e.buyerId}`, e.dealId, e.buyerId,
    // subjectMatchesDeal requires the deal name as whole words in the subject.
    `Re: ${e.dealName}${e.subjectSuffix}`,
    e.body, e.email, e.attachment, minutesAgo(e.minutesAgo)
  );
}

function logActivity(
  db: Database.Database,
  dealId: number,
  buyerId: number | null,
  action: string,
  details: string,
  mins: number
): void {
  db.prepare(`
    INSERT INTO activity_log (deal_id, buyer_id, action, details, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(dealId, buyerId, action, details, minutesAgo(mins));
}

// ── Deal 1: Project Harbor — the showpiece ──────────────────────────────────
// Automatic mode, mid-NDA. Every kanban column is populated on load, and eight
// buyers sit in Not Replied with unprocessed mock replies waiting, so clicking
// "Sync Replies" visibly moves cards through the real classifier.

function seedHarbor(db: Database.Database): number {
  const name = DEMO_DEAL_MARKER;
  const dealId = insertDeal(db, { name, stage: 'nda', mode: 'automatic', color: '#2563eb', emoji: '⚓' });

  let idx = 0;
  const next = (spec: BuyerSpec) => insertBuyer(db, dealId, idx++, spec);

  // CIM Sent — furthest along.
  for (let i = 0; i < 4; i++) {
    const b = next({ teaser: 'sent', nda: 'nda_signed', cim: 'sent', reply: 'signed', repliedMinutesAgo: 4000 + i * 90 });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 5200 + i * 90, kind: 'Teaser' });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'nda_signed',
      subject: `Re: ${name} — NDA`, body: SIGNED_BODIES[i % SIGNED_BODIES.length] + b.name,
      attachment: 1, minutesAgo: 4000 + i * 90,
    });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 3800 + i * 90, kind: 'CIM' });
    logActivity(db, dealId, b.id, 'CIM sent', `CIM delivered to ${b.name}`, 3800 + i * 90);
  }

  // NDA Signed, CIM not yet out. One is pinned to show that sync leaves manual
  // placements alone.
  for (let i = 0; i < 5; i++) {
    const b = next({
      teaser: 'sent', nda: 'nda_signed', cim: 'none', reply: 'signed',
      repliedMinutesAgo: 900 + i * 120, pinned: i === 0,
    });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 2600 + i * 120, kind: 'Teaser' });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'nda_signed',
      subject: `Re: ${name} — NDA`, body: SIGNED_BODIES[i % SIGNED_BODIES.length] + b.name,
      attachment: 1, minutesAgo: 900 + i * 120,
    });
    logActivity(db, dealId, b.id, 'NDA signed', `${b.name} returned an executed NDA`, 900 + i * 120);
  }

  // Redlined — two still flagged as unread.
  for (let i = 0; i < 4; i++) {
    const b = next({
      teaser: 'sent', nda: 'redlined', cim: 'none', reply: 'redlined',
      repliedMinutesAgo: 300 + i * 60, newReply: i < 2,
    });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 2400 + i * 60, kind: 'Teaser' });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'redlined',
      subject: `Re: ${name} — NDA comments`, body: REDLINED_BODIES[i % REDLINED_BODIES.length] + b.name,
      attachment: i % 2, minutesAgo: 300 + i * 60,
    });
    logActivity(db, dealId, b.id, 'Redlines received', `${b.name} returned the NDA with changes`, 300 + i * 60);
  }

  // Declined.
  for (let i = 0; i < 3; i++) {
    const b = next({ teaser: 'sent', nda: 'declined', cim: 'none', reply: 'declined', repliedMinutesAgo: 1500 + i * 200 });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 2500 + i * 200, kind: 'Teaser' });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'declined',
      subject: `Re: ${name}`, body: DECLINED_BODIES[i % DECLINED_BODIES.length] + b.name,
      attachment: 0, minutesAgo: 1500 + i * 200,
    });
  }

  // Safebox — replied, but the classifier could not call it.
  for (let i = 0; i < 3; i++) {
    const v = SAFEBOX_VARIANTS[i % SAFEBOX_VARIANTS.length];
    const b = next({ teaser: 'sent', nda: 'replied', cim: 'none', reply: '', repliedMinutesAgo: 200 + i * 45, newReply: true });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 2200 + i * 45, kind: 'Teaser' });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: '',
      subject: `Re: ${name}${v.subjectSuffix}`, body: v.body + b.name,
      attachment: v.attachment, minutesAgo: 200 + i * 45,
    });
  }

  // Not Replied, with a reply waiting in the mock inbox. These are the cards that
  // move when the visitor clicks Sync Replies: 3 signed, 2 redlined, 2 declined,
  // 1 safebox.
  const pending: { body: string; suffix: string; attachment: number }[] = [
    { body: SIGNED_BODIES[0], suffix: ' — NDA', attachment: 1 },
    { body: SIGNED_BODIES[1], suffix: ' — NDA', attachment: 1 },
    { body: SIGNED_BODIES[2], suffix: ' — NDA', attachment: 1 },
    { body: REDLINED_BODIES[0], suffix: ' — NDA comments', attachment: 1 },
    { body: REDLINED_BODIES[1], suffix: ' — NDA comments', attachment: 0 },
    { body: DECLINED_BODIES[0], suffix: '', attachment: 0 },
    { body: DECLINED_BODIES[1], suffix: '', attachment: 0 },
    { body: SAFEBOX_VARIANTS[0].body, suffix: '', attachment: 0 },
  ];
  pending.forEach((p, i) => {
    const b = next({ teaser: 'sent', nda: 'sent', cim: 'none', reply: '' });
    insertOutboundEvent(db, { dealId, buyerId: b.id, dealName: name, minutesAgo: 2000 + i * 30, kind: 'Teaser' });
    insertMockInbound(db, {
      dealId, buyerId: b.id, email: b.email, dealName: name,
      subjectSuffix: p.suffix, body: p.body + b.name, attachment: p.attachment, minutesAgo: 60 + i * 5,
    });
  });

  // Added but not yet emailed — these render with a "Send Teaser" action.
  for (let i = 0; i < 3; i++) {
    next({ teaser: 'pending', nda: 'none', cim: 'none', reply: '' });
  }

  logActivity(db, dealId, null, 'Deal created', `${name} created in automatic mode`, 5400);
  logActivity(db, dealId, null, 'Teasers sent', 'Teaser sent to 27 buyers', 5300);
  logActivity(db, dealId, null, 'Replies synced', 'Sync pulled 19 replies from the inbox', 250);

  return dealId;
}

// ── Deal 2: Project Ridgeline — hybrid ──────────────────────────────────────
// The user sends from their own inbox; the app only syncs replies. Note the
// hybrid Not Replied bucket does not require teaser_status === 'sent'.

function seedRidgeline(db: Database.Database): number {
  const name = 'Project Ridgeline';
  const dealId = insertDeal(db, { name, stage: 'nda', mode: 'hybrid', color: '#059669', emoji: '🏔️' });

  let idx = 40;
  const next = (spec: BuyerSpec) => insertBuyer(db, dealId, idx++, spec);

  for (let i = 0; i < 3; i++) {
    const b = next({ teaser: 'sent', nda: 'nda_signed', cim: 'none', reply: 'signed', repliedMinutesAgo: 700 + i * 100 });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'nda_signed',
      subject: `Re: ${name} — NDA`, body: SIGNED_BODIES[i % SIGNED_BODIES.length] + b.name,
      attachment: 1, minutesAgo: 700 + i * 100,
    });
  }

  for (let i = 0; i < 2; i++) {
    const b = next({ teaser: 'sent', nda: 'redlined', cim: 'none', reply: 'redlined', repliedMinutesAgo: 500 + i * 80, newReply: true });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: 'redlined',
      subject: `Re: ${name} — NDA comments`, body: REDLINED_BODIES[i % REDLINED_BODIES.length] + b.name,
      attachment: 1, minutesAgo: 500 + i * 80,
    });
  }

  const declined = next({ teaser: 'sent', nda: 'declined', cim: 'none', reply: 'declined', repliedMinutesAgo: 1100 });
  insertInboundEvent(db, {
    dealId, buyerId: declined.id, email: declined.email, status: 'declined',
    subject: `Re: ${name}`, body: DECLINED_BODIES[0] + declined.name, attachment: 0, minutesAgo: 1100,
  });

  for (let i = 0; i < 2; i++) {
    const v = SAFEBOX_VARIANTS[(i + 3) % SAFEBOX_VARIANTS.length];
    const b = next({ teaser: 'sent', nda: 'replied', cim: 'none', reply: '', repliedMinutesAgo: 400 + i * 40 });
    insertInboundEvent(db, {
      dealId, buyerId: b.id, email: b.email, status: '',
      subject: `Re: ${name}${v.subjectSuffix}`, body: v.body + b.name, attachment: v.attachment, minutesAgo: 400 + i * 40,
    });
  }

  // Awaiting replies, with mock inbound queued so Sync works on this deal too.
  const queued = [
    { body: SIGNED_BODIES[3], suffix: ' — NDA', attachment: 1 },
    { body: REDLINED_BODIES[2], suffix: ' — NDA comments', attachment: 1 },
    { body: DECLINED_BODIES[2], suffix: '', attachment: 0 },
    { body: SAFEBOX_VARIANTS[1].body, suffix: '', attachment: 0 },
  ];
  queued.forEach((q, i) => {
    const b = next({ teaser: 'sent', nda: 'sent', cim: 'none', reply: '' });
    insertMockInbound(db, {
      dealId, buyerId: b.id, email: b.email, dealName: name,
      subjectSuffix: q.suffix, body: q.body + b.name, attachment: q.attachment, minutesAgo: 90 + i * 10,
    });
  });

  logActivity(db, dealId, null, 'Deal created', `${name} created in hybrid mode`, 3000);
  return dealId;
}

// ── Deal 3: Project Copperfield — manual ────────────────────────────────────
// Checkbox tracking only. Manual mode reads nda_status, not reply_type.

function seedCopperfield(db: Database.Database): number {
  const name = 'Project Copperfield';
  const dealId = insertDeal(db, { name, stage: 'nda', mode: 'manual', color: '#d97706', emoji: '🪵' });

  let idx = 70;
  const next = (spec: BuyerSpec) => insertBuyer(db, dealId, idx++, spec);

  for (let i = 0; i < 2; i++) next({ teaser: 'sent', nda: 'nda_signed', cim: 'sent', reply: '' });
  for (let i = 0; i < 3; i++) next({ teaser: 'sent', nda: 'nda_signed', cim: 'none', reply: '' });
  for (let i = 0; i < 2; i++) next({ teaser: 'sent', nda: 'sent', cim: 'none', reply: '' });
  for (let i = 0; i < 3; i++) next({ teaser: 'pending', nda: 'none', cim: 'none', reply: '' });

  logActivity(db, dealId, null, 'Deal created', `${name} created in manual mode`, 2000);
  return dealId;
}

// ── Deal 4: Project Ironwood — closed out ───────────────────────────────────

function seedIronwood(db: Database.Database): number {
  const name = 'Project Ironwood';
  const dealId = insertDeal(db, { name, stage: 'complete', mode: 'automatic', color: '#475569', emoji: '🌲' });

  let idx = 95;
  const next = (spec: BuyerSpec) => insertBuyer(db, dealId, idx++, spec);

  for (let i = 0; i < 5; i++) {
    next({ teaser: 'sent', nda: 'nda_signed', cim: 'sent', reply: 'signed', repliedMinutesAgo: 20000 + i * 500 });
  }
  for (let i = 0; i < 3; i++) {
    next({ teaser: 'sent', nda: 'declined', cim: 'none', reply: 'declined', repliedMinutesAgo: 21000 + i * 500 });
  }

  logActivity(db, dealId, null, 'Deal created', `${name} created in automatic mode`, 30000);
  logActivity(db, dealId, null, 'Deal closed', 'All CIMs delivered; process complete', 19000);
  return dealId;
}

// ── Deal 5: Project Lantern — brand new ─────────────────────────────────────
// No documents, no buyers: the wizard's starting state, so a visitor can walk it.

function seedLantern(db: Database.Database): number {
  const name = 'Project Lantern';
  const dealId = insertDeal(db, {
    name, stage: 'upload', mode: 'automatic', color: '#7c3aed', emoji: '🏮', files: false,
  });
  logActivity(db, dealId, null, 'Deal created', `${name} created in automatic mode`, 120);
  return dealId;
}

// ── Transcripts ─────────────────────────────────────────────────────────────

function seedTranscripts(db: Database.Database, dealId: number): void {
  const buyers = db.prepare(
    'SELECT id, name FROM buyers WHERE deal_id = ? AND reply_type = ? ORDER BY id LIMIT 3'
  ).all(dealId, 'signed') as { id: number; name: string }[];

  const insert = db.prepare(`
    INSERT INTO transcripts (buyer_id, deal_id, title, content, source, created_at)
    VALUES (?, ?, ?, ?, 'manual', ?)
  `);

  buyers.forEach((b, i) => {
    insert.run(
      b.id, dealId, `Intro call — ${b.name}`,
      TRANSCRIPT_BODY.replace('[buyer]', b.name),
      minutesAgo(800 + i * 300)
    );
  });
}

/**
 * Drop everything and rebuild. Backs the "Reset demo data" button — the same
 * thing a cold start does, but without waiting for one.
 */
export function resetDemoData(db: Database.Database): void {
  db.transaction(() => {
    // deals cascade to buyers, email_events, activity_log and transcripts;
    // mock_inbound_emails cascades on deal_id too.
    db.prepare('DELETE FROM deals').run();
    db.prepare('DELETE FROM sessions').run();
    db.prepare('DELETE FROM users').run();
    db.prepare('DELETE FROM settings').run();
    db.prepare('DELETE FROM email_quota').run();
    db.prepare('DELETE FROM activity_log').run();
  })();

  seedDemoData(db);
}
