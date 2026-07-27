# Ardent CIM App

A full-stack web application that runs the deal pipeline for a mergers &
acquisitions (M&A) advisory firm. It manages the entire process of marketing a
company for sale — building a list of prospective buyers, emailing them legal and
marketing documents, and tracking each buyer's progress on a live kanban board
where incoming email replies are **automatically classified** by a custom-built
text-scoring engine.

Built as a production internal tool for a working M&A advisory firm.

> **Built with:** Next.js 15 (App Router) · React 19 · TypeScript (strict) · SQLite · Zoho CRM API

---

## Background: the problem it solves

When an M&A advisor sells a company, they market it confidentially to a curated
list of potential buyers. Each buyer moves through a fixed, gated sequence:

1. **Teaser** — a short, anonymized summary of the company, sent to gauge interest.
2. **NDA** (non-disclosure agreement) — the buyer must sign before seeing details.
   Buyers often reply with *redlines* (proposed edits) instead of just signing.
3. **CIM** (confidential information memorandum) — the full company profile, sent
   only once the NDA is signed.

Advisors normally track all of this by hand across spreadsheets and email inboxes,
which is slow and error-prone. This app centralizes it: it sends the right document
at the right stage, and it reads each buyer's email reply to figure out whether they
**signed**, **sent redlines**, or **declined** — automatically moving them to the
correct column on a tracking board.

---

## Key features

- **Guided deal workflow** — a multi-step wizard walks the user through each deal:
  upload documents → add buyers → send the teaser → track replies → view a summary.
  It supports three modes: *automatic* (the app sends the emails), *hybrid* (the user
  sends emails from their own inbox and the app just tracks the replies), and *manual*
  (a simple checkbox tracking table).

- **CRM integration** — prospective buyers and their contact emails are pulled
  directly from Zoho CRM. Documents are uploaded to Zoho's file storage and sent
  through Zoho's email API, with a built-in daily send limit to avoid spam flags.

- **Automatic reply classification** — instead of relying on an external AI service,
  the app includes a hand-tuned classifier that scores the text of each email reply
  and sorts it into *signed / redlined / declined* categories. Replies are matched to
  the correct deal automatically using email subject threading.

- **Live tracking board** — a kanban board shows every buyer in their current pipeline
  stage in real time. Buyers can be manually moved, and those manual placements are
  always preserved when new email data syncs in.

---

## Technical highlights

The project demonstrates several pieces of non-trivial engineering:

**Custom email classifier** — A dependency-free text classifier decides, from the
raw body of an email, whether a buyer signed the NDA, replied with redlines, or
declined. It uses weighted pattern-matching rules with a confidence threshold and a
two-pass strategy (reading the fresh reply first, then the quoted thread). It's
backed by a 61-case automated regression test suite so changes to the rules can be
verified.

**Streaming sync engine** — The service that fetches new email replies streams live
progress back to the browser as it works. It runs with a strict time budget and
capped concurrency so a slow third-party API can never hang the app, uses a per-deal
lock to prevent overlapping runs, and is fully idempotent (safe to re-run, because
processed emails are de-duplicated by message ID).

**Carefully modeled domain** — A buyer's state is tracked across several independent
fields rather than one status value, because in reality a buyer can be at multiple
points at once (e.g., sent an NDA, replied with edits, and manually pinned by the
user). The valid values are defined in a single source of truth that both the
frontend types and the backend validation are derived from.

**Reliable local database** — Uses SQLite with a synchronous driver in
write-ahead-logging mode, an automatically-created schema, idempotent database
migrations, and an append-only ledger of every email event.

**Authentication** — Cookie-based sessions with hashed passwords, time-limited
tokens, and middleware that protects both API routes and pages.

Overall: roughly **8,000 lines of TypeScript** across **20 backend API routes** and
**10 React components**.

---

## Tech stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15.3 (App Router), React 19 |
| Language | TypeScript (strict mode) |
| Database | SQLite (better-sqlite3, WAL mode) |
| External API | Zoho CRM v8 — OAuth, email sending, contacts, file upload |
| Auth | Cookie sessions + bcrypt password hashing |
| Spreadsheet import | SheetJS (`xlsx`) |
| Testing | Custom Node/tsx test harnesses |

---

## Running it locally

```bash
npm install
npm run dev          # starts the app at http://localhost:3000
```

It expects Zoho API credentials in a `.env.local` file:

```
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REFRESH_TOKEN=
ZOHO_FROM_EMAIL=
ADMIN_PASSWORD=       # optional; a default admin is created on first launch
```

The SQLite database is created automatically on first run. Additional scripts:

```bash
npm run build             # production build
npm run test:classifier   # run the email-classifier test suite
npm run seed:deal         # load sample data for local testing
```

---

## About this repository

This is a real internal product, so the public repository is a portfolio snapshot.
It contains **no credentials, customer data, or live database** — those are excluded
from version control. It is shared to demonstrate the architecture and code quality,
not as a ready-to-deploy package.
