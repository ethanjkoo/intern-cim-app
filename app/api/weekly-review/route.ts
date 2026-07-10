import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '../../lib/auth';
import { getDb } from '../../lib/db';

function currentMonday(): string {
  const d = new Date();
  const day = d.getUTCDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function formatLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

const EMAIL_ACTIONS = `'teaser_sent','teaser_resent','nda_sent','cim_sent','thankyou_sent','followup_sent'`;

// Runs one GROUP BY deal_id query and returns deal_id -> count. Replaces the old
// per-deal query loops (one round trip per deal) with a single scan per metric.
function groupByDeal(
  db: ReturnType<typeof getDb>,
  sql: string,
  ...params: (string | number)[]
): Map<number, number> {
  const rows = db.prepare(sql).all(...params) as { deal_id: number; c: number }[];
  const m = new Map<number, number>();
  for (const r of rows) m.set(r.deal_id, r.c);
  return m;
}

export async function GET(req: NextRequest) {
  if (!getSessionUser(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('mode');

  if (mode === 'total') {
    return getTotal();
  }

  const rawWeekStart = searchParams.get('weekStart');
  const weekStart = rawWeekStart ?? currentMonday();
  const weekEnd   = addDays(weekStart, 7);
  const thisMon   = currentMonday();
  const hasNext   = weekStart < thisMon;

  const db = getDb();

  const { ndaSigned } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS ndaSigned FROM email_events ee
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'nda_signed' AND ee.received_at >= ? AND ee.received_at < ?
  `).get(weekStart, weekEnd) as { ndaSigned: number };

  const { declined } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS declined FROM email_events ee
    JOIN buyers b ON b.id = ee.buyer_id
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'declined' AND ee.received_at >= ? AND ee.received_at < ?
      AND b.reply_type = 'declined'
  `).get(weekStart, weekEnd) as { declined: number };

  const { redlined } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS redlined FROM email_events ee
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'redlined' AND ee.received_at >= ? AND ee.received_at < ?
  `).get(weekStart, weekEnd) as { redlined: number };

  const { noResponse } = db.prepare(`
    SELECT COUNT(DISTINCT al.buyer_id) AS noResponse FROM activity_log al
    JOIN buyers b ON b.id = al.buyer_id
    JOIN deals d ON d.id = al.deal_id
    WHERE al.action = 'teaser_sent' AND al.created_at >= ? AND al.created_at < ?
      AND (b.last_reply_at IS NULL OR b.last_reply_at = '')
      AND (b.reply_type IS NULL OR b.reply_type = '')
  `).get(weekStart, weekEnd) as { noResponse: number };

  const { emailsSent } = db.prepare(`
    SELECT COUNT(*) AS emailsSent FROM activity_log al
    JOIN deals d ON d.id = al.deal_id
    WHERE al.action IN (${EMAIL_ACTIONS}) AND al.created_at >= ? AND al.created_at < ?
  `).get(weekStart, weekEnd) as { emailsSent: number };

  const { cimSent } = db.prepare(`
    SELECT COUNT(*) AS cimSent FROM activity_log al
    JOIN deals d ON d.id = al.deal_id
    WHERE al.action = 'cim_sent' AND al.created_at >= ? AND al.created_at < ?
  `).get(weekStart, weekEnd) as { cimSent: number };

  const deals = db.prepare('SELECT id, name FROM deals ORDER BY created_at DESC').all() as { id: number; name: string }[];

  // One grouped scan per metric instead of one query per deal (old N+1).
  const ndaByDeal = groupByDeal(db, `
    SELECT ee.deal_id, COUNT(DISTINCT ee.buyer_id) AS c FROM email_events ee
    WHERE ee.classified_status = 'nda_signed' AND ee.received_at >= ? AND ee.received_at < ?
    GROUP BY ee.deal_id
  `, weekStart, weekEnd);

  const declinedByDeal = groupByDeal(db, `
    SELECT ee.deal_id, COUNT(DISTINCT ee.buyer_id) AS c FROM email_events ee
    JOIN buyers b ON b.id = ee.buyer_id
    WHERE ee.classified_status = 'declined' AND ee.received_at >= ? AND ee.received_at < ?
      AND b.reply_type = 'declined'
    GROUP BY ee.deal_id
  `, weekStart, weekEnd);

  const redlinedByDeal = groupByDeal(db, `
    SELECT ee.deal_id, COUNT(DISTINCT ee.buyer_id) AS c FROM email_events ee
    WHERE ee.classified_status = 'redlined' AND ee.received_at >= ? AND ee.received_at < ?
    GROUP BY ee.deal_id
  `, weekStart, weekEnd);

  const noResponseByDeal = groupByDeal(db, `
    SELECT al.deal_id, COUNT(DISTINCT al.buyer_id) AS c FROM activity_log al
    JOIN buyers b ON b.id = al.buyer_id
    WHERE al.action = 'teaser_sent' AND al.created_at >= ? AND al.created_at < ?
      AND (b.last_reply_at IS NULL OR b.last_reply_at = '')
      AND (b.reply_type IS NULL OR b.reply_type = '')
    GROUP BY al.deal_id
  `, weekStart, weekEnd);

  const emailsByDeal = groupByDeal(db, `
    SELECT al.deal_id, COUNT(*) AS c FROM activity_log al
    WHERE al.action IN (${EMAIL_ACTIONS}) AND al.created_at >= ? AND al.created_at < ?
    GROUP BY al.deal_id
  `, weekStart, weekEnd);

  const cimByDeal = groupByDeal(db, `
    SELECT al.deal_id, COUNT(*) AS c FROM activity_log al
    WHERE al.action = 'cim_sent' AND al.created_at >= ? AND al.created_at < ?
    GROUP BY al.deal_id
  `, weekStart, weekEnd);

  const dealRows = deals.map(deal => ({
    id: deal.id,
    name: deal.name,
    ndaSigned:  ndaByDeal.get(deal.id)        ?? 0,
    declined:   declinedByDeal.get(deal.id)   ?? 0,
    redlined:   redlinedByDeal.get(deal.id)   ?? 0,
    noResponse: noResponseByDeal.get(deal.id) ?? 0,
    emailsSent: emailsByDeal.get(deal.id)     ?? 0,
    cimSent:    cimByDeal.get(deal.id)        ?? 0,
  })).filter(d => d.ndaSigned + d.declined + d.redlined + d.noResponse + d.emailsSent + d.cimSent > 0);

  return NextResponse.json({
    weekStart,
    weekEnd: addDays(weekStart, 6),
    weekStartLabel: formatLabel(weekStart),
    weekEndLabel:   formatLabel(addDays(weekStart, 6)),
    stats: { ndaSigned, declined, redlined, noResponse, emailsSent, cimSent },
    deals: dealRows,
    hasNext,
  });
}

function getTotal(): NextResponse {
  const db = getDb();

  const { ndaSigned } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS ndaSigned FROM email_events ee
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'nda_signed'
  `).get() as { ndaSigned: number };

  const { declined } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS declined FROM email_events ee
    JOIN buyers b ON b.id = ee.buyer_id
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'declined' AND b.reply_type = 'declined'
  `).get() as { declined: number };

  const { redlined } = db.prepare(`
    SELECT COUNT(DISTINCT ee.buyer_id) AS redlined FROM email_events ee
    JOIN deals d ON d.id = ee.deal_id
    WHERE ee.classified_status = 'redlined'
  `).get() as { redlined: number };

  // Mirrors the weekly query: a safebox buyer (replied but unclassified) has
  // last_reply_at set and must not count as "No Response".
  const { noResponse } = db.prepare(`
    SELECT COUNT(*) AS noResponse FROM buyers b
    JOIN deals d ON d.id = b.deal_id
    WHERE (b.reply_type IS NULL OR b.reply_type = '')
      AND (b.last_reply_at IS NULL OR b.last_reply_at = '')
      AND b.teaser_status = 'sent'
  `).get() as { noResponse: number };

  const { emailsSent } = db.prepare(`
    SELECT COUNT(*) AS emailsSent FROM activity_log al
    JOIN deals d ON d.id = al.deal_id
    WHERE al.action IN (${EMAIL_ACTIONS})
  `).get() as { emailsSent: number };

  const { cimSent } = db.prepare(`
    SELECT COUNT(*) AS cimSent FROM activity_log al
    JOIN deals d ON d.id = al.deal_id
    WHERE al.action = 'cim_sent'
  `).get() as { cimSent: number };

  const { outreach } = db.prepare(`
    SELECT COUNT(*) AS outreach FROM buyers b
    JOIN deals d ON d.id = b.deal_id
    WHERE b.teaser_status = 'sent'
  `).get() as { outreach: number };

  const deals = db.prepare('SELECT id, name FROM deals ORDER BY created_at DESC').all() as { id: number; name: string }[];

  // One grouped scan per metric instead of one query per deal (old N+1).
  const ndaByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(DISTINCT buyer_id) AS c FROM email_events
    WHERE classified_status = 'nda_signed' GROUP BY deal_id
  `);

  const declinedByDeal = groupByDeal(db, `
    SELECT ee.deal_id, COUNT(DISTINCT ee.buyer_id) AS c FROM email_events ee
    JOIN buyers b ON b.id = ee.buyer_id
    WHERE ee.classified_status = 'declined' AND b.reply_type = 'declined'
    GROUP BY ee.deal_id
  `);

  const redlinedByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(DISTINCT buyer_id) AS c FROM email_events
    WHERE classified_status = 'redlined' GROUP BY deal_id
  `);

  const noResponseByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(*) AS c FROM buyers
    WHERE (reply_type IS NULL OR reply_type = '')
      AND (last_reply_at IS NULL OR last_reply_at = '')
      AND teaser_status = 'sent'
    GROUP BY deal_id
  `);

  const emailsByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(*) AS c FROM activity_log
    WHERE action IN (${EMAIL_ACTIONS}) GROUP BY deal_id
  `);

  const cimByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(*) AS c FROM activity_log
    WHERE action = 'cim_sent' GROUP BY deal_id
  `);

  const outreachByDeal = groupByDeal(db, `
    SELECT deal_id, COUNT(*) AS c FROM buyers WHERE teaser_status = 'sent' GROUP BY deal_id
  `);

  const dealRows = deals.map(deal => ({
    id: deal.id,
    name: deal.name,
    ndaSigned:  ndaByDeal.get(deal.id)        ?? 0,
    declined:   declinedByDeal.get(deal.id)   ?? 0,
    redlined:   redlinedByDeal.get(deal.id)   ?? 0,
    noResponse: noResponseByDeal.get(deal.id) ?? 0,
    emailsSent: emailsByDeal.get(deal.id)     ?? 0,
    cimSent:    cimByDeal.get(deal.id)        ?? 0,
    outreach:   outreachByDeal.get(deal.id)   ?? 0,
  }));

  return NextResponse.json({ stats: { ndaSigned, declined, redlined, noResponse, emailsSent, cimSent, outreach }, deals: dealRows });
}
