// Simulated outbound mail. Kept out of demo.ts because middleware.ts imports that
// module and must not pull better-sqlite3 into the middleware bundle.

import type Database from 'better-sqlite3';

/**
 * Record a send that never left the building.
 *
 * Writes the outbound row to the email ledger so the message shows up in the email
 * chain modal, and — for a teaser — drops a reply into the mock inbox so the next
 * "Sync Replies" has something to classify. That closes the loop: send, sync, watch
 * the card move, which is the whole product in three clicks.
 */
export function recordDemoSend(
  db: Database.Database,
  p: {
    dealId: number;
    buyerId: number;
    buyerEmail: string;
    buyerName: string;
    dealName: string;
    emailType: string;
    subject: string;
    body: string;
  }
): void {
  const now = new Date().toISOString();
  // Suffixed with a timestamp because zoho_message_id is UNIQUE and a resend is a
  // legitimate second row.
  const messageId = `demo-out-${p.emailType}-${p.dealId}-${p.buyerId}-${Date.now()}`;

  db.prepare(`
    INSERT INTO email_events (
      zoho_message_id, deal_id, buyer_id, direction, classified_status,
      subject, received_at, has_attachment, from_email, body
    ) VALUES (?, ?, ?, 'out', '', ?, ?, 1, '', ?)
  `).run(messageId, p.dealId, p.buyerId, p.subject, now, p.body);

  // Only a teaser earns a reply, and only the first one — otherwise a resend would
  // queue a duplicate and the buyer would appear to reply twice.
  if (p.emailType !== 'teaser') return;

  const existing = db
    .prepare('SELECT 1 FROM mock_inbound_emails WHERE buyer_id = ? LIMIT 1')
    .get(p.buyerId);
  if (existing) return;

  // Roughly two thirds of simulated buyers reply at all; of those, most sign.
  const roll = p.buyerId % 3;
  if (roll === 2) return; // no reply — stays in Not Replied

  const signed = p.buyerId % 2 === 0;
  const body = signed
    ? 'Thanks — attached is the signed NDA, fully executed.\n\nBest,\n' + p.buyerName
    : 'Please find our redlines attached. A few comments on the confidentiality section.\n\n' + p.buyerName;

  db.prepare(`
    INSERT INTO mock_inbound_emails (
      message_id, deal_id, buyer_id, subject, body, from_email, has_attachment, received_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    `demo-reply-${p.buyerId}-${Date.now()}`,
    p.dealId,
    p.buyerId,
    // subjectMatchesDeal needs the deal name as whole words for the reply to match.
    `Re: ${p.dealName} — NDA`,
    body,
    p.buyerEmail,
    now
  );
}
