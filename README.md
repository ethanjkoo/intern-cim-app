# Ardent CIM App

An internal deal-pipeline tool for a mergers & acquisitions advisory firm. It tracks
the process of marketing a company for sale: building a list of prospective buyers,
sending them documents at the right stage, and tracking each buyer's progress on a
kanban board where incoming email replies are classified automatically.

## Try it

### → [intern-cim-app.vercel.app](https://intern-cim-app.vercel.app)

That is the real app, deployed and running. No sign-up, no credentials, nothing to
install — the link drops you straight into a pre-populated workspace with five deals and
sixty buyers already in flight. Open a deal, send a teaser, hit "Sync Replies", and watch
the classifier move buyer cards across the board.

It runs in **demo mode**: every feature works, but the Zoho CRM integration is simulated,
so no email ever leaves the app and all the names and companies are invented. The
[Demo mode](#demo-mode) section below spells out exactly what is real and what is faked.

To run the same thing on your own machine instead:

```bash
npm install && npm run demo     # http://localhost:3000, seeded and logged in
```

## The problem

When an M&A advisor sells a company, they market it confidentially to a curated list
of potential buyers. Each buyer moves through a gated sequence:

1. **Teaser**: a short, anonymized summary of the company, sent to gauge interest.
2. **NDA**: the buyer must sign before seeing details. Buyers often reply with
   *redlines* (proposed edits) rather than a clean signature.
3. **CIM** (confidential information memorandum): the full company profile, sent
   only once the NDA is signed.

Advisors normally track this by hand across spreadsheets and email threads. This app
centralizes it: it sends the right document at each stage, pulls replies back in, and
reads each reply to decide whether the buyer signed, sent redlines, or declined,
moving them to the matching column on a tracking board.

The app supports three modes per deal: *automatic* (the app sends the emails),
*hybrid* (the user sends from their own inbox and the app only syncs replies), and
*manual* (a checkbox tracking table, no email integration).

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19 |
| Language | TypeScript 5, `strict: true` |
| Runtime | Node 20 (see `.nvmrc`) |
| Database | SQLite via better-sqlite3 12 (synchronous, WAL mode) |
| External API | Zoho CRM v8: OAuth refresh, send mail, contacts, file upload |
| Auth | Cookie sessions, bcryptjs password hashing |
| Spreadsheet import | SheetJS (`xlsx`) |
| Styling | Inline style objects from a shared palette, plus a global stylesheet |
| Tests | Custom `tsx` harnesses in `bin/` |

## Demo mode

This is what the [live demo](https://intern-cim-app.vercel.app) above is running, and
what `npm run demo` gives you locally.

The app normally needs a Zoho CRM account to do anything interesting. Demo mode removes
that requirement so the whole product can be run, or hosted, with nothing configured.

**What is real.** Everything except the CRM. The email classifier, the streaming sync
engine, the kanban bucket derivation, the multi-axis buyer state, cookie sessions, the
SQLite schema and every API route are the same code the real deployment runs. Clicking
"Sync Replies" runs the genuine classifier over canned replies and moves cards according
to what it decides.

**What is simulated.** Every call that would reach Zoho:

| Real app | Demo mode |
|---|---|
| CRM contact directory | 120 fictional contacts served through the same filter/paginate contract |
| Sending teaser/NDA/CIM | Recorded to the email ledger and the daily quota; nothing is transmitted |
| Inbound replies | Canned replies in `mock_inbound_emails`, read by the sync engine's existing test path |
| Redline accept/decline | Journalled and applied locally |

Sending a teaser also queues a reply for that buyer, so send → sync → watch the card move
works end to end.

**Guardrails.** The demo guards sit above `getZohoAccessToken()`, so no code path in demo
mode can reach Zoho, and the demo deployment has no `ZOHO_*` credentials to send with
even if one were missed. All seeded names, companies and emails are invented; there is
no client data in this repository.

**Hosting it.** A deployment is stateless by design: SQLite lives in `/tmp`, so each
serverless instance seeds its own copy on cold start and the demo repairs itself after
visitors click around. Two consequences worth knowing: concurrent visitors may land on
different instances and see slightly different state, and a "Reset demo data" control in
the sidebar rebuilds the dataset on demand. Sessions survive this because the seeder
inserts a fixed session token rather than a random one.

`vercel.json` pins the two variables a demo deployment needs (`DEMO_MODE=1` and
`DB_PATH=/tmp/ardent-demo.db`), so deploying this repo to Vercel needs no configuration.
Neither value is a secret. No `ZOHO_*` credentials are set, and demo mode never reaches
Zoho anyway. `ADMIN_PASSWORD` is not needed either: the demo seeder creates its own user,
so the default-credentials path never runs. See `.env.demo.example` for the same list.

## Running it locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Zoho credentials go in a `.env.local` file at the repo root:

```
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REFRESH_TOKEN=
ZOHO_FROM_EMAIL=
ZOHO_FROM_NAME=      # optional, display name on outbound mail
ADMIN_PASSWORD=      # optional; see below
```

The SQLite database is created at `data/ardent.db` on first run, along with an `admin`
user. That seeding happens only while the users table is empty. If `ADMIN_PASSWORD` is
unset, a hardcoded development password is used and printed to the server console on
that first boot; set `ADMIN_PASSWORD` for any non-local use.

Without Zoho credentials the app still runs (the dashboard, wizard, kanban board and
classifier all work), but sending mail and syncing replies will fail. Use `npm run demo`
above to get a fully working, fully seeded instance instead. For seeding an ordinary
development database, `npm run seed:deal` loads a sample deal and
`npx tsx bin/seed-mock-sync.ts` seeds a deal with canned inbound emails.

Other scripts:

```bash
npm run demo              # seeded, credential-free instance
npm run build             # production build
npm run lint              # eslint
npx tsc --noEmit          # typecheck
npm run test:classifier   # email-classifier regression suite
npm run test:transcripts  # API smoke test (requires a running dev server)
```

## Layout

```
app/
  page.tsx        deal dashboard + the multi-step deal wizard
  api/            18 JSON route handlers (deals, buyers, emails, auth, admin)
  zoho/           2 route handlers proxying the Zoho API (send mail, contacts)
  components/     10 React components, incl. the wizard steps and modal layer
  lib/            db schema, auth, Zoho client, email classifier, sync helpers
  lab/            interactive debugger for the classifier
bin/              test and seed harnesses (tsx, not application code)
```

Roughly 8,100 lines of TypeScript under `app/`.

## What's technically interesting

**Email classifier.** A dependency-free text classifier decides, from the raw body of
a reply, whether a buyer signed the NDA, sent redlines, or declined
(`app/lib/emailClassifier.ts`). It scores weighted regex rules per category against a
minimum-confidence threshold, and runs two passes: the fresh reply text first, then
the full quoted thread, which can only promote a result to `nda_signed`. Replies are
matched to a deal by requiring the deal name as whole words in the subject, which works
because the app never rewrites subject lines and relies on normal email threading.
`app/lab` is a UI for feeding it sample text and seeing which rules fired and at what
weight.

`npm run test:classifier` runs 61 regression cases. **59 pass.** The two failures are
known and unfixed: an email that is both signed and redlined should classify as
redlined, and currently doesn't.

**Streaming sync engine.** `app/api/emails/sync/route.ts` fetches new replies and
streams NDJSON progress events back to the browser as it works. It holds a per-deal
in-process lock so runs can't overlap, works within a 90-second wall-clock budget, and
uses a bounded worker pool so a slow third-party API can't hang the request. It is
idempotent: `email_events` is an append-only ledger keyed on the Zoho message ID, so
re-running a sync never double-counts.

**Buyer state is multi-axis.** A buyer isn't one status enum. `teaser_status`,
`nda_status`, `reply_type`, `cim_status`, `pinned` and `has_new_reply` are independent
fields, because a real buyer occupies several of those positions at once. `nda_status`
escalates monotonically through a rank table during sync, so a late-arriving stale
email can never walk a buyer backwards, and `pinned` marks a buyer the user placed by
hand; sync is required to leave those rows alone. The valid values live in one module
(`app/lib/buyerStatus.ts`) that both the client-side types and the server-side request
validation derive from. The kanban columns are derived from these fields at render time
rather than stored.

**Database.** SQLite with a synchronous driver in WAL mode. The schema is created on
boot and migrations are written as idempotent `ALTER TABLE` statements, so a new column
is additive and a fresh clone and an existing database converge on the same shape.

**Auth.** Cookie sessions with bcrypt-hashed passwords and 64-hex tokens on an 8-hour
absolute expiry. Middleware does a cheap format check on every request and returns JSON
401s for API routes and redirects for pages; the actual database validation happens in
the root layout.

## About this repository

This is a real internal tool, so what's published here is a snapshot of the source. It
contains no credentials, customer data, or database file; those are excluded from
version control, and the demo dataset is generated at runtime from invented fixtures in
`app/lib/demoSeed.ts`.

Running it against a live Zoho CRM needs the credentials described above. Running it as
a self-contained demo needs nothing: `npm run demo`, or deploy it with the variables in
`.env.demo.example`.
