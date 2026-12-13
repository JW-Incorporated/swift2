import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComposeTrace } from './compose-post';
import { emptyResult } from './extract-stage-result';
import { extraRewriteReasons } from './writing-feedback';
import { retryWritingHold } from './writing-retry';

const FACTS = [{ id: 'f1', claim: 'The song ranks third globally.', attribution: 'Billboard', confidence: 'reported' as const }];
const ITEM = { headline: 'Taylor ranks second globally', facts: FACTS };
const scores = (over: Partial<Record<'voice' | 'context' | 'grounding' | 'non_repetition', number>> = {}) => ({ voice: 4, context: 4, grounding: 4, non_repetition: 4, ...over });
const why = (over: Record<string, string> = {}) => ({ voice: '', context: '', grounding: '', non_repetition: '', ...over });
const DRAFT = { lead: 'Taylor ranks second globally this week.', body: 'The body.' };
const FLAT: ComposeTrace = { ...DRAFT, rewrites: 1, judgeScores: scores({ voice: 3 }), judgeReasons: why({ voice: 'It reads like a wire report.' }) };
const HEADLINE_REASON = 'The HEADLINE says second but the FACTS say third.';
const BAD_HEADLINE: ComposeTrace = { ...DRAFT, rewrites: 1, judgeScores: scores({ grounding: 2 }), judgeReasons: why({ grounding: HEADLINE_REASON }) };
const held = (holdReason: string | undefined, trace: ComposeTrace) => ({ v2: { holdReason }, trace });

function args(over: Record<string, unknown> = {}) {
  return {
    result: emptyResult(), storyId: 's1', writer: {} as never, item: ITEM, first: held('writing_quality:voice', FLAT),
    compose: vi.fn(async () => held(undefined, { rewrites: 0 })), stillImportant: vi.fn(async () => true),
    correct: vi.fn(async () => 'Taylor ranks third globally'), ...over,
  };
}

describe('extraRewriteReasons', () => {
  it('names the mechanical fault and the judge reason together, and what the first draft was sent back for', () => {
    const reasons = extraRewriteReasons(ITEM.headline, { ...FLAT, gateReasons: ['headline_lead_overlap'], firstRejection: ['body_self_repeat: cut one', 'headline_lead_overlap: old'] });
    expect(reasons).toEqual([
      expect.stringMatching(/^headline_lead_overlap: .*100% of its words; under 70% is required/),
      'voice scored 3/5: It reads like a wire report.',
      expect.stringContaining('cut background the story does not need'),
      'do not bring back an earlier fault: body_self_repeat: cut one',
    ]);
  });

  it('asks to cut background for voice and repetition only', () => {
    const cut = (over: object) => extraRewriteReasons('x', { rewrites: 1, judgeScores: scores(over), judgeReasons: why() }).some((r) => r.startsWith('cut background'));
    expect([cut({ voice: 3 }), cut({ non_repetition: 2 }), cut({ grounding: 3 }), cut({ context: 2 })]).toEqual([true, true, false, false]);
  });
});

