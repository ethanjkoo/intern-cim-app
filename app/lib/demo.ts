// Demo mode — a self-contained, credential-free version of the app for the public
// deployment. When DEMO_MODE is off, nothing in this file is reachable: the flag
// guards every call site, the seeder never runs, and the Zoho routes behave exactly
// as they always have.
//
// Two rules for anything added here:
//   1. Every name, company and email below is invented. No real client data.
//   2. Demo code never calls Zoho. The guards sit above getZohoAccessToken(), so a
//      demo deployment with no ZOHO_* variables cannot send mail even by accident.

import type { ZohoContact } from '../zoho/contacts/route';

export const DEMO_MODE = process.env.DEMO_MODE === '1';

// A fixed session token instead of a random one. The demo database lives in /tmp
// and dies with the serverless instance, so a randomly-generated session would log
// the visitor out on every cold start. Seeding this constant means a browser cookie
// still validates against a database that was rebuilt seconds ago.
//
// Publishing it here is safe: the matching sessions row is only ever inserted by
// seedDemoData(), which only runs when DEMO_MODE === '1'.
// Must satisfy the /^[0-9a-f]{64}$/ format check in middleware.ts — hex only.
export const DEMO_SESSION_TOKEN = 'd0d0cafe'.repeat(8);

export const DEMO_USERNAME = 'demo';
// Precomputed bcrypt hash of 'demo'. Hashing at cost 10 costs ~100ms, and in demo
// mode that would be paid on every serverless cold start for a credential nobody
// types — the visitor is auto-logged-in. Constant here, zero cost there.
export const DEMO_PASSWORD_HASH = '$2b$10$6b5UH5Z5zuzb2FmfFQyYgONDVLNileOl4..ERkmSw2nVxlMVbYRDa';
export const DEMO_FROM_EMAIL = 'deals@ardent-demo.example';
export const DEMO_FROM_NAME = 'Ardent Advisory Group (Demo)';
export const DEMO_CRM_USER = 'Demo Advisor';

// Marker on the showpiece deal. seedDemoData() checks for it to stay idempotent.
export const DEMO_DEAL_MARKER = 'Project Harbor';

const FIRST_NAMES = [
  'Alice', 'Marcus', 'Priya', 'Devon', 'Lena', 'Tomas', 'Ingrid', 'Rafael', 'Noor', 'Callum',
  'Yuki', 'Beatrice', 'Omar', 'Sylvie', 'Grant', 'Anika', 'Pierre', 'Rosa', 'Dimitri', 'Maeve',
];

const LAST_NAMES = [
  'Whitfield', 'Okonkwo', 'Ramaswamy', 'Bellweather', 'Castellanos', 'Lindqvist', 'Aberdeen',
  'Moreau', 'Tanaka', 'Fairbanks', 'Delacroix', 'Sørensen', 'Vandermeer', 'Ashcroft', 'Petrov',
];

const FIRMS: { name: string; industry: string }[] = [
  { name: 'Blue Meridian Capital', industry: 'Private Equity' },
  { name: 'Kestrel Holdings', industry: 'Private Equity' },
  { name: 'Northgate Partners', industry: 'Private Equity' },
  { name: 'Silverpine Equity', industry: 'Private Equity' },
  { name: 'Harborstone Group', industry: 'Family Office' },
  { name: 'Thornwood Family Office', industry: 'Family Office' },
  { name: 'Ironvale Industries', industry: 'Strategic' },
  { name: 'Cobalt Manufacturing', industry: 'Strategic' },
  { name: 'Vantage Logistics', industry: 'Strategic' },
  { name: 'Redwood Growth', industry: 'Growth Equity' },
  { name: 'Alder & Finch', industry: 'Growth Equity' },
  { name: 'Summit Crest Capital', industry: 'Private Equity' },
  { name: 'Lockhart Ventures', industry: 'Venture Capital' },
  { name: 'Bramble Bay Partners', industry: 'Private Equity' },
  { name: 'Quarry Lane Capital', industry: 'Private Equity' },
];

const TITLES = [
  'Managing Director', 'Principal', 'Vice President', 'Partner', 'Head of Origination',
  'Director of M&A', 'Associate', 'Head of Corporate Development',
];

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const CONTACT_COUNT = 120;

const CONTACTS_BY_CONSTRUCTION: ZohoContact[] = Array.from({ length: CONTACT_COUNT }, (_, i) => {
  // Mixed radix on (last, first): the pair is (i % 15, floor(i / 15)), a bijection
  // for i < 15 * 20, so all 120 names — and therefore all 120 emails — are
  // distinct, which the unique index on buyers(deal_id, email) requires.
  const last = LAST_NAMES[i % LAST_NAMES.length];
  const first = FIRST_NAMES[Math.floor(i / LAST_NAMES.length) % FIRST_NAMES.length];
  // 7 is coprime with 15, so this reaches every firm. A multiplier sharing a factor
  // with the length (3, say) would only ever reach a third of them.
  const firm = FIRMS[(i * 7) % FIRMS.length];
  return {
    id: `demo-contact-${i + 1}`,
    name: `${first} ${last}`,
    email: `${slug(first)}.${slug(last)}@${slug(firm.name)}.example`,
    company: firm.name,
    title: TITLES[(i * 5) % TITLES.length],
    module: 'Contacts',
  };
});

/**
 * A deterministic directory of fictional CRM contacts, standing in for the Zoho
 * Contacts module. Deterministic matters: the database is rebuilt on every cold
 * start, and buyers are seeded by position in this list.
 *
 * Reordered by a stride of 7 (coprime with 120, so it is a permutation and the set
 * is untouched) purely for looks — the construction above holds the first name
 * fixed across each run of 15, which reads as obviously generated.
 */
export const DEMO_CONTACTS: ZohoContact[] = Array.from(
  { length: CONTACT_COUNT },
  (_, i) => CONTACTS_BY_CONSTRUCTION[(i * 7) % CONTACT_COUNT]
);

export const DEMO_INDUSTRIES = Array.from(new Set(FIRMS.map(f => f.industry)));

/** Industry lookup by company name, for the contacts route's industry filter. */
export function demoIndustryOf(company: string): string {
  return FIRMS.find(f => f.name === company)?.industry ?? '';
}

/**
 * Filter/paginate the fixture directory the same way the Zoho route does, so the
 * CRM picker and /contacts page behave identically against fake data.
 */
export function demoContactPage(opts: {
  search?: string;
  industry?: string;
  page: number;
  perPage: number;
}): { contacts: ZohoContact[]; hasMore: boolean } {
  const { search = '', industry = '', page, perPage } = opts;

  let pool = DEMO_CONTACTS;
  if (industry) pool = pool.filter(c => demoIndustryOf(c.company) === industry);
  if (search) {
    const q = search.toLowerCase();
    pool = pool.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q)
    );
  }

  const start = (page - 1) * perPage;
  return {
    contacts: pool.slice(start, start + perPage),
    hasMore: start + perPage < pool.length,
  };
}

/**
 * A small delay on simulated sends. Without it the per-buyer send loop finishes
 * instantly and the progress UI flashes past, which reads as "nothing happened".
 */
export function demoLatency(ms = 280): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
