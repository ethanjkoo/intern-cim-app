export type EmailStatus = 'nda_signed' | 'redlined' | 'declined' | 'replied' | 'no_response';

// ---------------------------------------------------------------------------
// Scoring dictionaries
// Each entry is [pattern, weight]. Higher weight = stronger signal.
// To add a new keyword: append [/\bmy_keyword\b/i, weight] to the array.
// Use word boundaries (\b) to avoid partial matches (e.g. "passes" != "pass").
// ---------------------------------------------------------------------------

type ScoringRule = [RegExp, number];

// A category must reach this score to be returned — prevents single weak-signal
// words (e.g. bare "pass" = 3, bare "changes" = 2) from triggering a classification
// when they appear in innocent context such as "passing to legal" or "any changes?".
const MIN_SCORE = 5;

const NDA_SIGNED_RULES: ScoringRule[] = [
  // Strongest signals — unambiguous completion language
  [/\battached\s+is\s+the\s+(?:signed\s+)?nda\b/i, 10],
  [/\bnda\s+(?:is\s+)?attached\b/i, 10],
  [/\bfully\s+executed\b/i, 10],
  [/\bcountersigned\b/i, 9],
  [/\bexecuted\s+(?:copy|version|nda|NDA|agreement)\b/i, 9],

  // Strong signals
  [/\bsigned\s+(?:and\s+(?:returned|attached)|the\s+nda|nda|NDA|agreement|below|copy)\b/i, 8],
  [/\bplease\s+find\s+(?:the\s+)?(?:signed|executed|attached)\b/i, 7],
  [/\bwe\s+(?:have\s+)?signed\b/i, 7],
  [/\bsignature\s+(?:page|block|attached)\b/i, 6],

  // Moderate signals — could appear in other contexts
  [/\bexecuted\b/i, 4],
  [/\bsigned\b/i, 3],
  [/\bcompleted\b/i, 2],
  [/\benclosed\b/i, 2],
];

const REDLINED_RULES: ScoringRule[] = [
  // Strongest signals — explicit redlining terminology
  [/\bredlines?\b/i, 10],
  [/\bredline?\b/i, 15],
  [/\bred[\s-]?lines?\b/i, 10],
  [/\btracked?\s+changes?\b/i, 9],
  [/\bstrike[\s-]?(?:through|out)s?\b/i, 9],
  [/\bour\s+(?:comments|edits|revisions|markup|changes)\b/i, 8],
  [/\bmark[\s-]?up[s]?\b/i, 8],
  [/\bblack[\s-]?line[s]?\b/i, 8],

  // Strong signals
  [/\bplease\s+(?:find|see)\s+(?:our\s+)?(?:comments|edits|revisions|changes)\b/i, 7],
  [/\bwe\s+(?:have\s+)?(?:made|provided|attached|sent)\s+(?:some\s+)?(?:comments|edits|revisions|changes)\b/i, 7],
  [/\bproposed?\s+(?:changes?|modifications?|revisions?|edits?)\b/i, 7],
  [/\bredraft\b/i, 7],
  [/\ba\s+few\s+(?:comments|edits|changes|revisions)\b/i, 6],

  // Moderate signals
  [/\binsertions?\b/i, 5],
  [/\bdeletions?\b/i, 5],
  [/\brevisions?\b/i, 4],
  [/\bcomments?\b/i, 3],
  [/\bedits?\b/i, 3],
  [/\bchanges?\b/i, 2],
  [/\bmodifications?\b/i, 2],
];

