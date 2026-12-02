import { describe, expect, it, vi } from 'vitest';
import { composePost, draftChecksEnabled, type ComposeInput } from './compose-post';
import { emptyResult, recordDraftChecks } from './extract-stage-result';
import type { ExtractUsageStore } from './usage-store';
import type { WriterAttempt, WriterResult } from './writer-client';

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
const CLOSER = 'A quiet studio afternoon turning into a guessing game is a very Showgirl kind of flex.';

function draft(closer?: string): WriterAttempt {
  const second = [...SENTENCES.slice(5), ...(closer ? [closer] : [])];
  const paragraphs = [
    { sentences: SENTENCES.slice(0, 5).map((text) => ({ text, refs: ['f1'] })) },
    { sentences: second.map((text) => ({ text, refs: text === closer ? [] : ['f1'] })) },
  ];
  return { lead: LEAD, body: `${SENTENCES.slice(0, 5).join(' ')}\n\n${second.join(' ')}`, paragraphs, citations: [] };
}

const INPUT: ComposeInput = {
  headline: 'Taylor spotted outside a Nashville studio',
  observedOn: '2026-11-02',
  statusHint: 'reported',
  facts: [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'People', confidence: 'reported' }],
  context: { items: [], text: '' },
  sources: [{ outletName: 'People', url: 'https://people.com/a' }],
};
const store = {} as ExtractUsageStore;
const PASS = {
  status: 'ok' as const, pass: true, writingScore: 4,
  scores: { voice: 4, context: 4, grounding: 4, non_repetition: 4 },
  reasons: { voice: '', context: '', grounding: '', non_repetition: '' },
};
const REASON = 'stock_closer:a very <era> kind of';

async function run(drafts: WriterAttempt[], env: NodeJS.ProcessEnv = {}) {
  const write = vi.fn<(s: unknown, i: { rewriteReasons?: readonly string[] }) => Promise<WriterResult>>();
  for (const d of drafts) write.mockResolvedValueOnce({ status: 'ok', draft: d });
  const judgeFn = vi.fn(async () => PASS);
  const result = await composePost({ writer: store, judge: store, write: write as never, judgeFn: judgeFn as never, env }, INPUT);
  return { result, write, judgeFn };
}

describe('fresh-draft checks in composePost', () => {
  it('sends a tripping draft back once with the check and the matched text named, then publishes the clean rewrite', async () => {
    const { result, write, judgeFn } = await run([draft(CLOSER), draft()]);
    expect(write).toHaveBeenCalledTimes(2);
    const feedback = write.mock.calls[1]![1].rewriteReasons!;
    expect(feedback).toHaveLength(1);
    expect(feedback[0]).toContain(REASON);
    expect(feedback[0]).toContain('"a very Showgirl kind of flex"');
    expect(judgeFn).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('ok');
    expect(result.trace.draftChecks).toEqual([{ reason: REASON, match: 'a very Showgirl kind of flex' }]);
  });

  it('holds as writing_quality:<reason> when the rewrite trips again, with no third writer call', async () => {
    const { result, write, judgeFn } = await run([draft(CLOSER), draft(CLOSER)]);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgeFn).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'hold', reason: `writing_quality:${REASON}` });
    expect(result.trace.draftChecks).toHaveLength(2);
  });

  it('NEWS_WRITER_DRAFT_CHECKS=off skips the checks: the same draft goes straight to the judge', async () => {
    const { result, write } = await run([draft(CLOSER)], { NEWS_WRITER_DRAFT_CHECKS: 'off' });
    expect(write).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('ok');
    expect(result.trace.draftChecks).toBeUndefined();
  });

  it('reads the switch as on unless it says off', () => {
    expect(draftChecksEnabled({})).toBe(true);
    expect(draftChecksEnabled({ NEWS_WRITER_DRAFT_CHECKS: '' })).toBe(true);
    expect(draftChecksEnabled({ NEWS_WRITER_DRAFT_CHECKS: 'on' })).toBe(true);
    for (const off of ['off', 'OFF', '0', 'false', 'disabled', ' no ']) {
      expect(draftChecksEnabled({ NEWS_WRITER_DRAFT_CHECKS: off })).toBe(false);
    }
  });
});

describe('recordDraftChecks', () => {
  it('counts each trip per check and logs one line with story id, check and matched text', () => {
    const result = emptyResult();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    recordDraftChecks(result, 'story-1', [
      { reason: REASON, match: 'a very Showgirl kind of flex' },
      { reason: 'hedge_said_to', match: 'is said to have' },
    ]);
    recordDraftChecks(result, 'story-2', [{ reason: REASON, match: 'a very Lover kind of moment' }]);
    recordDraftChecks(result, 'story-3', undefined);
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(result.draftCheckTrips).toEqual({ [REASON]: 2, hedge_said_to: 1 });
    expect(lines).toEqual([
      `news-worker: draft check story=story-1 check=${REASON} matched="a very Showgirl kind of flex"`,
      'news-worker: draft check story=story-1 check=hedge_said_to matched="is said to have"',
      `news-worker: draft check story=story-2 check=${REASON} matched="a very Lover kind of moment"`,
    ]);
  });
});
