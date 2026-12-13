import { describe, expect, it, vi } from 'vitest';
import { composePost, draftChecksEnabled, type ComposeInput } from './compose-post';
import { emptyResult, recordDraftChecks } from './extract-stage-result';
import type { JudgeInput } from './judge-prompt';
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
const CLOSER_2 = 'Nobody would be mad about it.';
const PROCESS = 'Automated monitoring picked up the visit before the photos spread.';
const HEDGE = ' Taylor is said to have booked the room for the whole day.';

/** A writer draft; `extra` sentences are fan-voice lines (empty refs) appended to the last paragraph. */
function draft(extra: string[] = [], lead = LEAD): WriterAttempt {
  const second = [...SENTENCES.slice(5), ...extra];
  const paragraphs = [
    { sentences: SENTENCES.slice(0, 5).map((text) => ({ text, refs: ['f1'] })) },
    { sentences: second.map((text) => ({ text, refs: extra.includes(text) ? [] : ['f1'] })) },
  ];
  return { lead, body: `${SENTENCES.slice(0, 5).join(' ')}\n\n${second.join(' ')}`, paragraphs, citations: [] };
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
const verdict = (failing?: 'voice' | 'grounding') => ({
  status: 'ok' as const,
  pass: !failing,
  writingScore: failing ? 13 : 16,
  scores: { voice: 4, context: 4, grounding: 4, non_repetition: 4, ...(failing ? { [failing]: 2 } : {}) },
  reasons: { voice: '', context: '', grounding: '', non_repetition: '' },
});
const PASS = verdict();
const STOCK = 'stock_closer:a very <era> kind of';

/** Fake writer returns the drafts in order; fake judge scores by draft: `d0` for the original (first) draft's body, `d1` for any other. */
async function run(drafts: (WriterAttempt | WriterResult)[], judges: { d0?: unknown; d1?: unknown } = {}, env: NodeJS.ProcessEnv = {}, draftChecks = true) {
  const write = vi.fn<(s: unknown, i: { rewriteReasons?: readonly string[] }) => Promise<WriterResult>>();
  for (const d of drafts) write.mockResolvedValueOnce('status' in d ? d : { status: 'ok', draft: d });
  const first = drafts[0] as WriterAttempt;
  const judgeFn = vi.fn(async (_s: unknown, i: JudgeInput) => (i.body === first.body && i.lead === first.lead ? judges.d0 ?? PASS : judges.d1 ?? PASS));
  const result = await composePost({ writer: store, judge: store, write: write as never, judgeFn: judgeFn as never, env, draftChecks }, INPUT);
  return { result, write, judgeFn, judgedBodies: judgeFn.mock.calls.map((c) => c[1].body) };
}

describe('a song that only qualified for the Oscars', () => {
  const facts: ComposeInput['facts'] = [{ id: 'f1', claim: 'Her song qualified in the Oscars Best Original Song race.', attribution: 'TheWrap', confidence: 'reported' }];
  const NOMINATED = 'The song is nominated for an Oscar.';
  const compose = async (bodies: WriterAttempt[]) => {
    const write = vi.fn();
    for (const d of bodies) write.mockResolvedValueOnce({ status: 'ok', draft: d });
    const judgeFn = vi.fn(async () => PASS);
    const result = await composePost({ writer: store, judge: store, write: write as never, judgeFn: judgeFn as never, env: {}, draftChecks: true }, { ...INPUT, facts });
    return { result, write };
  };
  const nominated = () => draft([], `${LEAD} ${NOMINATED}`);

  it('is sent back when the draft says nominated, with the word to use', async () => {
    const { result, write } = await compose([nominated(), draft()]);
    expect(write.mock.calls[1]![1].rewriteReasons).toEqual([expect.stringMatching(/^oscar_not_nominated: "nominated for an Oscar" .*qualified, eligible or shortlisted/)]);
    expect(result.status).toBe('ok');
  });

  it('is held when the rewrite still says nominated, even if the judge would pass it', async () => {
    const { result } = await compose([nominated(), nominated()]);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:oscar_not_nominated' });
  });
});

describe('advisory checks (stock closer, said-to hedge): can improve a post, never hold one', () => {
  it('D1 passes: the rewrite is published, and its feedback named the check and the matched text', async () => {
    const d0 = draft([CLOSER]);
    const { result, write, judgeFn } = await run([d0, draft()]);
    const feedback = write.mock.calls[1]![1].rewriteReasons!;
    expect(feedback).toEqual([expect.stringContaining(`${STOCK}: "a very Showgirl kind of flex"`)]);
    expect(judgeFn).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: 'ok', body: draft().body });
    expect(result.trace.draftChecks).toEqual([{ reason: STOCK, match: 'a very Showgirl kind of flex' }]);
    expect(result.trace.fellBackToOriginal).toBeUndefined();
  });

  it('D1 fails the judge, D0 passes: D0 is published, with 3 calls after D0 (rewrite, judge D1, judge D0)', async () => {
    const d0 = draft([CLOSER]);
    const { result, write, judgeFn, judgedBodies } = await run([d0, draft()], { d1: verdict('grounding') });
    expect(result).toMatchObject({ status: 'ok', body: d0.body, lead: d0.lead });
    expect(result.trace.fellBackToOriginal).toBe(true);
    expect(write.mock.calls.length - 1 + judgeFn.mock.calls.length).toBe(3);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgedBodies).toEqual([draft().body, d0.body]);
  });

  it("D1 and D0 both fail the judge: held with D0's judge reason, never a stock_closer reason", async () => {
    const { result } = await run([draft([CLOSER]), draft()], { d0: verdict('voice'), d1: verdict('grounding') });
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:voice' });
    expect(result.trace.fellBackToOriginal).toBe(true);
  });

  it('D1 still has a closer but otherwise passes: D1 is published and the second trip is recorded', async () => {
    const d1 = draft([CLOSER_2]);
    const { result } = await run([draft([CLOSER]), d1]);
    expect(result).toMatchObject({ status: 'ok', body: d1.body });
    expect(result.trace.advisoryAfterRewrite).toEqual(['stock_closer:nobody would be mad about it']);
    expect(result.trace.draftChecks?.map((h) => h.reason)).toEqual([STOCK, 'stock_closer:nobody would be mad about it']);
  });

  it('a said-to hedge in the lead is advisory too', async () => {
    const hedged = draft([], LEAD + HEDGE);
    const { result, write } = await run([hedged, hedged]);
    expect(write.mock.calls[1]![1].rewriteReasons).toEqual([expect.stringContaining('hedge_said_to: "is said to have"')]);
    expect(result).toMatchObject({ status: 'ok', lead: LEAD + HEDGE });
  });

  it('D1 fails a strict gate check: falls back to D0, judged as before', async () => {
    const d0 = draft([CLOSER]);
    const { result, judgedBodies } = await run([d0, draft([PROCESS])]);
    expect(result).toMatchObject({ status: 'ok', body: d0.body });
    expect(judgedBodies).toEqual([d0.body]);
  });

  it('D1 writer deferred: falls back to D0 (2 writer calls, 1 judge call)', async () => {
    const d0 = draft([CLOSER]);
    const { result, write, judgedBodies } = await run([d0, { status: 'deferred', reason: 'writer budget exhausted' }]);
    expect(result).toMatchObject({ status: 'ok', body: d0.body });
    expect(result.trace.fellBackToOriginal).toBe(true);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgedBodies).toEqual([d0.body]);
  });

  it('D1 judge deferred: falls back to D0 (2 writer calls, 2 judge calls)', async () => {
    const d0 = draft([CLOSER]);
    const { result, write, judgedBodies } = await run([d0, draft()], { d1: { status: 'deferred', reason: 'unavailable' } });
    expect(result).toMatchObject({ status: 'ok', body: d0.body });
    expect(result.trace.fellBackToOriginal).toBe(true);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgedBodies).toEqual([draft().body, d0.body]);
  });

  it('D1 invalid: falls back to D0 (2 writer calls, 1 judge call)', async () => {
    const d0 = draft([CLOSER]);
    const invalid: WriterResult = { status: 'invalid', reasons: ['lead is 9 characters; the minimum is 200'] };
    const { result, write, judgedBodies } = await run([d0, invalid]);
    expect(result).toMatchObject({ status: 'ok', body: d0.body });
    expect(result.trace.fellBackToOriginal).toBe(true);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgedBodies).toEqual([d0.body]);
  });

  it('never worse than with the checks off, for every judge outcome on D0 and D1', async () => {
    for (const d0Verdict of [PASS, verdict('voice')]) {
      for (const d1Verdict of [PASS, verdict('grounding')]) {
        const on = await run([draft([CLOSER]), draft()], { d0: d0Verdict, d1: d1Verdict });
        const off = await run([draft([CLOSER]), draft()], { d0: d0Verdict, d1: d1Verdict }, { NEWS_WRITER_DRAFT_CHECKS: 'off' });
        if (off.result.status === 'ok') expect(on.result.status).toBe('ok');
        if (on.result.status === 'hold') expect(on.result.reason).toMatch(/^writing_quality:(voice|context|grounding|non_repetition)$/);
      }
    }
  });
});

