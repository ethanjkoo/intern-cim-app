export type EmailStatus = 'nda_signed' | 'redlined' | 'declined' | 'replied' | 'no_response' | 'safebox';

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
// Exported so debug tooling (Lab page, debug route) reports the real threshold.
export const MIN_SCORE = 5;

const NDA_SIGNED_RULES: ScoringRule[] = [
  // Strongest signals — unambiguous completion language
  [/\battached\s+is\s+the\s+(?:signed\s+)?nda\b/i, 10],
  [/\bnda\s+(?:is\s+)?attached\b/i, 10],
  [/\bfully\s+executed\b/i, 10],
  [/\bcountersigned\b/i, 9],
  [/\bexecuted\s+(?:copy|version|nda|NDA|agreement)\b/i, 9],

  // Strong signals
  [/\bsigned\s+(?:and\s+(?:returned|attached)|the\s+nda|nda|NDA|agreement|below|copy)\b/i, 8],
  [/\bplease\s+find\s+(?:the\s+)?(?:signed|executed)\b/i, 7],
  [/\bwe\s+(?:have\s+)?signed\b/i, 7],
  [/\bsignature\s+(?:page|block|attached)\b/i, 6],

  // Moderate signals — could appear in other contexts
  [/\bexecuted\b/i, 4],
  [/(?<!not\s+|haven'?t\s+)signed\b/i, 3],
  [/\bcompleted\b/i, 2],
  [/\benclosed\b/i, 2],
];

const REDLINED_RULES: ScoringRule[] = [
  // Strongest signals — explicit redlining terminology
  // One combined pattern covers all inflected forms — avoids triple-counting.
  [/\bred[\s-]?line(?:s|d|ing)?\b/i, 12],
  // Submission phrases: "attached redlines", "here are the redlines", "returning our redlines", etc.
  // These unambiguously indicate the sender is returning a marked-up document, not signing it.
  [/\b(?:attached|here\s+(?:is|are)(?:\s+the)?|returning|sending)\s+(?:the\s+|our\s+)?redlines?\b/i, 10],
  [/\btracked?\s+changes?\b/i, 9],
  [/\bstrike[\s-]?(?:through|out)s?\b/i, 9],
  [/\bour\s+(?:comments|edits|revisions|markup|changes)\b/i, 8],
  [/\bmark[\s-]?up[s]?\b/i, 12],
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
  [/\bpass(?:ing)?(?!\s+(?:along|to|it\s+on|through))\b/i, 3],
];

// ---------------------------------------------------------------------------
// Input cleaning
// ---------------------------------------------------------------------------

// Strips quoted reply chains: lines beginning with "> " or blocks starting with
// "On <date>... wrote:" (Gmail) or "-----Original Message-----" (Outlook).
function stripQuotedReplies(text: string): string {
  // Gmail / Apple Mail: "On Mon, Jan 1 ... wrote:" and everything after
  const gmailIdx = text.search(/\bOn\s+.{5,150}\bwrote:\s*$/im);
  if (gmailIdx !== -1) text = text.slice(0, gmailIdx);

  // Outlook: separator line of 5+ dashes or underscores (with optional label)
  const outlookIdx = text.search(/^[-_]{5,}(?:\s*(?:original|forwarded)\s+message\s*)?[-_]*\s*$/im);
  if (outlookIdx !== -1) text = text.slice(0, outlookIdx);

  // Modern Outlook: "From: Name <email>" reply header without a separator line
  const fallbackOutlookIdx = text.search(/^\s*from:\s+/im);
  if (fallbackOutlookIdx !== -1) text = text.slice(0, fallbackOutlookIdx);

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

// Removes HTML tags while preserving line structure so stripQuotedReplies can
// still detect "On … wrote:" headers. Gmail wraps email addresses in <a> tags
// inside those headers, which would make the line too long for the regex if we
// left the tags in place. Block-level closing tags become newlines; all other
// tags are removed. Common HTML entities are decoded before tag removal so
// &lt; / &gt; don't bloat the "On … wrote:" line length.
function stripTags(text: string, stripBlockquotes: boolean): string {
  let t = text;
  if (stripBlockquotes) {
    // Remove blockquote content (nested-safe) — HTML email clients wrap the
    // quoted original message in <blockquote> tags.
    let prev: string;
    do {
      prev = t;
      t = t.replace(/<blockquote[^>]*>[\s\S]*?<\/blockquote>/gi, '');
    } while (t !== prev);
  }
  return t
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|li|blockquote|tr|td|th|h[1-6]|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ');
}

// stripBlockquotes=true  → fresh reply text only (default)
// stripBlockquotes=false → full thread including quoted original email
function cleanInput(subject: string, body: string, stripBlockquotes = true): string {
  const detagged = stripTags(`${subject}\n${body}`, stripBlockquotes);
  const stripped = stripQuotedReplies(detagged);
  return stripped.replace(/\s+/g, ' ').toLowerCase().trim();
}

// ---------------------------------------------------------------------------
// Core classifier — returns full debug details; public exports are thin wrappers
// ---------------------------------------------------------------------------

export interface ClassifyDebugResult {
  cleanedText: string;
  scores: { nda_signed: number; redlined: number; declined: number };
  result: EmailStatus;
  firingRules: {
    nda_signed: Array<{ pattern: string; weight: number }>;
    redlined:   Array<{ pattern: string; weight: number }>;
    declined:   Array<{ pattern: string; weight: number }>;
  };
}

const RULE_SETS = {
  nda_signed: NDA_SIGNED_RULES,
  redlined:   REDLINED_RULES,
  declined:   DECLINED_RULES,
} as const;

const EMPTY_RESULT: ClassifyDebugResult = {
  cleanedText: '',
  scores: { nda_signed: 0, redlined: 0, declined: 0 },
  result: 'no_response',
  firingRules: { nda_signed: [], redlined: [], declined: [] },
};

function classifyCore(subject: string, body: string): ClassifyDebugResult | null {
  if (!(subject + body).trim()) return null;

  const cleanedText = cleanInput(subject, body);
  const scores   = { nda_signed: 0, redlined: 0, declined: 0 };
  const firingRules = {
    nda_signed: [] as Array<{ pattern: string; weight: number }>,
    redlined:   [] as Array<{ pattern: string; weight: number }>,
    declined:   [] as Array<{ pattern: string; weight: number }>,
  };

  for (const [cat, rules] of Object.entries(RULE_SETS) as [keyof typeof RULE_SETS, ScoringRule[]][]) {
    for (const [pattern, weight] of rules) {
      if (pattern.test(cleanedText)) {
        scores[cat] += weight;
        firingRules[cat].push({ pattern: pattern.toString(), weight });
      }
    }
  }

  const ranked = (Object.entries(scores) as [keyof typeof scores, number][])
    .sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;

  let result: EmailStatus;
  if (first[1] < MIN_SCORE) {
    result = 'replied';
  } else if (second[1] >= MIN_SCORE && first[1] - second[1] <= 2) {
    // Top two categories both clear the threshold and are too close to call — route to manual review.
    result = 'safebox';
  } else {
    result = first[0];
  }

  return { cleanedText, scores, result, firingRules };
}

export function classifyEmail(subject: string, body: string): EmailStatus {
  // Pass 1: fresh reply text only (blockquotes stripped).
  // A clear declined/redlined/safebox result here means the buyer's own words
  // gave a strong signal — trust it and stop. This prevents NDA language in
  // our quoted outbound email from overriding an explicit "we're passing" reply.
  const fresh = classifyCore(subject, body);
  if (fresh && fresh.result !== 'replied') return fresh.result;

  // Pass 2: no fresh signal — scan the full thread (including quoted original
  // email) but only promote to nda_signed. Buyers returning a signed NDA often
  // write minimal text ("please find attached") and rely on our NDA language
  // from the original email being present in the thread.
  const fullText = cleanInput(subject, body, false);
  const ndaScore = NDA_SIGNED_RULES.reduce((s, [p, w]) => p.test(fullText) ? s + w : s, 0);
  const redlinedScore = REDLINED_RULES.reduce((s, [p, w]) => p.test(fullText) ? s + w : s, 0);
  const declinedScore = DECLINED_RULES.reduce((s, [p, w]) => p.test(fullText) ? s + w : s, 0);
  if (ndaScore >= MIN_SCORE && ndaScore > redlinedScore && ndaScore > declinedScore) return 'nda_signed';

  return fresh?.result ?? 'no_response';
}

export function classifyEmailDebug(subject: string, body: string): ClassifyDebugResult {
  return classifyCore(subject, body) ?? EMPTY_RESULT;
}

// ---------------------------------------------------------------------------
// Auto-reply / out-of-office detection
// ---------------------------------------------------------------------------

// Subject-line patterns are the most reliable signal — OOO senders always
// modify the subject. Body patterns catch after-hours responders that use
// a generic subject like "Re: Project Name".
const AUTO_REPLY_SUBJECT_PATTERNS: RegExp[] = [
  /\bout\s+of\s+(?:the\s+)?office\b/i,
  /\bOOO\b/,
  /^auto(?:matic)?\s*(?:reply|response)?:/i,
  /^autoreply:/i,
  /\bauto-reply\b/i,
  /\bauto\s+reply\b/i,
  /\b(?:on\s+)?(?:vacation|holiday|leave|sabbatical)\b/i,
  /\baway\s+(?:from\s+(?:the\s+)?office|message)\b/i,
  /^\[?away\]?:/i,
  /\babsence\s+notice\b/i,
];

const AUTO_REPLY_BODY_PATTERNS: RegExp[] = [
  /\bthis\s+is\s+an?\s+auto(?:matic(?:ally\s+generated)?|mated)?\s+(?:reply|response|message|notification)\b/i,
  /\bauto(?:matic(?:ally\s+generated)?|mated)\s+(?:reply|response|message|notification)\b/i,
  /\bdo\s+not\s+reply\s+to\s+this\s+(?:email|message)\b/i,
  /\bplease\s+do\s+not\s+reply\b/i,
  /\bi\s+(?:am|will\s+be)\s+out\s+of\s+(?:the\s+)?office\b/i,
  /\bi'?m\s+(?:currently\s+)?out\s+of\s+(?:the\s+)?office\b/i,
  /\boutside\s+(?:of\s+)?(?:(?:normal|regular|standard|business|office|working|work)\s+)?hours\b/i,
  /\bnot\s+(?:in\s+the\s+)?(?:office|available)\s+(?:right\s+now|at\s+this\s+time|currently)\b/i,
  /\bwill\s+(?:return|be\s+back)\s+(?:on|to\s+the\s+office)\b/i,
  /\bon\s+(?:vacation|holiday|leave|sabbatical)\s+(?:until|from)\b/i,
  /\b(?:currently\s+)?(?:unavailable|away)\s+(?:from|until|and\s+will)\b/i,
  /\bif\s+(?:this\s+is\s+)?urgent[,.]?\s+please\s+contact\b/i,
];

export function isAutoReply(subject: string, body: string): boolean {
  if (AUTO_REPLY_SUBJECT_PATTERNS.some(p => p.test(subject))) return true;
  const cleanBody = stripTags(body, false);
  return AUTO_REPLY_BODY_PATTERNS.some(p => p.test(cleanBody));
}

// ---------------------------------------------------------------------------
// Deal name matching helper
// ---------------------------------------------------------------------------

export function subjectMatchesDeal(subject: string, dealName: string): boolean {
  // True when the subject contains the deal name as whole words — bounded by
  // non-word characters or string edges, so "More Testing" doesn't match inside
  // "SomeMore Testing" but does match "More Testing — NDA". Lookarounds instead
  // of \b: \b is anchored to word characters, so a deal name that starts or
  // ends with punctuation (e.g. "Project X!" or "ACME (2026)") would never
  // match any subject and sync would silently find zero replies.
  const escaped = dealName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?<!\\w)' + escaped + '(?!\\w)', 'i').test(subject);
}

export type { ScoringRule };
