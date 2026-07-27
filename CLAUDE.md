@AGENTS.md

## Claude Code working rules

- **Never commit or push without being explicitly asked** — the user reviews diffs
  first and keeps work uncommitted on purpose. Read-only git commands are always fine.
- Verify before claiming done: `npx tsc --noEmit`, `npx eslint .`, and
  `npm run test:classifier` (baseline 59/61 — the 2 Mixed Signals failures are known).
  If a change touches runtime behavior, exercise it against a real server on a spare
  port (`npx next start -p 3111`) rather than assuming; the user's dev server owns :3000.
- Don't trust field names from memory — buyer state is multi-axis (`teaser_status`,
  `nda_status`, `reply_type`, `cim_status`, `pinned`, `has_new_reply`; see AGENTS.md).
  The valid value sets live in `app/lib/buyerStatus.ts` — the client `Buyer` type
  and the API validation both derive from it; never re-declare status literals
  elsewhere. Note `nda_status` uses `nda_signed` while `reply_type` uses `signed`.
- `app/zoho/*` paths are fetch endpoints, not pages; the UI lives in `app/page.tsx`
  (dashboard + wizard in one file) and `app/components/`.
- Match the existing style: inline style objects with `COLORS`, no Tailwind utility
  classes, `withAuth`-wrapped route handlers, try/catch-ALTER migrations in db.ts.
- Seeded/mock data is fine to create for testing but clean it up (deals named
  `[SEED]`/`MOCK Sync Test`, or the `CLEANUP=1` script variants).
