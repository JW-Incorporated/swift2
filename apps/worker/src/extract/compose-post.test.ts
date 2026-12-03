import { describe, expect, it, vi } from 'vitest';
import { composePost, type ComposeInput } from './compose-post';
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
const refsFor = (i: number) => (i === 5 ? ['c1'] : ['f1']);
const PARAGRAPHS = [
  { sentences: SENTENCES.slice(0, 5).map((text, i) => ({ text, refs: refsFor(i) })) },
  { sentences: SENTENCES.slice(5).map((text, i) => ({ text, refs: refsFor(i + 5) })) },
];
const BODY = `${SENTENCES.slice(0, 5).join(' ')}\n\n${SENTENCES.slice(5).join(' ')}`;

function attempt(paragraphs = PARAGRAPHS): WriterAttempt {
  return { lead: LEAD, body: BODY, paragraphs, citations: [] };
}

const INPUT: ComposeInput = {
  headline: 'Taylor spotted outside a Nashville studio',
  observedOn: '2026-11-02',
  statusHint: 'reported',
  facts: [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'People', confidence: 'reported' }],
  context: { items: [{ id: 'c1', kind: 'prior', text: 'Last autumn the album rollout began quietly.' }], text: '[c1] Last autumn the album rollout began quietly.' },
  sources: [{ outletName: 'People', url: 'https://people.com/a' }],
};
const store = {} as ExtractUsageStore;
const PASS = {
  status: 'ok' as const, pass: true, writingScore: 4,
  scores: { voice: 4, context: 4, grounding: 4, non_repetition: 4 },
  reasons: { voice: '', context: '', grounding: '', non_repetition: '' },
};

