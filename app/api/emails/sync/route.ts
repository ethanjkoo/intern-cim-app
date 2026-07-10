// Required OAuth scope: ZohoCRM.modules.emails.READ
//
// GET /api/emails/sync?dealId=5
//
// For each buyer in the deal that has a zoho_record_id, fetches all emails
// on their Zoho contact record, filters to inbound (sent: false), and checks
// whether the email subject contains the deal name — matching replies that
// arrive via normal email threading without any subject modification.
//
// On a match: classifies the reply, deduplicates on zoho_message_id,
// stamps last_reply_at, and escalates nda_status if appropriate.
//
// The response is a stream of newline-delimited JSON (NDJSON) progress events
// so the client can show live progress instead of a frozen spinner. Validation
// and lock-conflict failures are returned as a plain JSON body instead.

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getZohoAccessToken } from '../../../lib/zoho';
import { classifyEmail, isAutoReply, subjectMatchesDeal } from '../../../lib/emailClassifier';
import { getSessionUser } from '../../../lib/auth';
import { STATUS_RANK, REPLY_RANK, higherStatus, mapPool, CONSUMER_EMAIL_DOMAINS, type ZohoEmail, type BuyerRow } from '../../../lib/syncHelpers';

// better-sqlite3 needs the Node runtime; force-dynamic because this is a
// per-request mutation that must never be cached or statically evaluated.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Bounded outbound concurrency to Zoho. The main loop fires one email-list fetch
// per buyer; the domain pass fires one contact search per unique domain. Without
// a cap, large deals would either flood Zoho (main loop) or stack round-trips
// serially (domain pass). These caps overlap latency while staying well under
// Zoho's per-connection limits.
const BUYER_CONCURRENCY = 8;
const DOMAIN_CONCURRENCY = 6;

// Wall-clock budget for a single sync run. When exceeded, the loops stop
// launching new work and report the unprocessed count as `partial`. Re-running
// is safe — dedup on zoho_message_id means a follow-up sync resumes the rest.
const SYNC_BUDGET_MS = 90_000;

// Per-deal in-process lock. This server runs as a single persistent Node
// process, so a module-level Set reliably prevents two overlapping syncs for the
// same deal (which would race on buyer-field writes and double-spend Zoho quota).
const activeSyncs = new Set<number>();

type SyncEvent =
  | { type: 'start'; total: number }
  | { type: 'progress'; phase: 'buyers' | 'domain'; done: number; total: number }
  | { type: 'partial'; remaining: number }
  | { type: 'done'; synced: number; updated: number; dealId: number; message?: string }
  | { type: 'error'; message: string };

type Emit = (e: SyncEvent) => void;
type SyncCtx = { emit: Emit; deadline: number; isCancelled: () => boolean };

async function fetchEmailBody(contactId: string, module: string, messageId: string, accessToken: string): Promise<string> {
  try {
    const res = await fetch(
      `https://www.zohoapis.com/crm/v8/${module}/${contactId}/Emails/${messageId}`,
      { headers: { Authorization: `Zoho-oauthtoken ${accessToken}` } },
    );
    if (!res.ok) return '';
    const data = await res.json();
    // v8 View Email returns { Emails: [{ content: "...", ... }] }
    return (data?.Emails?.[0]?.content ?? '') as string;
  } catch {
    return '';
  }
}

async function searchZohoContactsByDomain(
  domain: string,
  accessToken: string,
): Promise<Array<{ id: string; email: string }>> {
  try {
    const url = new URL('https://www.zohoapis.com/crm/v8/Contacts/search');
    url.searchParams.set('criteria', `(Email:contains:@${domain})`);
    url.searchParams.set('fields', 'id,Email');
    url.searchParams.set('per_page', '50');
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    if (res.status === 204 || !res.ok) return [];
    const data = await res.json();
    return ((data.data ?? []) as Record<string, unknown>[])
      .map(r => ({ id: r.id as string, email: (r.Email as string) ?? '' }))
      .filter(r => r.id && r.email.toLowerCase().endsWith(`@${domain}`));
  } catch {
    return [];
  }
}

