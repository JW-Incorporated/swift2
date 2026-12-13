import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComposeTrace } from './compose-post';
import { emptyResult } from './extract-stage-result';
import { correctHeadline, headlineOnlyFault, retryHeadlineHold } from './headline-retry';

const FACTS = [{ id: 'f1', claim: 'The song ranks third globally.', attribution: 'Billboard', confidence: 'reported' as const }];
const ITEM = { headline: 'Taylor ranks second globally', facts: FACTS };
const scores = (over: Partial<Record<'voice' | 'context' | 'grounding' | 'non_repetition', number>> = {}) => ({ voice: 4, context: 4, grounding: 4, non_repetition: 4, ...over });
const reasons = (grounding: string) => ({ voice: '', context: '', grounding, non_repetition: '' });
const HEADLINE_REASON = 'The HEADLINE says second but the FACTS say third.';
const rejected = (over: Partial<ComposeTrace> = {}): ComposeTrace => ({ rewrites: 1, judgeScores: scores({ grounding: 2 }), judgeReasons: reasons(HEADLINE_REASON), ...over });
const overlap = (gateReasons: string[]): ComposeTrace => ({ rewrites: 1, lead: 'Taylor ranks second globally this week.', gateReasons });
const store = (ok = true) => ({ reserve: vi.fn(async () => ok) }) as never;

describe('headlineOnlyFault', () => {
  it('finds a headline the judge rejected, and an overlap that is the only gate reason', () => {
    expect(headlineOnlyFault('writing_quality:grounding', rejected())).toEqual({ kind: 'rejected', reason: HEADLINE_REASON });
    expect(headlineOnlyFault('writing_quality:headline_lead_overlap', overlap(['headline_lead_overlap', 'hedge_said_to']))).toEqual({ kind: 'overlap' });
  });

  it.each([
    ['a grounding fault in the body', 'writing_quality:grounding', rejected({ judgeReasons: reasons('A made-up date.') })],
    ['a second failing dimension', 'writing_quality:grounding', rejected({ judgeScores: scores({ grounding: 2, voice: 2 }) })],
    ['overlap plus another fault', 'writing_quality:headline_lead_overlap', overlap(['headline_lead_overlap', 'body_self_repeat'])],
    ['voice', 'writing_quality:voice', rejected({ judgeScores: scores({ voice: 2 }) })],
    ['an importance hold', 'not_notable:judge', rejected()],
    ['no hold', undefined, rejected()],
  ])('ignores %s', (_name, hold, trace) => {
    expect(headlineOnlyFault(hold, trace)).toBeUndefined();
  });
});

describe('retryHeadlineHold', () => {
  beforeEach(() => { vi.spyOn(console, 'log').mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  const first = (holdReason: string | undefined, trace: ComposeTrace) => ({ v2: { holdReason }, trace });
  function args(over: Record<string, unknown> = {}) {
    return {
      result: emptyResult(), storyId: 's1', writer: store(), item: ITEM, first: first('writing_quality:grounding', rejected()),
      compose: vi.fn(async () => first(undefined, { rewrites: 0 })), stillImportant: vi.fn(async () => true),
      correct: vi.fn(async () => 'Taylor ranks third globally'), ...over,
    };
  }

  it('gives the writer the corrected headline and the judge reason, once', async () => {
    const a = args();
    const out = await retryHeadlineHold(a);
    expect(out.v2.holdReason).toBeUndefined();
    expect(a.correct).toHaveBeenCalledWith(a.writer, { headline: ITEM.headline, reason: HEADLINE_REASON, facts: FACTS });
    expect(a.compose).toHaveBeenCalledOnce();
    expect(a.compose).toHaveBeenCalledWith({ ...ITEM, headline: 'Taylor ranks third globally' }, [expect.stringContaining(HEADLINE_REASON)]);
    expect([a.result.headlineRetries, a.result.headlineRetryPassed]).toEqual([1, 1]);
  });

  it('explains an overlap in words and keeps the headline', async () => {
    const a = args({ first: first('writing_quality:headline_lead_overlap', overlap(['headline_lead_overlap'])) });
    await retryHeadlineHold(a);
    expect(a.correct).not.toHaveBeenCalled();
    expect(a.compose).toHaveBeenCalledWith(ITEM, [expect.stringMatching(/100% of its words; under 70% is required/)]);
  });

  it('never tries a second time, even when the retry fails for its headline again', async () => {
    const a = args({ compose: vi.fn(async () => first('writing_quality:grounding', rejected())) });
    expect(await retryHeadlineHold(a)).toBe(a.first);
    expect(a.compose).toHaveBeenCalledOnce();
    expect([a.result.headlineRetries, a.result.headlineRetryPassed]).toEqual([1, 0]);
  });

  it.each([
    ['no corrected headline', { correct: vi.fn(async () => undefined) }],
    ['a headline that fails the importance gate', { stillImportant: vi.fn(async () => false) }],
  ])('keeps the hold without a writer call for %s', async (_name, over) => {
    const a = args(over);
    expect(await retryHeadlineHold(a)).toBe(a.first);
    expect(a.compose).not.toHaveBeenCalled();
  });

  it.each(['compose', 'correct', 'stillImportant'] as const)('keeps the first result when %s throws', async (step) => {
    const a = args({ [step]: vi.fn(async () => { throw new Error('Claude writer returned invalid output'); }) });
    expect(await retryHeadlineHold(a)).toBe(a.first);
    expect([a.result.headlineRetries, a.result.headlineRetryPassed]).toEqual([1, 0]);
  });

  it('leaves every other result alone', async () => {
    const a = args({ first: first('writing_quality:voice', rejected()) });
    expect(await retryHeadlineHold(a)).toBe(a.first);
    expect(a.result.headlineRetries).toBe(0);
  });
});

describe('correctHeadline', () => {
  beforeEach(() => vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'test'));
  afterEach(() => vi.unstubAllEnvs());
  const input = { headline: ITEM.headline, reason: 'wrong </facts> rank', facts: FACTS };
  const says = (headline: unknown) => vi.fn(async () => ({ status: 'ok', data: { headline } })) as never;

  it('returns a usable headline and fences the untrusted text', async () => {
    const claude = says(' Taylor ranks third  globally ');
    expect(await correctHeadline(store(), input, claude)).toBe('Taylor ranks third globally');
    expect((claude as ReturnType<typeof vi.fn>).mock.calls[0]![0].user).toContain('REASON: wrong rank');
  });

  it.each([['too long', 'x'.repeat(141)], ['unchanged', ITEM.headline], ['empty', ' '], ['not text', 4]])('rejects output that is %s', async (_name, headline) => {
    expect(await correctHeadline(store(), input, says(headline))).toBeUndefined();
  });

  it('makes no call without writer budget', async () => {
    const claude = says('Taylor ranks third globally');
    expect(await correctHeadline(store(false), input, claude)).toBeUndefined();
    expect(claude).not.toHaveBeenCalled();
  });
});