describe('retryWritingHold', () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { log = vi.spyOn(console, 'log').mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());
  const lines = (): string[] => log.mock.calls.map((call: unknown[]) => String(call[0]));

  it('gives the writer its draft and every reason, once, and publishes what passes', async () => {
    const a = args();
    expect((await retryWritingHold(a)).v2.holdReason).toBeUndefined();
    expect(a.compose).toHaveBeenCalledOnce();
    expect(a.compose).toHaveBeenCalledWith(ITEM, { draft: DRAFT, reasons: expect.arrayContaining(['voice scored 3/5: It reads like a wire report.']) });
    expect([a.result.writingRetries, a.result.writingRetryPassed]).toEqual([1, 1]);
  });

  it('holds with the first reason when the extra draft fails too', async () => {
    const a = args({ compose: vi.fn(async () => held('writing_quality:non_repetition', FLAT)) });
    expect(await retryWritingHold(a)).toBe(a.first);
    expect(a.compose).toHaveBeenCalledOnce();
    expect([a.result.writingRetries, a.result.writingRetryPassed]).toEqual([1, 0]);
    expect(lines().filter((line) => line.includes('writing_hold'))).toHaveLength(2);
  });

  it.each([undefined, 'writer_deferred', 'judge_deferred', 'not_notable:judge', 'daily_tier2_cap', 'missing_image'])('leaves %s alone', async (hold) => {
    const a = args({ first: held(hold, FLAT) });
    expect(await retryWritingHold(a)).toBe(a.first);
    expect(a.compose).not.toHaveBeenCalled();
    expect(a.result.writingRetries).toBe(0);
  });

  it('replaces a headline the judge rejected, and writes afresh for it', async () => {
    const a = args({ first: held('writing_quality:grounding', BAD_HEADLINE) });
    await retryWritingHold(a);
    expect(a.correct).toHaveBeenCalledWith(a.writer, { headline: ITEM.headline, reason: HEADLINE_REASON, facts: FACTS });
    expect(a.compose).toHaveBeenCalledWith({ ...ITEM, headline: 'Taylor ranks third globally' }, { reasons: [expect.stringContaining(HEADLINE_REASON)] });
  });

  it.each([
    ['no corrected headline', { correct: vi.fn(async () => undefined) }],
    ['a headline that fails the importance gate', { stillImportant: vi.fn(async () => false) }],
  ])('keeps the hold without a writer call for %s', async (_name, over) => {
    const a = args({ first: held('writing_quality:grounding', BAD_HEADLINE), ...over });
    expect(await retryWritingHold(a)).toBe(a.first);
    expect(a.compose).not.toHaveBeenCalled();
  });

  it.each(['compose', 'correct', 'stillImportant'] as const)('keeps the first result when %s throws', async (step) => {
    const a = args({ first: held('writing_quality:grounding', BAD_HEADLINE), [step]: vi.fn(async () => { throw new Error('Claude writer returned invalid output'); }) });
    expect(await retryWritingHold(a)).toBe(a.first);
    expect([a.result.writingRetries, a.result.writingRetryPassed]).toEqual([1, 0]);
  });

  it('logs scores, reasons and an excerpt of a rejected draft', async () => {
    await retryWritingHold(args({ first: held('writing_quality:voice', { ...FLAT, lead: 'x'.repeat(390) }) }));
    expect(lines()[0]).toMatch(/^news-worker: writing_hold story=s1 try=first reason=writing_quality:voice scores=\{"voice":3,.*\} gate=ok why="voice: It reads like a wire report\." lead="x{200}"$/);
  });

  it.each([
    ['the body', { first: held('writing_quality:voice', { ...FLAT, body: 'A source says Taylor is pregnant.' }) }],
    ['the judge reason', { first: held('writing_quality:voice', { ...FLAT, judgeReasons: why({ voice: 'Says Taylor is pregnant.' }) }) }],
    ['a tag', { item: { ...ITEM, tags: ['Taylor is pregnant'] } }],
    ['an entity', { item: { ...ITEM, entities: ['Taylor is pregnant'] } }],
    ['a fact', { item: { ...ITEM, facts: [{ ...FACTS[0]!, claim: 'Taylor is pregnant.' }] } }],
    ['a gate reason', { first: held('writing_quality:headline_lead_overlap', { ...FLAT, gateReasons: ['headline_lead_overlap', 'ref Taylor is pregnant is not a provided fact or context id', 'attribution_unknown_outlet: Taylor is pregnant'] }) }],
  ])('withholds all text when %s trips the redline screen', async (_name, over) => {
    await retryWritingHold(args(over));
    expect(lines()[0]).toContain('text=withheld');
    expect(lines().join('\n')).not.toMatch(/pregnant|wire report/);
  });

  it('withholds all text that rests on a refused outlet, and prints text that names an accepted one', async () => {
    await retryWritingHold(args({ first: held('writing_quality:voice', { ...FLAT, lead: 'A rep confirmed the news to Page Six.' }) }));
    expect(lines()[0]).toContain('text=withheld');
    expect(lines().join('\n')).not.toContain('Page Six');
    await retryWritingHold(args({ first: held('writing_quality:voice', { ...FLAT, lead: 'A rep confirmed the news to Variety.' }) }));
    expect(lines().join('\n')).toContain('confirmed the news to Variety');
  });

  it('prints only rule codes when text is withheld, and never an error message', async () => {
    const trace = { ...FLAT, gateReasons: ['headline_lead_overlap', 'ref Taylor is pregnant is not a provided id', 'process_text:the material speaks'] };
    await retryWritingHold(args({ first: held('writing_quality:headline_lead_overlap', trace), compose: vi.fn(async () => { throw new Error('quoted: Taylor is pregnant'); }) }));
    expect(lines()[0]).toContain('gate=headline_lead_overlap,invalid_draft,process_text text=withheld');
    expect(lines()[1]).toBe('news-worker: writing_retry story=s1 from=writing_quality:headline_lead_overlap outcome=error:Error');
  });
});