// Page cap keeps one hyperactive contact from eating the whole sync budget.
// Zoho returns newest-first, so the capped window still covers recent replies;
// anything older was almost certainly processed (and deduped) by prior syncs.
const MAX_EMAIL_PAGES = 3;

async function fetchContactEmails(contactId: string, module: string, accessToken: string): Promise<ZohoEmail[]> {
  const all: ZohoEmail[] = [];
  let nextIndex: string | undefined;

  let pages = 0;
  do {
    const url = new URL(`https://www.zohoapis.com/crm/v8/${module}/${contactId}/emails`);
    if (nextIndex) url.searchParams.set('next_index', nextIndex);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Zoho-oauthtoken ${accessToken}` },
    });
    if (res.status === 204) break;

    const data = await res.json();
    const page = (data.Emails ?? data.data ?? []) as ZohoEmail[];
    all.push(...page);
    pages++;

    if (data.info?.more_records && pages >= MAX_EMAIL_PAGES) {
      console.warn(`[EmailSync] Contact ${contactId}: email list truncated at ${MAX_EMAIL_PAGES} pages (${all.length} emails) — older emails not scanned`);
      break;
    }
    nextIndex = data.info?.more_records ? data.info.next_index : undefined;
  } while (nextIndex);

  return all;
}

// TEST-ONLY mock sync. Mirrors the real per-email logic below (dedup on
// message_id via email_events, classify, stamp last_reply_at, promote
// reply_type, escalate nda_status) but reads pre-seeded replies from
// mock_inbound_emails instead of hitting Zoho. Activated only when the deal has
// rows in that table, so production deals never reach this path.
function runMockSync(
  db: ReturnType<typeof getDb>,
  deal: { id: number; name: string },
  ctx: SyncCtx,
): { synced: number; updated: number } {
  const dealId = deal.id;
  const buyers = db.prepare(
    'SELECT * FROM buyers WHERE deal_id = ? ORDER BY id ASC',
  ).all(dealId) as BuyerRow[];

  ctx.emit({ type: 'start', total: buyers.length });

  const batchId = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const insertActivity = db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)');
  const seenCheck   = db.prepare('SELECT id, has_attachment, classified_status FROM email_events WHERE zoho_message_id = ?');
  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO email_events
      (zoho_message_id, deal_id, buyer_id, direction, classified_status, subject, received_at, has_attachment, from_email, body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateNdaStatus  = db.prepare('UPDATE buyers SET nda_status = ? WHERE id = ?');
  const updateReplyStamp = db.prepare("UPDATE buyers SET last_reply_at = ? WHERE id = ? AND (last_reply_at = '' OR last_reply_at < ?)");
  const setReplyType = db.prepare('UPDATE buyers SET reply_type = ? WHERE id = ?');
  const setHasNewReply = db.prepare('UPDATE buyers SET has_new_reply = ? WHERE id = ?');
  const updateSyncStamp  = db.prepare("UPDATE buyers SET last_email_sync = datetime('now') WHERE id = ?");
  const getMocks = db.prepare(
    'SELECT message_id, subject, body, from_email, has_attachment, received_at FROM mock_inbound_emails WHERE buyer_id = ? ORDER BY received_at ASC, id ASC',
  );

  const updatedBuyerIds = new Set<number>();
  let totalSynced = 0;
  let buyersDone = 0;

  for (const buyer of buyers) {
    const mocks = getMocks.all(buyer.id) as Array<{
      message_id: string; subject: string; body: string;
      from_email: string; has_attachment: number; received_at: string;
    }>;
    const matching = mocks.filter(e => subjectMatchesDeal(e.subject ?? '', deal.name));
    totalSynced += matching.length;

    for (const email of matching) {
      const hasAttachment = email.has_attachment === 1;
      const seen = seenCheck.get(email.message_id) as { id: number; has_attachment: number; classified_status: string } | undefined;
      const receivedAt = email.received_at ?? '';
      if (seen) continue; // already processed on a prior sync

      const body = email.body ?? '';
      const autoReply = isAutoReply(email.subject ?? '', body);
      const rawStatus = autoReply ? 'replied' : classifyEmail(email.subject ?? '', body);
      const status = (rawStatus === 'nda_signed' && !hasAttachment) ? 'replied' : rawStatus;

      const classifiedReplyType =
        status === 'nda_signed' ? 'signed' :
        status === 'redlined'   ? 'redlined' :
        status === 'declined'   ? 'declined' : null;

      const syncTx = db.transaction(() => {
        insertEvent.run(email.message_id, dealId, buyer.id, 'in', status, email.subject, receivedAt, hasAttachment ? 1 : 0, email.from_email ?? '', body);

        if (buyer.pinned) return;

        updateReplyStamp.run(receivedAt, buyer.id, receivedAt);

        let bucketMoved = false;
        if (classifiedReplyType) {
          const currentRank = REPLY_RANK[buyer.reply_type] ?? 0;
          const newRank = REPLY_RANK[classifiedReplyType] ?? 0;
          const shouldUpdate = newRank > currentRank || (newRank === 2 && currentRank === 2 && classifiedReplyType !== buyer.reply_type);
          if (shouldUpdate) {
            setReplyType.run(classifiedReplyType, buyer.id);
            setHasNewReply.run(0, buyer.id);
            buyer.reply_type = classifiedReplyType;
            bucketMoved = true;
            updatedBuyerIds.add(buyer.id);
            insertActivity.run(dealId, buyer.id, 'email_sync_classified', JSON.stringify({ batchId, classifiedAs: classifiedReplyType, subject: email.subject ?? '', mock: true }));
          }
        }

        if (!autoReply && !bucketMoved) setHasNewReply.run(1, buyer.id);

        const newStatus = higherStatus(status, buyer.nda_status);
        if (newStatus !== buyer.nda_status && STATUS_RANK[newStatus] > STATUS_RANK['replied']) {
          updateNdaStatus.run(newStatus, buyer.id);
          buyer.nda_status = newStatus;
          updatedBuyerIds.add(buyer.id);
        } else if (!buyer.last_reply_at || buyer.last_reply_at < receivedAt) {
          if (!buyer.last_reply_at) updatedBuyerIds.add(buyer.id);
          buyer.last_reply_at = receivedAt;
        }
      });

      syncTx();
    }

    updateSyncStamp.run(buyer.id);
    ctx.emit({ type: 'progress', phase: 'buyers', done: ++buyersDone, total: buyers.length });
  }

  insertActivity.run(dealId, null, 'sync_completed', JSON.stringify({ batchId, updated: updatedBuyerIds.size, synced: totalSynced, mock: true }));
  return { synced: totalSynced, updated: updatedBuyerIds.size };
}

// Real Zoho sync. Extracted from the route so the streaming wrapper can drive it
// while the per-email logic stays unchanged; `ctx` carries the progress emitter,
// the wall-clock deadline, and a cancellation check (client disconnect).
async function runZohoSync(
  db: ReturnType<typeof getDb>,
  deal: { id: number; name: string },
  buyers: BuyerRow[],
  accessToken: string,
  ctx: SyncCtx,
): Promise<{ synced: number; updated: number }> {
  const dealId = deal.id;

  ctx.emit({ type: 'start', total: buyers.length });

  const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const insertActivity = db.prepare('INSERT INTO activity_log (deal_id, buyer_id, action, details) VALUES (?, ?, ?, ?)');
  const seenCheck   = db.prepare('SELECT id, has_attachment, classified_status FROM email_events WHERE zoho_message_id = ?');
  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO email_events
      (zoho_message_id, deal_id, buyer_id, direction, classified_status, subject, received_at, has_attachment, from_email, body)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const fixAttachment  = db.prepare('UPDATE email_events SET has_attachment = 1 WHERE zoho_message_id = ?');
  const updateNdaStatus  = db.prepare('UPDATE buyers SET nda_status = ? WHERE id = ?');
  const updateReplyStamp = db.prepare("UPDATE buyers SET last_reply_at = ? WHERE id = ? AND (last_reply_at = '' OR last_reply_at < ?)");
  const setReplyType = db.prepare('UPDATE buyers SET reply_type = ? WHERE id = ?');
  const setHasNewReply = db.prepare('UPDATE buyers SET has_new_reply = ? WHERE id = ?');
  const updateSyncStamp  = db.prepare("UPDATE buyers SET last_email_sync = datetime('now') WHERE id = ?");

  // Process buyers with bounded concurrency — each buyer's Zoho fetches are
  // independent, but firing all of them at once would flood Zoho on large deals.
  // SQLite ops are synchronous (better-sqlite3) so they serialize on the JS thread
  // naturally between awaits; no transaction interleaving is possible.
  const updatedBuyerIds = new Set<number>();
  let buyersDone = 0;
  let buyersSkipped = 0;

  const buyerResults = await mapPool(buyers, BUYER_CONCURRENCY, async (buyer) => {
    // Budget/cancel guard — once tripped, remaining buyers fall through cheaply
    // and are reported as `partial`; the next sync resumes them (dedup is safe).
    if (ctx.isCancelled() || Date.now() > ctx.deadline) {
      buyersSkipped++;
      return { synced: 0 };
    }
    let synced = 0;

    let emails: ZohoEmail[];
    try {
      emails = await fetchContactEmails(buyer.zoho_record_id, buyer.zoho_module || 'Contacts', accessToken);
    } catch (err) {
      console.error(`[EmailSync] Failed to fetch emails for contact ${buyer.zoho_record_id}:`, err);
      ctx.emit({ type: 'progress', phase: 'buyers', done: ++buyersDone, total: buyers.length });
      return { synced: 0 };
    }

    const inbound = emails.filter(e => e.sent === false);
    // Sort oldest-first so newer emails always overwrite older ones in the reply_type update logic.
    const matching = inbound
      .filter(e => subjectMatchesDeal(e.subject ?? '', deal.name))
      .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
    synced += matching.length;

    for (const email of matching) {
      if (!email.message_id) continue;

      const hasAttachment =
        (Array.isArray(email.attachments) && email.attachments.length > 0) ||
        (Array.isArray(email.attachment) && email.attachment.length > 0) ||
        email.has_attachment === true || email.has_attachment === 1 ||
        (typeof email.attachment_count === 'number' && email.attachment_count > 0);

      const seen = seenCheck.get(email.message_id) as { id: number; has_attachment: number; classified_status: string } | undefined;
      const receivedAt = email.time ?? '';

      if (seen) {
        if (seen.has_attachment === 0 && hasAttachment) {
          fixAttachment.run(email.message_id);
        }
        if (!buyer.pinned) {
          // Restore last_reply_at if it was cleared by a manual move that got unpinned.
          updateReplyStamp.run(receivedAt, buyer.id, receivedAt);
          // Heal reply_type if a previously-synced event outranks the current buyer value.
          const seenReplyType =
            seen.classified_status === 'nda_signed' ? 'signed' :
            seen.classified_status === 'redlined'   ? 'redlined' :
            seen.classified_status === 'declined'   ? 'declined' : null;
          if (seenReplyType) {
            const currentRank = REPLY_RANK[buyer.reply_type] ?? 0;
            const seenRank = REPLY_RANK[seenReplyType] ?? 0;
            const shouldHeal = seenRank > currentRank || (seenRank === currentRank && seenReplyType !== buyer.reply_type && seenRank > 0);
            if (shouldHeal) {
              setReplyType.run(seenReplyType, buyer.id);
              buyer.reply_type = seenReplyType;
            }
          }
        }
        continue;
      }

      // New email — fetch full body so the classifier can use actual content
      const body = await fetchEmailBody(buyer.zoho_record_id, buyer.zoho_module || 'Contacts', email.message_id, accessToken);

      // Auto-replies (OOO, after-hours) go straight to safebox — skip the classifier
      // so they can never be miscategorised as declined/signed/redlined.
      const autoReply = isAutoReply(email.subject ?? '', body);
      const rawStatus = autoReply ? 'replied' : classifyEmail(email.subject ?? '', body);

      // nda_signed keywords without an attachment → route to safebox for manual review
      const status = (rawStatus === 'nda_signed' && !hasAttachment) ? 'replied' : rawStatus;

      // Only promote reply_type when the classifier is confident (hit MIN_SCORE).
      // Sub-threshold emails (replied / no_response) stay in the safebox for manual review.
      const classifiedReplyType =
        status === 'nda_signed' ? 'signed' :
        status === 'redlined'   ? 'redlined' :
        status === 'declined'   ? 'declined' :
        null;

      const syncTx = db.transaction(() => {
        // Always log the email event regardless of pin state.
        insertEvent.run(email.message_id, dealId, buyer.id, 'in', status, email.subject, receivedAt, hasAttachment ? 1 : 0, email.from?.email ?? '', body);

        // Pinned buyers are manually classified — skip all field updates so
        // sync can never overwrite a manual placement.
        if (buyer.pinned) return;

        // Stamp last_reply_at with the most recent matching reply
        updateReplyStamp.run(receivedAt, buyer.id, receivedAt);

        // Update reply_type — never downgrade to declined, but signed↔redlined is bidirectional
        let bucketMoved = false;
        if (classifiedReplyType) {
          const currentRank = REPLY_RANK[buyer.reply_type] ?? 0;
          const newRank = REPLY_RANK[classifiedReplyType] ?? 0;
          const shouldUpdate = newRank > currentRank || (newRank === 2 && currentRank === 2 && classifiedReplyType !== buyer.reply_type);
          if (shouldUpdate) {
            setReplyType.run(classifiedReplyType, buyer.id);
            setHasNewReply.run(0, buyer.id);
            buyer.reply_type = classifiedReplyType;
            bucketMoved = true;
            // A bucket move IS an update — without this, a buyer whose second email
            // moves them (last_reply_at already set, nda_status not escalated) was
            // invisible in the "N buyers updated" toast.
            updatedBuyerIds.add(buyer.id);
            insertActivity.run(dealId, buyer.id, 'email_sync_classified', JSON.stringify({ batchId, classifiedAs: classifiedReplyType, subject: email.subject ?? '' }));
          }
        }

        // Show a "Reply" tag on the card only when a reply arrives but the
        // buyer doesn't move buckets. Auto-replies are excluded.
        if (!autoReply && !bucketMoved) setHasNewReply.run(1, buyer.id);

        // Escalate nda_status if the classification warrants it
        const newStatus = higherStatus(status, buyer.nda_status);
        if (newStatus !== buyer.nda_status && STATUS_RANK[newStatus] > STATUS_RANK['replied']) {
          updateNdaStatus.run(newStatus, buyer.id);
          buyer.nda_status = newStatus;
          updatedBuyerIds.add(buyer.id);
        } else if (!buyer.last_reply_at || buyer.last_reply_at < receivedAt) {
          if (!buyer.last_reply_at) updatedBuyerIds.add(buyer.id);
          buyer.last_reply_at = receivedAt;
        }
      });

      syncTx();
    }

    updateSyncStamp.run(buyer.id);
    ctx.emit({ type: 'progress', phase: 'buyers', done: ++buyersDone, total: buyers.length });
    return { synced };
  });

  // ── Domain expansion pass ────────────────────────────────────────────────
  // For each buyer domain, search Zoho for other contacts at that domain and
  // attribute any matching inbound replies to the buyer. This handles the case
  // where a colleague (e.g. sarah@bigfund.com) replies instead of the primary
  // contact (john@bigfund.com) and Zoho stores the reply on Sarah's record.
  // When two buyers share a domain, the one with the lowest id gets the credit.
  // The main loop above is entirely unchanged; failures here are non-fatal.

  const domainBuyerMap = new Map<string, BuyerRow>();
  for (const buyer of buyers) {
    const atIdx = buyer.email.indexOf('@');
    if (atIdx === -1) continue;
    const domain = buyer.email.slice(atIdx + 1).toLowerCase();
    // Skip consumer/free domains — searching them returns unrelated strangers,
    // never a deal colleague, and the search is pure wasted latency.
    if (CONSUMER_EMAIL_DOMAINS.has(domain)) continue;
    if (!domainBuyerMap.has(domain)) domainBuyerMap.set(domain, buyer);
  }

  let expandedSynced = 0;
  let domainsDone = 0;

  try {
    // Search each unique domain with bounded concurrency instead of serially —
    // this is the dominant scaling term (one Zoho search round-trip per domain).
    // Each domain maps to a distinct buyer, so the parallel tasks never mutate a
    // shared buyer; SQLite writes stay serialized on the single JS thread.
    const expandCounts = await mapPool([...domainBuyerMap.entries()], DOMAIN_CONCURRENCY, async ([domain, buyer]) => {
      if (ctx.isCancelled() || Date.now() > ctx.deadline) {
        return 0;
      }
      let count = 0;

      let domainContacts: Array<{ id: string; email: string }>;
      try {
        domainContacts = await searchZohoContactsByDomain(domain, accessToken);
      } catch {
        ctx.emit({ type: 'progress', phase: 'domain', done: ++domainsDone, total: domainBuyerMap.size });
        return 0;
      }

      const colleagues = domainContacts.filter(c => c.id !== buyer.zoho_record_id);
      if (colleagues.length === 0) {
        ctx.emit({ type: 'progress', phase: 'domain', done: ++domainsDone, total: domainBuyerMap.size });
        return 0;
      }

      // Fetch all colleagues' email lists in parallel — usually 0–1 colleagues,
      // so this is bounded naturally; the cap guards the rare large shared domain.
      const colleagueEmails = await mapPool(colleagues, DOMAIN_CONCURRENCY, async (contact) => {
        try {
          const emails = await fetchContactEmails(contact.id, 'Contacts', accessToken);
          return { contact, emails };
        } catch {
          return { contact, emails: [] as ZohoEmail[] };
        }
      });

      for (const { contact, emails } of colleagueEmails) {
        const matching = emails
          .filter(e => e.sent === false && subjectMatchesDeal(e.subject ?? '', deal.name))
          .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
        count += matching.length;

        for (const email of matching) {
          if (!email.message_id) continue;

          const hasAttachment =
            (Array.isArray(email.attachments) && email.attachments.length > 0) ||
            (Array.isArray(email.attachment)  && email.attachment.length  > 0) ||
            email.has_attachment === true || email.has_attachment === 1 ||
            (typeof email.attachment_count === 'number' && email.attachment_count > 0);

          const seen = seenCheck.get(email.message_id) as { id: number; has_attachment: number; classified_status: string } | undefined;
          const receivedAt = email.time ?? '';

          if (seen) {
            if (seen.has_attachment === 0 && hasAttachment) fixAttachment.run(email.message_id);
            continue;
          }

          const body = await fetchEmailBody(contact.id, 'Contacts', email.message_id, accessToken);
          const autoReply = isAutoReply(email.subject ?? '', body);
          const rawStatus = autoReply ? 'replied' : classifyEmail(email.subject ?? '', body);
          const status = (rawStatus === 'nda_signed' && !hasAttachment) ? 'replied' : rawStatus;

          const classifiedReplyType =
            status === 'nda_signed' ? 'signed'   :
            status === 'redlined'   ? 'redlined' :
            status === 'declined'   ? 'declined' :
            null;

          const expandTx = db.transaction(() => {
            insertEvent.run(
              email.message_id, dealId, buyer.id, 'in', status,
              email.subject, receivedAt, hasAttachment ? 1 : 0,
              email.from?.email ?? contact.email, body,
            );

            if (buyer.pinned) return;

            updateReplyStamp.run(receivedAt, buyer.id, receivedAt);

            if (classifiedReplyType) {
              const currentRank = REPLY_RANK[buyer.reply_type] ?? 0;
              const newRank     = REPLY_RANK[classifiedReplyType] ?? 0;
              const shouldUpdate =
                newRank > currentRank ||
                (newRank === 2 && currentRank === 2 && classifiedReplyType !== buyer.reply_type);
              if (shouldUpdate) {
                setReplyType.run(classifiedReplyType, buyer.id);
                setHasNewReply.run(0, buyer.id);
                buyer.reply_type = classifiedReplyType;
                insertActivity.run(
                  dealId, buyer.id,
                  'email_sync_domain_expansion',
                  JSON.stringify({
                    batchId,
                    classifiedAs: classifiedReplyType,
                    subject: email.subject ?? '',
                    fromEmail: email.from?.email ?? contact.email,
                    attributedTo: buyer.email,
                    domain,
                  }),
                );
                updatedBuyerIds.add(buyer.id);
              }
            } else if (!autoReply && buyer.reply_type) {
              setHasNewReply.run(1, buyer.id);
            }

            const newNdaStatus = higherStatus(status, buyer.nda_status);
            if (newNdaStatus !== buyer.nda_status && STATUS_RANK[newNdaStatus] > STATUS_RANK['replied']) {
              updateNdaStatus.run(newNdaStatus, buyer.id);
              buyer.nda_status = newNdaStatus;
              updatedBuyerIds.add(buyer.id);
            } else if (!buyer.last_reply_at || buyer.last_reply_at < receivedAt) {
              if (!buyer.last_reply_at) updatedBuyerIds.add(buyer.id);
              buyer.last_reply_at = receivedAt;
            }
          });

          expandTx();
        }
      }

      ctx.emit({ type: 'progress', phase: 'domain', done: ++domainsDone, total: domainBuyerMap.size });
      return count;
    });

    expandedSynced = expandCounts.reduce((s, n) => s + n, 0);
  } catch (err) {
    console.error('[EmailSync] Domain expansion failed — main sync results preserved:', err);
  }

  if (buyersSkipped > 0) ctx.emit({ type: 'partial', remaining: buyersSkipped });

  const totalSynced  = buyerResults.reduce((s, r) => s + r.synced, 0) + expandedSynced;
  const totalUpdated = updatedBuyerIds.size;

  insertActivity.run(dealId, null, 'sync_completed', JSON.stringify({ batchId, updated: totalUpdated, synced: totalSynced, expandedSynced }));

  return { synced: totalSynced, updated: totalUpdated };
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const dealIdParam = searchParams.get('dealId');
  if (!dealIdParam) return NextResponse.json({ error: 'dealId is required' }, { status: 400 });

  const dealId = parseInt(dealIdParam, 10);
  const db = getDb();

  const deal = db.prepare('SELECT id, name FROM deals WHERE id = ?').get(dealId) as { id: number; name: string } | undefined;
  if (!deal) return NextResponse.json({ error: 'Deal not found' }, { status: 404 });

  // Reject a concurrent sync for the same deal up front (plain JSON, not a stream).
  if (activeSyncs.has(dealId)) {
    return NextResponse.json({ error: 'Sync already in progress', inProgress: true }, { status: 409 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit: Emit = (e) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(JSON.stringify(e) + '\n')); } catch { /* stream closed */ }
      };
      const ctx: SyncCtx = { emit, deadline: Date.now() + SYNC_BUDGET_MS, isCancelled: () => closed };

      activeSyncs.add(dealId);
      try {
        // TEST-ONLY: if this deal has seeded mock replies, run the local mock sync
        // (same classifier + update logic, no Zoho calls).
        const mockCount = db.prepare('SELECT COUNT(*) AS c FROM mock_inbound_emails WHERE deal_id = ?').get(dealId) as { c: number };
        if (mockCount.c > 0) {
          const summary = runMockSync(db, deal, ctx);
          emit({ type: 'done', ...summary, dealId });
        } else {
          const buyers = db.prepare(
            "SELECT * FROM buyers WHERE deal_id = ? AND zoho_record_id != '' AND zoho_record_id IS NOT NULL ORDER BY id ASC"
          ).all(dealId) as BuyerRow[];

          if (buyers.length === 0) {
            emit({ type: 'start', total: 0 });
            emit({ type: 'done', synced: 0, updated: 0, dealId, message: 'No buyers with Zoho records' });
          } else {
            const accessToken = await getZohoAccessToken();
            const summary = await runZohoSync(db, deal, buyers, accessToken, ctx);
            emit({ type: 'done', ...summary, dealId });
          }
        }
      } catch (error) {
        console.error('[EmailSync] Error:', error);
        emit({ type: 'error', message: error instanceof Error ? error.message : 'Unknown error' });
      } finally {
        activeSyncs.delete(dealId);
        closed = true;
        try { controller.close(); } catch { /* already closed */ }
      }
    },
    cancel() {
      // Client disconnected (navigation / tab close). Stop launching new work;
      // partial progress is persisted and a re-run resumes it safely. The
      // per-deal lock is NOT released here — start() keeps running until it
      // observes isCancelled(), and releasing early would let a second sync
      // overlap with the still-draining first one. The finally block in
      // start() is the single release point.
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
