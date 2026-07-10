#!/usr/bin/env npx tsx
/**
 * Stress / edge-case harness for the buyer-transcript feature.
 * Run with:  npm run test:transcripts   (dev server must be running)
 *
 * It logs in, creates a throwaway deal + buyer, runs a battery of normal,
 * adversarial, bulk, and concurrent cases against the real API, verifies
 * round-trip integrity and the summary transcript_count, then deletes the
 * test deal (cascades the buyer + transcripts) so your real data is untouched.
 *
 * Env overrides:
 *   BASE_URL        (default http://localhost:3000)
 *   ADMIN_USER      (default admin)
 *   ADMIN_PASSWORD  (default ArdentAdmin2024!)
 */

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const USER = process.env.ADMIN_USER || 'admin';
const PASS = process.env.ADMIN_PASSWORD || 'ArdentAdmin2024!';
const CAP = 2_000_000; // must match MAX_CONTENT_LENGTH in the POST route

let cookie = '';

type Resp = { status: number; body: any };

async function api(path: string, opts: { method?: string; body?: unknown } = {}): Promise<Resp> {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* no body */ }
  return { status: res.status, body };
}

// ---- results table ---------------------------------------------------------
const results: { label: string; ok: boolean; detail: string }[] = [];
function check(label: string, ok: boolean, detail = '') {
  results.push({ label, ok, detail });
  const tag = ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m';
  console.log(`  ${tag}  ${label}${detail ? `  — ${detail}` : ''}`);
}

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: USER, password: PASS }),
  });
  const raw = res.headers.get('set-cookie') || '';
  const m = raw.match(/session=([^;]+)/);
  if (!res.ok || !m) {
    throw new Error(`Login failed (status ${res.status}). Set ADMIN_USER / ADMIN_PASSWORD env if you changed the admin password.`);
  }
  cookie = `session=${m[1]}`;
}

