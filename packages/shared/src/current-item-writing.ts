// Writing-quality checks for current-item copy (docs/decisions.md 2026-11-03
// "News post quality engine"). Portable, zero I/O, pure predicates over the
// three prose fields. NOT yet called from `evaluateCurrentItemQuality` or the
// worker: enforcement is wired later, only for rows written by the new
// two-pass engine, so the existing live rows are not hidden.
//
// Every tunable number lives in `WRITING_THRESHOLDS`. The AI-tell list
// lives in voice/rules.json, shared with scripts/content-engine/checkers/voice.mjs
// and the "Cut on sight" list in docs/content-ops/editorial-voice-and-pipeline.md.

import { allowedOutlets, unknownAttributions } from './current-item-attribution.ts';
import { findDraftPhrases, findSaidToHedges, type DraftCheckHit } from './current-item-draft-checks.ts';
import { findUnsupportedOscarNomination } from './current-item-oscar-status.ts';
import { voiceCitationReasons } from './current-item-voice.ts';
import rules from './voice/rules.json' with { type: 'json' };

export type { DraftCheckHit };
export { isAdvisoryDraftReason } from './current-item-draft-checks.ts';

export const WRITING_THRESHOLDS = rules.thresholds.writing;

export interface WritingSource {
  name?: string;
  outletName?: string;
  url?: string;
}

export interface WritingInput {
  headline: string;
  lead: string;
  body: string;
  sources: readonly WritingSource[];
  /** Body sentence indexes (0-based) that cite a fact or context item. */
  citations?: readonly number[];
  bodySentenceCount?: number;
  /** One ref list per body sentence, in order, from the writer's structured output; takes precedence over `citations`. */
  sentenceRefs?: readonly (readonly string[])[];
  /** Outlet names the item's facts are attributed to; an attribution to any other outlet is invented. */
  factAttributions?: readonly string[];
  /** The item's fact claims; an outlet or byline they name is grounded. */
  factClaims?: readonly string[];
}

export interface WritingOptions {
  /** Skip the citation checks (eval harness, backfill comparison of legacy rows). */
  legacy?: boolean;
  /** Fresh writer draft only: also run the stock-closer, process-text, said-to hedge and Oscar-nomination checks. Never set on stored rows. */
  draft?: boolean;
}

export type WritingResult = { ok: true } | { ok: false; reasons: string[]; draftHits?: DraftCheckHit[] };

const HEDGE_WORDS = /\b(?:reportedly|according to|allegedly|sources say|it is said|rumou?red)\b/gi;
const HEDGE_PER = /\b[Pp]er [A-Z]\w+/g;