const DECLINED_RULES: ScoringRule[] = [
  // Strongest signals — explicit pass language
  [/\bhard\s+pass\b/i, 10],
  [/\bwe\s+(?:will\s+)?pass\b/i, 10],
  [/\bwe'?ll\s+(?:have\s+to\s+)?pass\b/i, 10],
  [/\bpassing\s+on\s+this\b/i, 10],
  [/\bnot\s+a\s+fit\b/i, 10],
  [/\boutside\s+(?:of\s+)?our\s+(?:mandate|focus|strategy|criteria|sweet\s+spot)\b/i, 10],
  [/\bconflict\s+of\s+interest\b/i, 9],
  [/\bwe\s+(?:are\s+)?declining\b/i, 9],
  [/\bdecline\s+(?:to|this)\b/i, 9],
  [/\bnot\s+(?:moving\s+forward|proceeding|pursuing)\b/i, 9],
  [/\bnot\s+to\s+(?:move\s+forward|proceed|pursue)\b/i, 9],
  [/\bwon'?t\s+be\s+(?:moving|proceeding|participating)\b/i, 9],
  [/\btake\s+a\s+pass\b/i, 9],

  // Strong signals
  [/\bno\s+(?:longer\s+)?interest(?:ed)?\b/i, 8],
  [/\bnot\s+interested\b/i, 8],
  [/\bpass\s+(?:on\s+this|for\s+us)\b/i, 8],
  [/\bgoing\s+to\s+(?:have\s+to\s+)?pass\b/i, 8],
  [/\bsit\s+this\s+one\s+out\b/i, 8],
  [/\bdoesn'?t\s+(?:fit|meet|align)/i, 7],
  [/\bdoes\s+not\s+(?:fit|meet|align)/i, 7],
  [/\bnot\s+(?:the\s+)?right\s+(?:fit|opportunity|deal)\b/i, 7],
  [/\bthank\s+you[,\s]+but\b/i, 6],
  [/\bno\s+thank\s+you\b/i, 6],
  [/\brespectfully\s+decline\b/i, 6],

  // Moderate signals — weaker standalone, but add weight with others
  [/\bdeclined?\b/i, 4],
  [/\bnot\s+for\s+us\b/i, 5],
  [/\bpass(?:ing)?\b/i, 3],
];

// ---------------------------------------------------------------------------
// Input cleaning
// ---------------------------------------------------------------------------

// Strips quoted reply chains: lines beginning with "> " or blocks starting with
// "On <date>... wrote:" (Gmail) or "-----Original Message-----" (Outlook).
function stripQuotedReplies(text: string): string {
  // Gmail / Apple Mail: "On Mon, Jan 1 ... wrote:" and everything after
  const gmailIdx = text.search(/\bOn\s+.{5,80}\bwrote:\s*$/im);
  if (gmailIdx !== -1) text = text.slice(0, gmailIdx);

  // Outlook: separator line of 5+ dashes or underscores (with optional label)
  const outlookIdx = text.search(/^[-_]{5,}(?:\s*(?:original|forwarded)\s+message\s*)?[-_]*\s*$/im);
  if (outlookIdx !== -1) text = text.slice(0, outlookIdx);

  // Remove lines that are purely quoted ("> text" style)
  text = text
    .split('\n')
    .filter(line => !/^\s*>/.test(line))
    .join('\n');

  // Remove email signature separators ("-- " on its own line and below)
  const sigIdx = text.search(/^--\s*$/m);
  if (sigIdx !== -1) text = text.slice(0, sigIdx);

  return text;
}

function stripHtml(text: string): string {
  // Replace tags with a space so adjacent words don't merge ("bold>executed" → "bold executed")
  return text.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
}

function cleanInput(subject: string, body: string): string {
  // stripQuotedReplies must run before stripHtml — stripHtml collapses newlines,
  // which destroys the line structure needed to detect "On … wrote:" headers.
  const stripped = stripQuotedReplies(`${subject}\n${body}`);
  return stripHtml(stripped).toLowerCase().trim();
}

// ---------------------------------------------------------------------------
// Scoring engine
// ---------------------------------------------------------------------------

function score(text: string, rules: ScoringRule[]): number {
  return rules.reduce((total, [pattern, weight]) => {
    return total + (pattern.test(text) ? weight : 0);
  }, 0);
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export function classifyEmail(subject: string, body: string): EmailStatus {
  const combined = (subject + body).trim();
  if (!combined) return 'no_response';

  const text = cleanInput(subject, body);

  const scores: Record<Exclude<EmailStatus, 'replied' | 'no_response'>, number> = {
    nda_signed: score(text, NDA_SIGNED_RULES),
    redlined:   score(text, REDLINED_RULES),
    declined:   score(text, DECLINED_RULES),
  };

  const best = (Object.entries(scores) as [keyof typeof scores, number][])
    .reduce((a, b) => (b[1] > a[1] ? b : a));

  // Score below minimum threshold — single weak-signal words don't classify alone.
  if (best[1] < MIN_SCORE) return 'replied';

  // Redlined overrides nda_signed when both clear the threshold — an NDA with
  // redlines is still in negotiation regardless of "executed/signed" language.
  if (scores.redlined >= MIN_SCORE && scores.nda_signed >= MIN_SCORE) return 'redlined';

  return best[0];
}

// ---------------------------------------------------------------------------
// Deal name matching helper (retained from previous version)
// ---------------------------------------------------------------------------

export function subjectMatchesDeal(subject: string, dealName: string): boolean {
  return subject.toLowerCase().includes(dealName.toLowerCase());
}

export type { ScoringRule };