async function main() {
  console.log(`\nStress-testing transcripts against ${BASE}\n`);
  await login();

  // ---- setup: throwaway deal + buyer --------------------------------------
  const dealRes = await api('/api/deals', { method: 'POST', body: { name: 'STRESS TEST — transcripts (safe to delete)' } });
  const dealId = dealRes.body?.deal?.id;
  if (!dealId) throw new Error(`Could not create test deal: ${JSON.stringify(dealRes.body)}`);
  const buyerRes = await api('/api/buyers', { method: 'POST', body: { dealId, name: 'Stress Buyer', email: 'stress@example.com' } });
  const buyerId = buyerRes.body?.buyer?.id;
  if (!buyerId) throw new Error(`Could not create test buyer: ${JSON.stringify(buyerRes.body)}`);
  console.log(`Setup: dealId=${dealId} buyerId=${buyerId}\n`);

  const post = (body: unknown) => api(`/api/buyers/${buyerId}/transcripts`, { method: 'POST', body });
  const list = () => api(`/api/buyers/${buyerId}/transcripts`);

  try {
    console.log('Integrity & validation cases:');

    // 1. normal round-trip
    {
      const content = 'Call with buyer.\nDiscussed price, timeline, and next steps.';
      const r = await post({ title: 'Intro call', content });
      check('normal upload returns stored content verbatim', r.status === 200 && r.body?.transcript?.content === content, `status ${r.status}`);
    }

    // 2. unicode / multibyte round-trip
    {
      const content = 'café ☕ 日本語 — Привет 🚀 \u{1F600} emojis and accents';
      const r = await post({ title: 'unicode', content });
      check('unicode/emoji content preserved exactly', r.status === 200 && r.body?.transcript?.content === content);
    }

    // 3. injection-ish / special chars stored verbatim (params, not interpolation)
    {
      const content = `'; DROP TABLE transcripts; --\n"quotes" \\backslash\\ \t tab; semicolons;`;
      const r = await post({ title: 'sql-ish', content });
      const stored = r.body?.transcript?.content === content;
      const stillAlive = (await list()).status === 200; // table not dropped
      check('SQL-injection-style content stored verbatim, table intact', r.status === 200 && stored && stillAlive);
    }

    // 4. VTT-style transcript with timestamps + blank lines
    {
      const content = 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nHello, thanks for joining.\n\n00:00:05.000 --> 00:00:09.000\nLet’s get started.';
      const r = await post({ title: 'meeting.vtt', content });
      check('.vtt-style content round-trips', r.status === 200 && r.body?.transcript?.content === content);
    }

    // 5. empty content rejected
    {
      const r = await post({ title: 'empty', content: '' });
      check('empty content rejected with 400', r.status === 400);
    }

    // 6. whitespace-only rejected
    {
      const r = await post({ title: 'ws', content: '   \n\t  ' });
      check('whitespace-only content rejected with 400', r.status === 400);
    }

    // 7. large near-cap accepted
    {
      const content = 'a'.repeat(CAP - 100);
      const r = await post({ title: 'near-cap', content });
      check(`near-cap upload (${(content.length / 1e6).toFixed(2)}M chars) accepted`, r.status === 200 && r.body?.transcript?.content?.length === content.length);
      if (r.body?.transcript?.id) await api(`/api/transcripts/${r.body.transcript.id}`, { method: 'DELETE' }); // keep list light
    }

    // 8. oversize rejected
    {
      const content = 'a'.repeat(CAP + 1);
      const r = await post({ title: 'oversize', content });
      check('oversize upload (> cap) rejected with 400', r.status === 400);
    }

    // 9. missing title defaults gracefully
    {
      const r = await post({ content: 'no title here' });
      check('missing title accepted (defaults to empty)', r.status === 200 && r.body?.transcript?.title === '');
    }

    // 10. unknown buyer -> 404
    {
      const r = await api('/api/buyers/999999999/transcripts', { method: 'POST', body: { content: 'x' } });
      check('POST to nonexistent buyer returns 404', r.status === 404);
    }

    console.log('\nBulk, concurrency & count cases:');

    const before = (await list()).body?.transcripts?.length ?? 0;

    // 11. bulk sequential
    {
      const N = 50;
      const t0 = Date.now();
      for (let i = 0; i < N; i++) await post({ title: `bulk-${i}`, content: `transcript number ${i}` });
      const ms = Date.now() - t0;
      const rows = (await list()).body?.transcripts ?? [];
      const newestFirst = rows.length > 1 && rows[0].id > rows[rows.length - 1].id;
      check(`50 sequential uploads land (${ms}ms total)`, rows.length >= before + N);
      check('list ordered newest-first', newestFirst);
    }

    // 12. concurrency burst
    {
      const N = 25;
      const countBefore = (await list()).body?.transcripts?.length ?? 0;
      const t0 = Date.now();
      const rs = await Promise.all(Array.from({ length: N }, (_, i) => post({ title: `concurrent-${i}`, content: `c${i}` })));
      const ms = Date.now() - t0;
      const allOk = rs.every(r => r.status === 200);
      const countAfter = (await list()).body?.transcripts?.length ?? 0;
      check(`25 concurrent uploads all succeed (${ms}ms)`, allOk);
      check('all 25 concurrent rows persisted (no lost writes)', countAfter === countBefore + N, `${countBefore} -> ${countAfter}`);
    }

    // 13. summary transcript_count matches actual list
    {
      const listLen = (await list()).body?.transcripts?.length ?? -1;
      const t0 = Date.now();
      const deal = await api(`/api/deals/${dealId}`);
      const ms = Date.now() - t0;
      const b = (deal.body?.deal?.buyers ?? []).find((x: any) => x.id === buyerId);
      check('deal summary transcript_count matches list length', b?.transcript_count === listLen, `count=${b?.transcript_count} list=${listLen}`);
      check(`deal GET with count subquery is fast (${ms}ms)`, ms < 2000, `${ms}ms`);
    }

    console.log('\nDelete cases:');

    // 14. delete one drops the count
    {
      const rows = (await list()).body?.transcripts ?? [];
      const target = rows[0]?.id;
      const before2 = rows.length;
      const del = await api(`/api/transcripts/${target}`, { method: 'DELETE' });
      const after = (await list()).body?.transcripts?.length ?? -1;
      check('delete removes one transcript', del.status === 200 && after === before2 - 1);
    }

    // 15. delete nonexistent -> 404
    {
      const r = await api('/api/transcripts/999999999', { method: 'DELETE' });
      check('delete nonexistent transcript returns 404', r.status === 404);
    }
  } finally {
    // ---- teardown: deleting the deal cascades buyers + transcripts --------
    const del = await api(`/api/deals/${dealId}`, { method: 'DELETE' });
    console.log(`\nTeardown: deleted test deal ${dealId} (status ${del.status})`);
  }

  // ---- summary -------------------------------------------------------------
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) {
    console.log('\nFailures:');
    failed.forEach(f => console.log(`  - ${f.label} ${f.detail}`));
    process.exit(1);
  }
  console.log('All transcript stress checks passed. ✔');
}

main().catch(err => { console.error('\nHarness error:', err.message); process.exit(1); });

// Make this file a module so its top-level names do not collide with the
// other bin/ scripts in the global script scope (tsc --noEmit).
export {};
