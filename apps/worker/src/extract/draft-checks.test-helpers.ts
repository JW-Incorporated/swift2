// Test helper: a `compose` stand-in for the backfill callers that runs the REAL
// composePost with the stores object the caller handed it, plus a fake writer
// whose every draft carries process text and a judge that always passes. If the
// caller opted in to the fresh-draft checks, the draft is held twice
// (writing_quality:process_text:*); if not, it reaches the judge and publishes.

import { vi } from 'vitest';
import type { ForceDeps } from './backfill-types';
import { composePost, type ComposeDeps } from './compose-post';
import type { V2Item } from './v2-stage';
import type { WriterAttempt } from './writer-client';

const LEAD =
  'Taylor stepped into a quiet Nashville recording room this week, and the photos that followed have fans wondering what the next chapter of The Life of a Showgirl might sound like. The visit was brief, but the timing lands in a stretch of careful silence.';
const SENTENCES = [
  'The photos show Taylor outside Blackbird Studio in Nashville on Tuesday afternoon.',
  'She arrived with a small group and left roughly three hours later.',
  'Neither her team nor the studio has said what the session was for.',
  'Blackbird has hosted sessions for artists across country and pop for decades.',
  'Fans noticed the visit within hours and began comparing it with earlier studio sightings.',
  'Last autumn the album rollout began with a similarly quiet stretch of studio rumors.',
  'That history is why one afternoon outside a recording room now draws such attention.',
  'For now the only detail anyone can confirm is the location and the day.',
  'Everything about the purpose stays open until Taylor or her representatives say otherwise.',
  'Watch her official channels over the coming days, since announcements for this era have usually landed with very little warning, often on a weekday morning.',
];
export const PROCESS_SENTENCE = 'Automated monitoring picked up the visit before the photos spread.';

function processDraft(): WriterAttempt {
  const second = [...SENTENCES.slice(5), PROCESS_SENTENCE];
  return {
    lead: LEAD,
    body: `${SENTENCES.slice(0, 5).join(' ')}\n\n${second.join(' ')}`,
    paragraphs: [
      { sentences: SENTENCES.slice(0, 5).map((text) => ({ text, refs: ['f1'] })) },
      { sentences: second.map((text) => ({ text, refs: text === PROCESS_SENTENCE ? [] : ['f1'] })) },
    ],
    citations: [],
  };
}

const PASS = {
  status: 'ok' as const, pass: true, writingScore: 16,
  scores: { voice: 4, context: 4, grounding: 4, non_repetition: 4 },
  reasons: { voice: '', context: '', grounding: '', non_repetition: '' },
};

/** Returns the compose stand-in and the stores objects it was called with. */
export function processTextCompose(): { compose: ForceDeps['compose']; seenStores: unknown[] } {
  const seenStores: unknown[] = [];
  const compose = vi.fn(async (_db: unknown, stores: ComposeDeps, item: V2Item) => {
    seenStores.push(stores);
    const write = vi.fn(async () => ({ status: 'ok' as const, draft: processDraft() }));
    const composed = await composePost({ ...stores, write: write as never, judgeFn: vi.fn(async () => PASS) as never, env: {} }, {
      headline: item.headline, observedOn: item.observedOn, statusHint: item.statusHint, facts: item.facts,
      context: { items: [], text: '' }, sources: [],
    });
    const base = { trace: composed.trace, contextIds: [], context: { items: [], text: '' } };
    return composed.status === 'hold'
      ? { ...base, item, v2: { facts: item.facts, holdReason: composed.reason } }
      : { ...base, item: { ...item, summary: composed.lead, detail: composed.body }, v2: { facts: item.facts, writingScore: composed.writingScore } };
  });
  return { compose: compose as unknown as ForceDeps['compose'], seenStores };
}