describe('strict and mixed paths', () => {
  it('advisory plus a non-advisory reason: today\'s path (both named, one rewrite), and advisory alone does not stop D1', async () => {
    const { result, write } = await run([draft([CLOSER, PROCESS]), draft([CLOSER])]);
    expect(write.mock.calls[1]![1].rewriteReasons!.map((r) => r.split(':')[0]).sort()).toEqual(['process_text', 'stock_closer']);
    expect(result).toMatchObject({ status: 'ok', body: draft([CLOSER]).body });
    expect(result.trace.fellBackToOriginal).toBeUndefined();
  });

  it('advisory plus a non-advisory reason, D1 fails the judge: held with the judge reason, no fallback', async () => {
    const { result, judgeFn } = await run([draft([CLOSER, PROCESS]), draft()], { d1: verdict('grounding') });
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:grounding' });
    expect(judgeFn).toHaveBeenCalledTimes(1);
  });

  it('process text still holds on a second trip, with no judge call and no third writer call', async () => {
    const { result, write, judgeFn } = await run([draft([PROCESS]), draft([PROCESS])]);
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgeFn).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:process_text:automated monitoring' });
  });

  it('NEWS_WRITER_DRAFT_CHECKS=off skips the checks: the same draft goes straight to the judge', async () => {
    const { result, write } = await run([draft([CLOSER])], {}, { NEWS_WRITER_DRAFT_CHECKS: 'off' });
    expect(write).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('ok');
    expect(result.trace.draftChecks).toBeUndefined();
  });

  it('a caller that does not opt in (backfill, shadow, harness) never runs the checks: a process-text draft goes to the judge', async () => {
    const { result, write, judgeFn } = await run([draft([PROCESS])], {}, {}, false);
    expect(write).toHaveBeenCalledTimes(1);
    expect(judgeFn).toHaveBeenCalledTimes(1);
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
  it('counts trips per check and fallbacks, and logs one line each with the story id', () => {
    const result = emptyResult();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    recordDraftChecks(result, 'story-1', {
      draftChecks: [{ reason: STOCK, match: 'a very Showgirl kind of flex' }, { reason: 'hedge_said_to', match: 'is said to have' }],
      advisoryAfterRewrite: [STOCK],
      fellBackToOriginal: true,
    });
    recordDraftChecks(result, 'story-2', { draftChecks: [{ reason: STOCK, match: 'a very Lover kind of moment' }] });
    recordDraftChecks(result, 'story-3', undefined);
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(result.draftCheckTrips).toEqual({ [STOCK]: 2, hedge_said_to: 1 });
    expect(result.draftFallbacksToOriginal).toBe(1);
    expect(lines).toEqual([
      `news-worker: draft check story=story-1 check=${STOCK}`,
      'news-worker: draft check story=story-1 check=hedge_said_to',
      `news-worker: draft check story=story-1 advisory_after_rewrite=${STOCK} (ignored)`,
      'news-worker: draft check story=story-1 rewrite did not publish; judged the original draft instead',
      `news-worker: draft check story=story-2 check=${STOCK}`,
    ]);
  });
});
