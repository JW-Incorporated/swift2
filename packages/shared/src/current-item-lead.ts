// Lead (`summary`) measurement for news posts: the lead should state the news
// the headline carries. leadFlags is a pure function that reports where a lead
// looks like a teaser. It is measurement only (docs/decisions.md 2026-12-02):
// callers record the flags and never branch on them, so no flag can trigger a
// rewrite, a hold, a score change or a publish decision.

import { splitSentences } from './current-item-writing';

/** "For fans who...", "For Swifties keeping score...", "For anyone who...", "For Showgirl-era fans...". */
const FAN_ADDRESS_OPENER =
  /^For\s+(?:(?:the|all|any|every|longtime|those)\s+)?(?:[\p{L}'’-]+\s+)?(?:fans?|swifties|swiftie|anyone|everyone|those|collectors|listeners)\b/iu;

/** Gushing closers that tell the reader how to feel instead of adding news. */
const LEAD_GUSH_PATTERNS: readonly { phrase: string; re: RegExp }[] = [
  { phrase: 'too good to ignore', re: /\btoo good to (?:ignore|miss|pass up)\b/i },
  { phrase: 'half the fun', re: /\bhalf the fun\b/i },
  { phrase: 'worth a closer look', re: /\bworth a (?:closer |second |close )?look\b/i },
  { phrase: 'worth replaying', re: /\bworth (?:replaying|a rewatch|a scroll)\b/i },
  { phrase: 'worth knowing', re: /\bworth (?:knowing|clearing)\b/i },
];

/** Words that never make a headline's news on their own: stopwords, her name, and generic story nouns. */
const GENERIC = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'as', 'by', 'from',
  'is', 'are', 'was', 'be', 'her', 'his', 'she', 'he', 'they', 'it', 'its', 'this', 'that', 'who', 'us',
  'taylor', 'swift', 'swiftie', 'swifties', 'fan', 'fans', 'new', 'women', 'men', 'music', 'pop', 'country',
  'award', 'awards', 'gala', 'night', 'show', 'album', 'albums', 'song', 'songs', 'single', 'video',
  'chart', 'charts', 'week', 'weeks', 'year', 'years', 'record', 'records', 'top', 'no', 'official',
  'report', 'reports', 'reported', 'reportedly', 'says', 'said', 'per', 'according', 'time', 'big', 'live',
]);

const NUMBER_WORDS: Record<string, string> = {
  two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16',
  seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50',
  sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100',
  second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9',
  tenth: '10', eleventh: '11', twelfth: '12', thirteenth: '13', fourteenth: '14', fifteenth: '15',
  sixteenth: '16', seventeenth: '17', eighteenth: '18', nineteenth: '19', twentieth: '20',
  thirtieth: '30', fortieth: '40', fiftieth: '50', hundredth: '100',
};

/** Same place, different spelling: folded to one token before matching. */
const ALIASES: readonly [RegExp, string][] = [
  [/\bUnited Kingdom\b|\bBritain\b|\bU\.K\.?(?![\p{L}])|\bUK\b/gu, ' UK '],
  [/\bLos Angeles\b|\bL\.A\.?(?![\p{L}])|\bLA\b/gu, ' LosAngeles '],
  [/\bNew York City\b|\bNew York\b|\bNYC\b/gu, ' NewYork '],
  [/\bUnited States\b|\bAmerica\b|\bU\.S\.(?:A\.?)?(?![\p{L}])|\bUSA\b|\bUS\b/gu, ' USA '],
];

function canonicalTokens(text: string): string[] {
  return ALIASES.reduce((out, [re, to]) => out.replace(re, to), text)
    .replace(/[’‘]/g, "'")
    .split(/[\s/–—-]+/)
    .map((raw) => raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/'s$/i, '').replace(/[.']/g, ''))
    .filter(Boolean);
}

/** Number, or a non-generic word that is capitalized (or opens the headline). */
function anchorKey(token: string, index: number): string | undefined {
  if (/\d/.test(token)) return token.match(/\d+/)?.[0];
  const lower = token.toLowerCase();
  if (NUMBER_WORDS[lower]) return NUMBER_WORDS[lower];
  if (lower.length < 2 || GENERIC.has(lower)) return undefined;
  return index === 0 || /^\p{Lu}/u.test(token) ? lower : undefined;
}

function headlineAnchors(headline: string): Set<string> {
  const out = new Set<string>();
  for (const [index, token] of canonicalTokens(headline).entries()) {
    for (const digits of /\d/.test(token) ? token.match(/\d+/g) ?? [] : []) out.add(digits);
    const key = anchorKey(token, index);
    if (key) out.add(key);
  }
  return out;
}

/** True when the headline has anchors and the lead's first sentence names none of them. */
function firstSentenceWithholdsHeadline(headline: string, firstSentence: string): boolean {
  const anchors = headlineAnchors(headline);
  if (anchors.size === 0) return false;
  for (const token of canonicalTokens(firstSentence)) {
    const lower = token.toLowerCase();
    const digits = /\d/.test(token) ? token.match(/\d+/g) ?? [] : [];
    const candidates = [...digits, NUMBER_WORDS[lower], GENERIC.has(lower) ? undefined : lower];
    if (!GENERIC.has(lower) && lower.endsWith('s')) candidates.push(lower.slice(0, -1));
    if (!GENERIC.has(lower)) candidates.push(`${lower}s`);
    if (candidates.some((c) => c && anchors.has(c))) return false;
  }
  return true;
}

/** Flags for a lead that reads like a teaser; empty when none apply. Never used to decide anything. */
export function leadFlags(headline: string, lead: string): string[] {
  const sentences = splitSentences(lead);
  const flags: string[] = [];
  if (firstSentenceWithholdsHeadline(headline, sentences[0] ?? '')) flags.push('lead_withholds_headline_news');
  if (sentences.some((sentence) => FAN_ADDRESS_OPENER.test(sentence))) flags.push('lead_for_fans_who_opener');
  for (const { phrase, re } of LEAD_GUSH_PATTERNS) if (re.test(lead)) flags.push(`lead_gush:${phrase}`);
  if ((sentences[0] ?? '').trim().endsWith('?')) flags.push('lead_question_opener');
  return flags;
}