describe('composePost', () => {
  it('gives the judge the context pack and every sentence with its refs', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt() }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    const result = await composePost({ writer: store, judge: store, write, judgeFn }, INPUT);
    expect(judgeFn.mock.calls[0]![1]).toMatchObject({ observedOn: '2026-11-02' });
    expect(judgeFn.mock.calls[0]![1].headline).toBe(INPUT.headline);
    expect(result.status).toBe('ok');
    const judged = judgeFn.mock.calls[0]![1];
    expect(judged.context).toBe(INPUT.context.text);
    expect(judged.facts[0]).toContain('[f1]');
    expect(judged.citations).toHaveLength(SENTENCES.length);
    expect(judged.citations![5]).toEqual({ text: SENTENCES[5], refs: ['c1'] });
  });

  it('shows the judge the headline on the gate-rejected harness call too', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt(voiced([5, 6, 7, 8, 9])) }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    await composePost({ writer: store, judge: store, write, judgeFn, judgeAll: true, noRewrite: true }, INPUT);
    expect(judgeFn.mock.calls[0]![1].headline).toBe(INPUT.headline);
  });

  describe('lead flags are measurement only', () => {
    const FLAGGED_HEADLINE = 'Taylor books Abbey Road session';
    const run = async (headline: string, verdict: unknown) => {
      const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt() }));
      const judgeFn = vi.fn(async () => verdict);
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const result = await composePost({ writer: store, judge: store, write, judgeFn: judgeFn as never }, { ...INPUT, headline });
      const logged = log.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith('news-worker: lead flags='));
      log.mockRestore();
      return { result, write, judgeFn, logged };
    };

    it('records flags in the trace and one log line, without changing a publish', async () => {
      const clean = await run(INPUT.headline, PASS);
      const flagged = await run(FLAGGED_HEADLINE, PASS);
      expect(clean.result.trace.leadFlags).toEqual([]);
      expect(clean.logged).toEqual([]);
      expect(flagged.result.trace.leadFlags).toEqual(['lead_withholds_headline_news']);
      expect(flagged.logged).toHaveLength(1);
      const outcome = (r: typeof clean) => ({ ...r.result, trace: undefined });
      expect(outcome(flagged)).toEqual(outcome(clean));
      expect(flagged.write).toHaveBeenCalledTimes(clean.write.mock.calls.length);
      expect(flagged.judgeFn).toHaveBeenCalledTimes(clean.judgeFn.mock.calls.length);
    });

    it('does not change a hold or spend an extra rewrite', async () => {
      const failing = { ...PASS, pass: false, scores: { ...PASS.scores, grounding: 2 } };
      const clean = await run(INPUT.headline, failing);
      const flagged = await run(FLAGGED_HEADLINE, failing);
      expect(flagged.result).toMatchObject({ status: 'hold', reason: 'writing_quality:grounding' });
      expect(flagged.result.status).toBe(clean.result.status);
      expect((flagged.result as { reason: string }).reason).toBe((clean.result as { reason: string }).reason);
      expect(flagged.write).toHaveBeenCalledTimes(2);
      expect(clean.write).toHaveBeenCalledTimes(2);
      expect(flagged.result.trace.rewrites).toBe(clean.result.trace.rewrites);
    });
  });

  const voiced = (indexes: number[]) => PARAGRAPHS.map((p, pi) => ({
    sentences: p.sentences.map((s, si) => (indexes.includes(pi * 5 + si) ? { ...s, refs: [] } : s)),
  }));

  it('lets an empty-refs fan-voice sentence through to the judge, keeping its empty refs', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt(voiced([0])) }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    const result = await composePost({ writer: store, judge: store, write, judgeFn }, INPUT);
    expect(result.status).toBe('ok');
    expect(judgeFn.mock.calls[0]![1].citations![0]).toEqual({ text: SENTENCES[0], refs: [] });
  });

  it('holds more than two empty-refs sentences as too_many_voice_sentences', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt(voiced([0, 2, 7])) }));
    const judgeFn = vi.fn();
    const result = await composePost({ writer: store, judge: store, write, judgeFn }, INPUT);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:too_many_voice_sentences' });
    expect(write).toHaveBeenCalledTimes(2);
    expect(judgeFn).not.toHaveBeenCalled();
  });

  it('holds a paragraph with no cited sentence as uncited_sentence', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt(voiced([5, 6, 7, 8, 9])) }));
    const judgeFn = vi.fn();
    const result = await composePost({ writer: store, judge: store, write, judgeFn }, INPUT);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:uncited_sentence' });
    expect(judgeFn).not.toHaveBeenCalled();
  });

  it('judgeAll scores a gate-rejected draft but keeps it a hold', async () => {
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft: attempt(voiced([5, 6, 7, 8, 9])) }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    const result = await composePost({ writer: store, judge: store, write, judgeFn, judgeAll: true, noRewrite: true }, INPUT);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:uncited_sentence' });
    expect(judgeFn).toHaveBeenCalledTimes(1);
    expect(result.trace.gateReasons?.length).toBeGreaterThan(0);
    expect(result.trace.judgeScores).toEqual(PASS.scores);
  });

  it('judgeAll scores an invalid attempt as-is, dropping unknown refs, and keeps it a hold', async () => {
    const badRefs = PARAGRAPHS.map((p) => ({ sentences: p.sentences.map((s) => ({ ...s, refs: [...s.refs, 'f9'] })) }));
    const invalid = { ...attempt(badRefs), lead: 'Too short' };
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'invalid', reasons: ['lead is 9 characters; the minimum is 200'], attempt: invalid }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    const result = await composePost({ writer: store, judge: store, write, judgeFn, judgeAll: true, noRewrite: true }, INPUT);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:invalid_draft' });
    const judged = judgeFn.mock.calls[0]![1];
    expect(judged.lead).toBe('Too short');
    expect(judged.citations![0]).toEqual({ text: SENTENCES[0], refs: ['f1'] });
    expect(result.trace.judgeScores).toEqual(PASS.scores);
    expect(result.trace.gateReasons).toEqual(['lead is 9 characters; the minimum is 200']);
  });

  it('judgeAll marks an invalid attempt with no sentences as unjudgeable', async () => {
    const empty = { lead: 'Too short', body: '', paragraphs: [], citations: [] };
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'invalid', reasons: ['paragraphs are missing'], attempt: empty }));
    const judgeFn = vi.fn();
    const result = await composePost({ writer: store, judge: store, write, judgeFn, judgeAll: true, noRewrite: true }, INPUT);
    expect(result.status).toBe('hold');
    expect(result.trace.unjudgeable).toBe(true);
    expect(judgeFn).not.toHaveBeenCalled();
  });

  it('records the last invalid attempt and its reasons in the trace', async () => {
    const invalid = { ...attempt(), lead: 'Too short' };
    const write = vi.fn(async (): Promise<WriterResult> => ({
      status: 'invalid', reasons: ['lead is 9 characters; the minimum is 200'], attempt: invalid,
    }));
    const result = await composePost({ writer: store, judge: store, write, judgeFn: vi.fn() }, INPUT);
    expect(result).toMatchObject({ status: 'hold', reason: 'writing_quality:invalid_draft' });
    expect(result.trace).toMatchObject({
      lead: 'Too short', body: BODY, paragraphs: PARAGRAPHS, gateReasons: ['lead is 9 characters; the minimum is 200'],
    });
  });
  it('allows an outlet the facts are attributed to even when the legacy source has no name', async () => {
    const credited = [...SENTENCES];
    credited[0] = 'Variety reports the photos show Taylor outside Blackbird Studio in Nashville on Tuesday afternoon.';
    const paragraphs = [
      { sentences: credited.slice(0, 5).map((text, i) => ({ text, refs: refsFor(i) })) },
      PARAGRAPHS[1]!,
    ];
    const draft = { ...attempt(paragraphs), body: `${credited.slice(0, 5).join(' ')}

${SENTENCES.slice(5).join(' ')}` };
    const write = vi.fn(async (): Promise<WriterResult> => ({ status: 'ok', draft }));
    const judgeFn = vi.fn<(s: unknown, i: JudgeInput) => Promise<typeof PASS>>(async () => PASS);
    const input: ComposeInput = {
      ...INPUT,
      facts: [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'Variety', confidence: 'reported' }],
      sources: [{ outletName: '', url: 'https://news.yahoo.com/a' }],
    };
    const result = await composePost({ writer: store, judge: store, write, judgeFn }, input);
    expect(result.status).toBe('ok');
    expect(judgeFn.mock.calls[0]![1].attributions).toEqual(['Variety']);
  });
});
