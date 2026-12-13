// Facts are public: the live feed serves every stored fact of a visible item. Each is screened like
// the copy (docs/decisions.md 2026-12-12). A hit drops that fact alone, before the judge and the writer
// see it, unless the headline or the lead rests on it: then the story has nothing left to say.

import { screenTopic } from '@swift2/shared/redline';
import type { ExtractedCurrentItem, ExtractedFact } from './types';

// The shared rules are written for chat questions, so three ordinary news phrases hit them. Only the
// phrase is reworded before screening; the rest of the fact still meets every rule. The narrower
// output rules are no substitute: they miss "Taylor Swift was sued" and still hit "was voted".
const REVEALS_NEWS = /\brevealing(?=\s+(?:the|her|his|their|its|a|an)\s+(?:(?!(?:in|on|at|of|with|for|from|and|to|under)\s)[\w'’-]+\s+){0,3}(?:track\s?list|tracks?|titles?|cover|artwork|release|dates?|names?|albums?|songs?|singles?|set\s?list|line-?up|tour)\b)/gi;
const VOTED_AWARD = /\b(was|were|been|being|is)\s+voted(?=\s+(?:the\s+)?(?:(?:best|favou?rite|top|greatest)\b|(?:[\w'’-]+\s+){1,4}of\s+the\s+(?:year|decade|century)\b))/gi;
const LAWSUIT_ENDED = /\b(?:dismiss(?:es|ed|ing)?|threw\s+out|toss(?:es|ed)(?:\s+out)?|drop(?:s|ped))\s+(?:the|a|an)\s+(?:[\w'’-]+\s+){0,3}lawsuit\b|\blawsuit\b(?=[^.?!]*\b(?:was|has been)\s+(?:dismissed|thrown\s+out|dropped)\b)/gi;
/** What a lawsuit accuses her of stays a redline, also when the case is over. */
const ACCUSES = /\b(?:accus|alleg|claim|steal|stole|cop(?:y|ied)|plagiar|infring|defam|harass|abus|assault)|\bagainst\s+(?:taylor|swift|her)\b/i;

const POLITICAL = /\b(?:democrat|republican|liberal|conservative|ballot|election|endors|politic|president|candidate|senat|vot(?:e|ed|ing)\s+(?:for|against))/i;

function plainNews(text: string): string {
  const revealed = text.replace(REVEALS_NEWS, 'announcing');
  const worded = POLITICAL.test(text) ? revealed : revealed.replace(VOTED_AWARD, '$1 named');
  return ACCUSES.test(text) ? worded : worded.replace(LAWSUIT_ENDED, 'ended the case');
}

/** The redline category a stored fact hits, or null. */
export function factRedline(fact: { claim?: string; attribution?: string }): string | null {
  return screenTopic(plainNews(fact.claim ?? '')) ?? screenTopic(fact.attribution ?? '');
}

/** For a row about to be shown: its facts are served with it. */
export function factsAreClean(facts: readonly unknown[] | null | undefined): boolean {
  return (facts ?? []).every((fact) => !factRedline((fact ?? {}) as { claim?: string; attribution?: string }));
}

const SUBJECT = new Set(['taylor', 'swift', 'swifts', 'taylors']);
const words = (text: string): Set<string> =>
  new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !SUBJECT.has(word)));
const shared = (a: Set<string>, b: Set<string>): number => [...a].filter((word) => b.has(word)).length;

/** True when no surviving fact covers `text` better than a dropped one. A tie rests on the dropped fact, unless `tieStands`: then a surviving fact that covers it equally well carries it. */
export function restsOnDropped(text: string, kept: readonly ExtractedFact[], dropped: readonly ExtractedFact[], tieStands = false): boolean {
  const target = words(text);
  const best = (facts: readonly ExtractedFact[]) => Math.max(0, ...facts.map((fact) => shared(target, words(fact.claim))));
  return tieStands && best(kept) > 0 ? best(dropped) > best(kept) : best(dropped) >= best(kept);
}

/** The item without the facts that hit a redline, or undefined when its headline or lead rests on one. */
export function withoutRedlineFacts(item: ExtractedCurrentItem): ExtractedCurrentItem | undefined {
  const facts = item.facts ?? [];
  const dropped = facts.filter((fact) => factRedline(fact));
  if (dropped.length === 0) return item;
  const kept = facts.filter((fact) => !factRedline(fact));
  const lead = item.summary.split(/(?<=[.!?])\s+/)[0] ?? item.summary;
  const held = [item.headline, lead].some((text) => restsOnDropped(text, kept, dropped));
  console.log(`news-worker: fact_redline action=${held ? 'held' : 'dropped'} facts=${dropped.length}/${facts.length} `
    + `categories=${[...new Set(dropped.map(factRedline))].join(',')}`);
  return held ? undefined : { ...item, facts: kept };
}
