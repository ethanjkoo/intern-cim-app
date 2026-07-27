# Ardent CIM App

A full-stack deal-pipeline tool for M&A advisory. It manages the end-to-end
sell-side workflow — attaching prospective buyers from a CRM, emailing them
teaser / NDA / CIM documents, and tracking their replies on a kanban board where
inbound emails are **auto-classified** by a custom keyword-scoring engine.

Built and deployed as an internal tool for **Ardent Advisory Group**.

> **Stack:** Next.js 15 (App Router) · React 19 · TypeScript (strict) · SQLite (better-sqlite3) · Zoho CRM v8 API

---

## What it does

In M&A advisory, a banker markets a company for sale to a curated list of buyers.
Each buyer moves through a sequence of gated stages — receive a blind *teaser*,
sign an *NDA*, then receive the confidential information memorandum (*CIM*). This
app runs that pipeline:

- **Deal wizard** — a multi-step flow (Upload Docs → Add Buyers → Send Teaser →
  Tracking → Summary) that adapts to three operating modes: `automatic` (the app
  sends email), `hybrid` (user sends, app syncs replies), and `manual` (checkbox
  tracking only).
- **CRM-backed buyer lists** — buyers are pulled from Zoho CRM with their contact
  emails; documents are base64-uploaded to Zoho's file store and sent via the
  Send Mail API, with a daily send-quota guard.
- **Reply classification** — inbound email replies are matched to the right deal
  by subject threading and scored into `signed` / `redlined` / `declined` /
  unclassified buckets by a hand-tuned classifier (no external ML dependency).
- **Kanban tracking board** — buyers are derived into pipeline columns in real
  time, with manual pin/override that the sync engine is guaranteed never to clobber.

---

## Engineering highlights

These are the parts I'd point a reviewer at.

### 1. Keyword-scoring email classifier
`app/lib/emailClassifier.ts` — a dependency-free classifier that reads a raw email
reply and decides whether the buyer **signed**, sent **redlines**, or **declined**.
It uses weighted regex rules per category with a minimum-confidence threshold, and
runs two passes: the fresh reply text first, then the full quoted thread only to
promote a signed-NDA signal. Matching a reply to a deal relies purely on email
subject threading (whole-word deal-name match), so the app never has to mutate
outbound subject lines. Backed by a **61-case regression suite** (`npm run test:classifier`).

### 2. Streaming sync engine
`app/api/emails/sync/route.ts` — pulls inbound replies from Zoho and reconciles
buyer state. It:
- streams **NDJSON progress events** to the client so long syncs show live progress,
- holds a **per-deal in-process lock** to prevent overlapping runs,
- enforces a **90-second wall-clock budget** with **bounded concurrency** (a custom
  `mapPool`) so a slow CRM never hangs the request,
- is **idempotent** — dedup keyed on Zoho message ID, so re-running is always safe,
- escalates buyer status **monotonically** via a status-rank ladder and respects
  manually-pinned rows.

### 3. Multi-axis domain model
Buyer state is modeled as **separate axes** (`teaser_status`, `nda_status`,
`reply_type`, `cim_status`, `pinned`, `has_new_reply`) rather than a single enum —
because a real buyer can, e.g., have been sent an NDA, replied with redlines, and be
manually pinned all at once. Kanban columns are *derived* from these axes, and the
valid value sets are defined in one place (`app/lib/buyerStatus.ts`) from which both
the client type and the API validation are generated.

### 4. Synchronous SQLite, done carefully
`app/lib/db.ts` — uses `better-sqlite3` (synchronous, WAL mode) with a full schema
plus **idempotent migrations** (`try { ALTER TABLE … } catch {}`), a daily
email-quota table, and an append-only `email_events` reply ledger. Streaming DB
routes are pinned to the Node.js runtime.

### 5. Auth & sessions
Session-cookie auth with bcrypt-hashed credentials, a `sessions` table with 8-hour
absolute expiry, middleware that returns JSON `401`s for API routes and redirects
for pages, and real DB validation in the layout. Most route handlers are wrapped in
a `withAuth` helper that standardizes the 401 + error envelope.

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15.3 (App Router), React 19 |
| Language | TypeScript (strict mode) |
| Database | SQLite via better-sqlite3 (WAL) |
| External API | Zoho CRM v8 (OAuth refresh-token flow, send mail, contacts, file upload) |
| Auth | Cookie sessions + bcryptjs |
| Spreadsheet import | SheetJS (`xlsx`) |
| Testing | Custom tsx harnesses (classifier regression + API smoke tests) |

Roughly **8,000 lines** of TypeScript across **20 API route handlers** and **10 React
components**.

---

## Running locally

```bash
npm install
npm run dev          # dev server on http://localhost:3000
```

Environment (`.env.local`):

```
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REFRESH_TOKEN=
ZOHO_FROM_EMAIL=
ZOHO_FROM_NAME=       # optional
ADMIN_PASSWORD=       # optional; default admin is seeded on first boot
```

The SQLite database is created automatically at `data/ardent.db` on first run.

### Scripts

```bash
npm run build             # production build
npm run test:classifier   # email-classifier regression suite
npm run test:transcripts  # API smoke test against a running server
npm run seed:deal         # seed sample deal data for local testing
```

---

## Architecture notes

- **`app/page.tsx`** hosts both the deal dashboard and the multi-step wizard; the
  visible steps shift by deal mode.
- **`app/api/*`** are JSON route handlers; **`app/zoho/*`** are fetch endpoints that
  proxy the Zoho API (not pages).
- **`app/components/ModalOverlay.tsx`** renders every modal from a single
  discriminated-union `Modal` type.
- Uploaded documents are **never persisted server-side** — only their filenames are
  stored; the files live in client memory and are streamed to Zoho per send.

---

## Notes

This is a real internal product, so this repository is a portfolio snapshot: it
contains no credentials, customer data, or the live SQLite database (all gitignored).
It's shared to demonstrate architecture and code quality, not as a turnkey deployment.
