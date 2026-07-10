# Ardent CIM App

Internal deal-pipeline tool for Ardent Advisory Group (M&A advisory). One admin user
manages "deals" (a company being sold), attaches buyers from Zoho CRM, emails them
teaser/NDA/CIM documents via the Zoho Send Mail API, and tracks NDA replies on a
kanban board. Inbound replies are pulled from Zoho and auto-classified by a
keyword-scoring classifier.

## Stack

- Next.js 15.3.1 (App Router, stock npm build), React 19, TypeScript strict
- better-sqlite3 (synchronous) — DB file at `data/ardent.db` (gitignored, WAL mode)
- Zoho CRM v8 API (send mail, contact emails, file upload) + Zoho Campaigns v1.1
- Styling: inline style objects using `COLORS` from `app/lib/colors.ts`; shared button
  classes (`.btn-primary` etc.) in `app/globals.css`. Tailwind is imported but the
  codebase does not use utility classes.

## Commands

- `npm run dev` — dev server on :3000 (often already running; check before starting another)
- `npm run build` / `npx tsc --noEmit` / `npx eslint .` — all must pass
- `npm run test:classifier` — classifier suite (bin/test-classifier.ts).
  **59/61 is the current baseline**: 2 "Mixed Signals" cases fail pre-existing
  (signed-but-with-redlines should prefer redlined). Don't chase these unless asked.
- `npm run test:transcripts` — API smoke test against a running dev server
- `npm run seed:deal` / `npx tsx bin/seed-mock-sync.ts` — seed test data
  (`CLEANUP=1` variants remove it). Mock-sync deals exercise Sync Replies without Zoho.

## Environment (.env.local, gitignored)

`ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_FROM_EMAIL`,
`ZOHO_FROM_NAME` (optional), `ADMIN_PASSWORD` (optional; default admin credentials are
seeded on first boot only when the users table is empty).

## Layout — where things actually are

- `app/page.tsx` (~1300 lines) — BOTH the deal dashboard and the multi-step deal wizard
  (Upload Docs → Add Buyers → Send Teaser → Tracking kanban → Summary). Steps shift by
  `deal.mode`: `automatic` (app sends emails), `hybrid` (user sends, app syncs replies),
  `manual` (checkbox tracking table only).
- `app/api/*` — JSON route handlers, most wrapped in `withAuth` (app/lib/auth.ts).
- `app/zoho`, `app/zoho/contacts`, `app/zoho/campaigns[/listKey]` — **route handlers,
  not pages** (fetch endpoints that proxy Zoho). `POST /zoho` sends mail.
- `app/api/emails/sync/route.ts` — the sync engine. Streams NDJSON progress events,
  holds a per-deal in-process lock (`activeSyncs` Set), 90s wall-clock budget, bounded
  concurrency via `mapPool` (app/lib/syncHelpers.ts). If a deal has rows in
  `mock_inbound_emails`, sync reads those instead of Zoho (test path).
- `app/lib/emailClassifier.ts` — keyword-scoring classifier. Weighted regex rules per
  category, `MIN_SCORE = 5`, two passes (fresh reply text first; full thread only to
  promote nda_signed). `subjectMatchesDeal` is how replies are matched to deals: the
  subject must contain the deal name as whole words (relies on email threading —
  subjects are never modified by the app).
- `app/lib/db.ts` — full schema in `initializeSchema`. Migrations are idempotent
  `try { ALTER TABLE ... } catch {}` lines; add new columns the same way. Also the
  daily email quota (100/day, `email_quota` table).
- `app/components/ModalOverlay.tsx` — all modals in one file, driven by the `Modal`
  discriminated union in `app/types.ts` and a large `ModalCtx` prop object.
- `bin/` — tsx test/seed harnesses, not app code (lint relaxed for them; each script
  ends with `export {}` to avoid global-scope collisions in tsc).

## Domain model (get this right — easy to hallucinate)

- Buyer status fields are SEPARATE axes, not one enum:
  - `teaser_status`: pending | sent | resent (API-validated set)
  - `nda_status`: none | sent | replied | redlined | nda_signed | declined (escalates
    monotonically via `STATUS_RANK` during sync)
  - `reply_type`: '' | signed | redlined | declined — this is what drives the kanban
    buckets; `cim_status`: none | sent
  - `pinned=1` means manually placed: sync must never overwrite that buyer's fields
  - `has_new_reply` shows the yellow "Reply" tag on cards
- Kanban buckets are DERIVED in page.tsx (`noReply`; `safebox` = replied but
  unclassified; `signed`; `cimSent` = signed + CIM sent; `redlined`; `declined`).
- Manual-mode deals track via `nda_status` (checkbox table), NOT `reply_type` —
  code that reads only `reply_type` undercounts manual deals.
- Uploaded documents (teaser/CIM/NDA) are **never stored server-side** — only
  filenames in the `deals` row. The `File` objects live in client memory for the
  session and are base64-uploaded to Zoho ZFS per send; after a reload the user must
  re-attach files before sending.
- `email_events` is the reply ledger; dedup key is `zoho_message_id` — re-running
  sync is always safe. Only `direction='in'` rows are ever written today.
- Sessions: `session` cookie, 64-hex token in the `sessions` table, 8h absolute
  expiry. Middleware does a format check (JSON 401 for `/api/*` and `/zoho*`, redirect
  for pages); `layout.tsx` does the real DB validation.

## Conventions & gotchas

- better-sqlite3 is synchronous — no awaits between statements inside a
  `db.transaction`; DB-touching streaming routes need `runtime = 'nodejs'`.
- Route errors: `NextResponse.json({ error }, { status })`; happy path returns the
  affected row(s). Dynamic route params are async: `{ params }: { params: Promise<...> }`.
- Prefer `withAuth` for new API routes; it handles the 401 + try/catch envelope.
- The working tree is often intentionally dirty — do NOT commit or push unless the
  user explicitly asks.
- `data/` and `.env.local` are gitignored; never commit them.
- The dev server on :3000 is usually the user's own — check with `lsof` and use
  another port (e.g. `npx next start -p 3111`) for testing; processes share the DB (WAL).
