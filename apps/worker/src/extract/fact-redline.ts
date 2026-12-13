// Facts are public: the live feed serves every stored fact of a visible item. Each is screened like
// the copy (docs/decisions.md 2026-12-12). A hit drops that fact alone, before the judge and the writer
// see it, unless the headline or the lead rests on it: then the story has nothing left to say.

import { screenTopic } from '@swift2/shared/redline';
import type { ExtractedCurrentItem, ExtractedFact } from './types';

/** The redline category a stored fact hits, or null. */
export function factRedline(fact: Pick<ExtractedFact, 'claim'> & { attribution?: string }): string | null {
  return screenTopic(fact.claim) ?? (fact.attribution ? screenTopic(fact.attribution) : null);
}

const SUBJECT = new Set(['taylor', 'swift', 'swifts', 'taylors']);
const words = (text: string): Set<string> =>
  new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !SUBJECT.has(word)));
const shared = (a: Set<string>, b: Set<string>): number => [...a].filter((word) => b.has(word)).length;

/** True when no surviving fact covers `text` better than a dropped one. Ties count as resting on the dropped fact. */
function restsOnDropped(text: string, kept: readonly ExtractedFact[], dropped: readonly ExtractedFact[]): boolean {
  const target = words(text);
  const best = (facts: readonly ExtractedFact[]) => Math.max(0, ...facts.map((fact) => shared(target, words(fact.claim))));
  return best(dropped) >= best(kept);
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