/** voice.mjs `AI_TELLS` plus the doc's "exclamation-stacked hype", both from voice/rules.json. */
export const AI_TELL_PATTERNS: readonly { phrase: string; re: RegExp }[] = [
  ...rules.aiTells.core,
  ...rules.aiTells.newsExtra,
].map(({ phrase, pattern, flags }) => ({ phrase, re: new RegExp(pattern, flags) }));

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'that',
  'this', 'their', 'her', 'his', 'she', 'he', 'they', 'is', 'are', 'was', 'were', 'be', 'by',
  'as', 'from', 'it', 'its', 'has', 'have', 'had', 'up', 'out', 'about', 'who', 'which',
]);

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const DATE_RE = new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2}\\b|\\b(?:19|20)\\d{2}\\b`);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const ABBREVIATIONS = new Set([
  'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Sept', 'Oct', 'Nov', 'Dec',
  'Mr', 'Mrs', 'Ms', 'Dr', 'St', 'No', 'vs', 'U.S', 'U.K', 'Jr', 'Sr', 'Inc',
  'p.m', 'a.m', 'e.g', 'i.e', 'vol',
]);

/** "E! News", "OK! Magazine", "Jeopardy! Masters": a capitalised name with its own mark, then the noun that completes it. */
const MARKED_NAME = /(?<![\p{L}\p{N}'’])(?:[A-Z]{1,4}|[A-Z]\p{Ll}+)[!?](?=\s+(?:News|Magazine|Weekly|Online|Tonight|TV|Radio|Network|Entertainment|Sports|Finance|Masters)\b)/gu;
const SENTENCE_BREAK = /([.!?])(["'”’)\]]?)\s+(?=["'“‘([]?[A-Z0-9])/g;

/**
 * The one canonical sentence splitter for current-item copy. Body citation
 * indexes (`WritingInput.citations`, `bodySentenceCount`) are defined by this
 * function: sentence i is `splitSentences(body)[i]`. The writer and every
 * checker must use it so they always agree.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  const inName = new Set([...text.matchAll(MARKED_NAME)].map((name) => name.index + name[0].length - 1));
  for (const match of text.matchAll(SENTENCE_BREAK)) {
    if (inName.has(match.index)) continue;
    if (match[1] === '.') {
      const token = /(?:^|[\s(])([A-Za-z]+(?:\.[A-Za-z]+)*)$/.exec(text.slice(0, match.index))?.[1];
      if (token && ABBREVIATIONS.has(token)) continue;
    }
    out.push(text.slice(start, match.index + match[1]!.length + match[2]!.length));
    start = match.index + match[0].length;
  }
  out.push(text.slice(start));
  return out.map((sentence) => sentence.trim()).filter(Boolean);
}

export function shingles(text: string, size: number = WRITING_THRESHOLDS.shingleSize): Set<string> {
  const tokens = words(text);
  const out = new Set<string>();
  for (let i = 0; i + size <= tokens.length; i++) out.add(tokens.slice(i, i + size).join(' '));
  return out;
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let shared = 0;
  for (const item of a) if (b.has(item)) shared++;
  return shared / (a.size + b.size - shared);
}

/** Share of a's shingles that also occur in b. Jaccard is diluted when the lead is far shorter than the body, so the lead/body check uses this. */
export function containment(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0) return 0;
  let shared = 0;
  for (const item of a) if (b.has(item)) shared++;
  return shared / a.size;
}

export function countHedges(text: string): number {
  return (text.match(HEDGE_WORDS) ?? []).length + (text.match(HEDGE_PER) ?? []).length;
}

export function headlineLeadOverlap(headline: string, lead: string): number {
  const tokens = words(headline).filter((token) => !STOPWORDS.has(token));
  if (tokens.length < WRITING_THRESHOLDS.headlineMinContentTokens) return 0;
  const first = new Set(words(splitSentences(lead)[0] ?? ''));
  return tokens.filter((token) => first.has(token)).length / tokens.length;
}

export function hasBodySelfRepeat(body: string): boolean {
  const sets = splitSentences(body)
    .filter((sentence) => words(sentence).length >= WRITING_THRESHOLDS.minSentenceWordsForRepeat)
    .map((sentence) => shingles(sentence));
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      if (jaccard(sets[i]!, sets[j]!) >= WRITING_THRESHOLDS.bodySelfRepeatMax) return true;
    }
  }
  return false;
}

const EXCLAMATION_PHRASE = 'exclamation-stacked hype';

/** Exclamation marks in a sentence, not counting the ones that belong to a name such as "E! News". */
function exclamations(sentence: string): number {
  const inNames = (sentence.match(MARKED_NAME) ?? []).filter((name) => name.endsWith('!')).length;
  return (sentence.match(/!/g) ?? []).length - inNames;
}

export function findAiTells(text: string): string[] {
  const found = AI_TELL_PATTERNS.filter(({ re }) => re.test(text)).map(({ phrase }) => phrase);
  if (
    !found.includes(EXCLAMATION_PHRASE)
    && splitSentences(text).some((sentence) => exclamations(sentence) >= 2)
  ) {
    found.push(EXCLAMATION_PHRASE);
  }
  return found;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Per outlet, how many times the body uses an attribution form naming it (per X, according to X, X reported/said/told/wrote, told X, in an interview with X). A plain mention such as "the Billboard 200" does not count. */
export function outletMentionCounts(
  body: string,
  sources: readonly WritingSource[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const source of sources) {
    const name = (source.name || source.outletName || '').trim();
    let host: string;
    try {
      host = source.url ? new URL(source.url).hostname.replace(/^www\./, '') : '';
    } catch {
      host = '';
    }
    const alternatives = [name, host]
      .filter((term) => term.length >= 3)
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);
    if (alternatives.length === 0) continue;
    const t = `(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`;
    const lb = '(?<![\\p{L}\\p{N}])';
    const re = new RegExp(
      [
        `${lb}[Pp]er ${t}`,
        `${lb}[Aa]ccording to (?:an? |the )?${t}`,
        `${lb}${t}(?:['’]s)? (?:reports?|reported|said|says|told|wrote)\\b`,
        `${lb}[Tt]old ${t}`,
        `${lb}[Ii]n an interview with ${t}`,
      ].join('|'),
      'gu',
    );
    counts.set(name || host, (body.match(re) ?? []).length);
  }
  return counts;
}

