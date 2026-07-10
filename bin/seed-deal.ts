#!/usr/bin/env npx tsx
/**
 * Seeds a realistic deal so you can stress the UI + load paths before a real deal.
 * Run with:  npm run seed:deal              (dev server must be running)
 *            BUYERS=100 npm run seed:deal    (override buyer count)
 *
 * It logs in, creates a deal, bulk-creates N buyers spread across every status
 * bucket (pending / awaiting / safebox / signed / redlined / declined / CIM),
 * attaches a few transcripts, then prints the load timings for the dashboard
 * list and the deal view (both run the per-buyer correlated subqueries).
 *
 * It leaves the deal in place so you can open it in the UI and click around.
 * Delete it from the dashboard, or re-run with CLEANUP=1 to remove seeded deals.
 *
 * Env: BASE_URL, ADMIN_USER, ADMIN_PASSWORD, BUYERS (default 100),
 *      TRANSCRIPTS (default 10), CLEANUP (1 = delete seeded deals and exit)
 */

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const USER = process.env.ADMIN_USER || 'admin';
const PASS = process.env.ADMIN_PASSWORD || 'ArdentAdmin2024!';
const BUYERS = parseInt(process.env.BUYERS || '100', 10);
const TRANSCRIPTS = parseInt(process.env.TRANSCRIPTS || '10', 10);
const SEED_TAG = '[SEED]';

let cookie = '';

async function api(path: string, opts: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* */ }
  return { status: res.status, body };
}

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USER, password: PASS }),
  });
  const m = (res.headers.get('set-cookie') || '').match(/session=([^;]+)/);
  if (!res.ok || !m) throw new Error(`Login failed (status ${res.status}). Set ADMIN_USER / ADMIN_PASSWORD env if you changed the password.`);
  cookie = `session=${m[1]}`;
}

// Run async tasks with a bounded concurrency so we don't open hundreds of sockets.
async function pool<T>(items: T[], limit: number, fn: (item: T, i: number) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; await fn(items[idx], idx); }
  }));
}

const time = async (label: string, fn: () => Promise<any>) => {
  const t0 = Date.now();
  const r = await fn();
  const ms = Date.now() - t0;
  console.log(`  ${ms.toString().padStart(5)}ms  ${label}`);
  return { ms, r };
};

async function cleanup() {
  const { body } = await api('/api/deals');
  const seeded = (body?.deals ?? []).filter((d: any) => String(d.name).includes(SEED_TAG));
  for (const d of seeded) await api(`/api/deals/${d.id}`, { method: 'DELETE' });
  console.log(`Deleted ${seeded.length} seeded deal(s).`);
}

async function main() {
  await login();

  if (process.env.CLEANUP === '1') { await cleanup(); return; }

  console.log(`\nSeeding a ${BUYERS}-buyer deal at ${BASE}\n`);

  const dealRes = await api('/api/deals', { method: 'POST', body: { name: `${SEED_TAG} Load test ${new Date().toISOString().slice(0, 16)}` } });
  const dealId = dealRes.body?.deal?.id;
  if (!dealId) throw new Error(`Could not create deal: ${JSON.stringify(dealRes.body)}`);

  // 1. bulk-create buyers
  const idxs = Array.from({ length: BUYERS }, (_, i) => i);
  const buyerIds: number[] = new Array(BUYERS);
  const t0 = Date.now();
  await pool(idxs, 12, async (_, i) => {
    const r = await api('/api/buyers', {
      method: 'POST',
      body: { dealId, name: `Buyer ${i + 1}`, email: `buyer${i + 1}@example.com`, company: `Company ${i + 1}`, zohoRecordId: `seed-${i + 1}` },
    });
    buyerIds[i] = r.body?.buyer?.id;
  });
  console.log(`Created ${buyerIds.filter(Boolean).length}/${BUYERS} buyers in ${Date.now() - t0}ms`);

  // 2. spread them across every bucket so the UI + reordering is realistic
  const now = new Date().toISOString();
  const statusFor = (i: number) => {
    const p = i % 10;
    if (p < 3) return { teaserStatus: 'pending' };                                    // 30% pending
    if (p < 5) return { teaserStatus: 'sent' };                                        // 20% awaiting reply
    if (p < 6) return { teaserStatus: 'sent', lastReplyAt: now };                      // 10% safebox
    if (p < 8) return { teaserStatus: 'sent', replyType: 'signed', lastReplyAt: now }; // 20% NDA signed
    if (p < 9) return { teaserStatus: 'sent', replyType: 'redlined', lastReplyAt: now };// 10% redlined
    return { teaserStatus: 'sent', replyType: 'declined', lastReplyAt: now };          // 10% declined
  };
  const t1 = Date.now();
  await pool(buyerIds, 12, async (id, i) => {
    if (!id) return;
    const body: any = statusFor(i);
    if (i % 13 === 0) body.cimStatus = 'sent'; // a few "CIM Delivered"
    await api(`/api/buyers/${id}`, { method: 'PUT', body });
  });
  console.log(`Set statuses across all buckets in ${Date.now() - t1}ms`);

  // 3. attach transcripts to the first few buyers (stress the new feature at scale)
  const sample = 'Call transcript.\n'.repeat(400); // ~7 KB each
  const t2 = Date.now();
  await pool(buyerIds.slice(0, TRANSCRIPTS), 6, async (id, i) => {
    if (!id) return;
    await api(`/api/buyers/${id}/transcripts`, { method: 'POST', body: { title: `Discovery call ${i + 1}`, content: sample } });
  });
  console.log(`Attached ${TRANSCRIPTS} transcripts in ${Date.now() - t2}ms`);

  // 4. measure the load paths that render the UI
  console.log('\nLoad timings (these run the per-buyer correlated subqueries):');
  await time(`dashboard list  GET /api/deals  (all deals + buyers)`, () => api('/api/deals'));
  await time(`deal view       GET /api/deals/${dealId}  (${BUYERS} buyers)`, () => api(`/api/deals/${dealId}`));
  // repeat the deal view to show warm timing
  await time(`deal view (2nd) GET /api/deals/${dealId}`, () => api(`/api/deals/${dealId}`));

  console.log(`\nDone. Open the deal in the UI:  ${BASE}  → dashboard → "${SEED_TAG} Load test…"`);
  console.log(`Delete it later from the dashboard, or run:  CLEANUP=1 npm run seed:deal`);
}

main().catch(err => { console.error('\nSeed error:', err.message); process.exit(1); });

// Make this file a module so its top-level names do not collide with the
// other bin/ scripts in the global script scope (tsc --noEmit).
export {};
