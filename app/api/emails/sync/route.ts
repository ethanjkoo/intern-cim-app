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

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db';
import { getZohoAccessToken } from '../../../lib/zoho';
import { classifyEmail, isAutoReply, subjectMatchesDeal } from '../../../lib/emailClassifier';
import { getSessionUser } from '../../../lib/auth';

interface ZohoEmail {
  message_id: string;
  subject: string;
  content: string;
  sent: boolean;
  from: { email: string; user_name: string };
  time: string;
  // Zoho may use any of these — checked at runtime
  attachments?: Array<unknown>;
  attachment?: Array<unknown> | Record<string, unknown>;
  has_attachment?: boolean | number;
  attachment_count?: number;
}

interface BuyerRow {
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

    nextIndex = (data.info?.more_records && pages < 3) ? data.info.next_index : undefined;
  } while (nextIndex);

  return all;
}

const STATUS_RANK: Record<string, number> = {
  nda_signed: 4, redlined: 3, declined: 2, replied: 1, no_response: 0, none: 0,
};

function higherStatus(a: string, b: string): string {
  return (STATUS_RANK[a] ?? 0) >= (STATUS_RANK[b] ?? 0) ? a : b;
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const dealIdParam = searchParams.get('dealId');

    if (!dealIdParam) {
      return NextResponse.json({ error: 'dealId is required' }, { status: 400 });
    }

    const dealId = parseInt(dealIdParam, 10);
    const db = getDb();

    const deal = db.prepare('SELECT id, name FROM deals WHERE id = ?').get(dealId) as { id: number; name: string } | undefined;
    if (!deal) {
      return NextResponse.json({ error: 'Deal not found' }, { status: 404 });
    }

    const buyers = db.prepare(
      "SELECT * FROM buyers WHERE deal_id = ? AND zoho_record_id != '' AND zoho_record_id IS NOT NULL ORDER BY id ASC"
    ).all(dealId) as BuyerRow[];

    if (buyers.length === 0) {
      return NextResponse.json({ synced: 0, updated: 0, message: 'No buyers with Zoho records' });
    }

    const accessToken = await getZohoAccessToken();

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
    // signed and redlined are peers — both rank 2, bidirectional transitions allowed.
    // declined can override redlined (buyer rejected after failed negotiation) but not signed.
    const REPLY_RANK: Record<string, number> = { signed: 3, redlined: 2, declined: 2 };
    const setReplyType = db.prepare('UPDATE buyers SET reply_type = ? WHERE id = ?');
    const setHasNewReply = db.prepare('UPDATE buyers SET has_new_reply = ? WHERE id = ?');
    const updateSyncStamp  = db.prepare("UPDATE buyers SET last_email_sync = datetime('now') WHERE id = ?");

    // Process all buyers in parallel — each buyer's Zoho fetches are independent.
    // SQLite ops are synchronous (better-sqlite3) so they serialize on the JS thread
    // naturally between awaits; no transaction interleaving is possible.
    const updatedBuyerIds = new Set<number>();

    const buyerResults = await Promise.all(buyers.map(async (buyer) => {
      let synced = 0;

      let emails: ZohoEmail[];
      try {
        emails = await fetchContactEmails(buyer.zoho_record_id, buyer.zoho_module || 'Contacts', accessToken);
      } catch (err) {
        console.error(`[EmailSync] Failed to fetch emails for contact ${buyer.zoho_record_id}:`, err);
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
              buyer.reply_type = classifiedReplyType;
              bucketMoved = true;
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
      return { synced };
    }));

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
      if (!domainBuyerMap.has(domain)) domainBuyerMap.set(domain, buyer);
    }

    let expandedSynced = 0;

    try {
      for (const [domain, buyer] of domainBuyerMap) {
        const domainContacts = await searchZohoContactsByDomain(domain, accessToken);
        const colleagues = domainContacts.filter(c => c.id !== buyer.zoho_record_id);
        if (colleagues.length === 0) continue;

        for (const contact of colleagues) {
          let contactEmails: ZohoEmail[];
          try {
            contactEmails = await fetchContactEmails(contact.id, 'Contacts', accessToken);
          } catch {
            continue;
          }

          const matching = contactEmails
            .filter(e => e.sent === false && subjectMatchesDeal(e.subject ?? '', deal.name))
            .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
          expandedSynced += matching.length;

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
              } else if (buyer.reply_type) {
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
      }
    } catch (err) {
      console.error('[EmailSync] Domain expansion failed — main sync results preserved:', err);
    }

    const totalSynced  = buyerResults.reduce((s, r) => s + r.synced, 0) + expandedSynced;
    const totalUpdated = updatedBuyerIds.size;

    insertActivity.run(dealId, null, 'sync_completed', JSON.stringify({ batchId, updated: totalUpdated, synced: totalSynced, expandedSynced }));

    return NextResponse.json({ synced: totalSynced, updated: totalUpdated, dealId });

  } catch (error) {
    console.error('[EmailSync] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