export function countDistinctEntities(body: string): number {
  const entities = new Set<string>();
  for (const sentence of splitSentences(body)) {
    const tokens = sentence.split(/\s+/).slice(1);
    for (const token of tokens) {
      const clean = token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (/^[A-Z][\p{L}]{2,}/u.test(clean)) entities.add(clean.replace(/['’]s$/, ''));
    }
  }
  return entities.size;
}

export function hasDate(body: string): boolean {
  return DATE_RE.test(body);
}

export function evaluateCurrentItemWriting(
  input: WritingInput,
  options: WritingOptions = {},
): WritingResult {
  const reasons: string[] = [];
  const t = WRITING_THRESHOLDS;
  const { headline, lead, body } = input;

  if (
    countHedges(body) > t.bodyMaxHedges
    || countHedges(lead) > t.leadMaxHedges
    || countHedges(headline) > t.headlineMaxHedges
  ) {
    reasons.push('hedge_overuse');
  }
  const draftHits: DraftCheckHit[] = [];
  if (options.draft) {
    // The writer does not write the headline, so only the lead and body count: a rewrite can fix them.
    const saidTo = [lead, body].map((text) => findSaidToHedges(text, HEDGE_WORDS));
    if (
      !reasons.includes('hedge_overuse')
      && (countHedges(lead) + saidTo[0]!.length > t.leadMaxHedges
        || countHedges(body) + saidTo[1]!.length > t.bodyMaxHedges)
    ) {
      draftHits.push({ reason: 'hedge_said_to', match: saidTo.flat().join(' | ') });
    }
    draftHits.push(...findDraftPhrases(`${lead}\n\n${body}`));
    const nominated = findUnsupportedOscarNomination([headline, ...splitSentences(lead), ...splitSentences(body)], input.factClaims ?? []);
    if (nominated) draftHits.push({ reason: 'oscar_not_nominated', match: nominated });
    reasons.push(...draftHits.map((hit) => hit.reason));
  }

  if (containment(shingles(lead), shingles(body)) >= t.leadBodyOverlapMax) {
    reasons.push('lead_body_overlap');
  }
  if (headlineLeadOverlap(headline, lead) >= t.headlineLeadOverlapMax) {
    reasons.push('headline_lead_overlap');
  }
  if (hasBodySelfRepeat(body)) reasons.push('body_self_repeat');

  for (const phrase of new Set([...findAiTells(headline), ...findAiTells(lead), ...findAiTells(body)])) {
    reasons.push(`ai_tell:${phrase}`);
  }

  for (const count of outletMentionCounts(body, input.sources).values()) {
    if (count > t.outletMaxMentionsInBody) {
      reasons.push('attribution_repeat');
      break;
    }
  }
  if (unknownAttributions(body, allowedOutlets(input.sources, input.factAttributions), input.factClaims).length > 0) {
    reasons.push('attribution_unknown_outlet');
  }

  if (body.trim().split(/\s+/).filter(Boolean).length < t.bodyMinWords) reasons.push('body_too_short');
  if (lead.length < t.leadMinChars || lead.length > t.leadMaxChars) reasons.push('lead_length');
  if (countDistinctEntities(body) < t.minDistinctEntities && !hasDate(body)) {
    reasons.push('thin_substance');
  }

  if (options.legacy) {
    // Legacy rows carry no citations.
  } else if (input.sentenceRefs) {
    if (input.sentenceRefs.length === 0) reasons.push('uncited_sentence');
    else reasons.push(...voiceCitationReasons(body, input.sentenceRefs.map((refs) => refs.length > 0), splitSentences));
  } else if (!input.citations) {
    reasons.push('citations_missing');
  } else {
    const count = input.bodySentenceCount ?? splitSentences(body).length;
    const citedSet = new Set(input.citations);
    const cited = Array.from({ length: count }, (_, i) => citedSet.has(i));
    reasons.push(...voiceCitationReasons(body, cited, splitSentences));
  }

  if (reasons.length === 0) return { ok: true };
  return draftHits.length > 0 ? { ok: false, reasons, draftHits } : { ok: false, reasons };
}
