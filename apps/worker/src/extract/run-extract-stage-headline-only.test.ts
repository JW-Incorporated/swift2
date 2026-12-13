import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEADLINE_ONLY_HOLD, withoutHeadlineFacts } from './facts';
import { AWARD_FACTS, expectUntouched, fact, fakeDb, held, mocks, runExtractStage, setUp, visible } from './held-recovery.test-helpers';

const HEADLINE_FACT = fact('f1', 'A report headline states that Taylor Swift honored Randy Newman with a Society of Composers & Lyricists award.');
const extracted = () => mocks.storyPatches.some((patch) => patch.extracted_at);

describe('runExtractStage: a story with nothing behind it but a headline', () => {
  beforeEach(() => { setUp(); mocks.gate.mockReset().mockResolvedValue({ action: 'publish' }); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('is held with its own reason before any model call, and leaves no row to block the event', async () => {
    mocks.item = { ...mocks.item, facts: [HEADLINE_FACT] };
    const result = await runExtractStage(fakeDb());
    for (const model of [mocks.gate, mocks.judgeSignificance, mocks.write, mocks.judgeWriting]) expect(model).not.toHaveBeenCalled();
    expect(mocks.rows).toHaveLength(1);
    expect(result.heldPassReasons).toEqual({ [HEADLINE_ONLY_HOLD]: 1 });
    expect(mocks.storyPatches).toContainEqual(expect.objectContaining({ extract_outcome: 'held', extract_detail: HEADLINE_ONLY_HOLD }));
    expect(extracted()).toBe(true);
  });

  it.each([
    ['as the same story, queued again when a source joined it', 'story-1'],
    ['as a new story', 'story-2'],
  ])('publishes once a real report arrives %s', async (_name, id) => {
    mocks.item = { ...mocks.item, facts: [HEADLINE_FACT] };
    await runExtractStage(fakeDb());
    expect(visible()).toEqual([]);
    mocks.story = { ...mocks.story, id };
    mocks.item = { ...mocks.item, facts: [HEADLINE_FACT, ...AWARD_FACTS.map((f, i) => ({ ...f, id: `f${i + 2}` }))] };
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
    expect(visible()[0]).toMatchObject({ story_id: id });
  });

  it('goes on with one real fact, and drops the headline fact before the judge, the writer and the card', async () => {
    mocks.item = { ...mocks.item, facts: [HEADLINE_FACT, { ...AWARD_FACTS[0]!, id: 'f2' }] };
    mocks.write.mockReset().mockResolvedValue({ status: 'deferred', reason: 'stop here' });
    await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).toHaveBeenCalledOnce();
    expect(mocks.write.mock.calls[0]![1].facts).toEqual([{ ...AWARD_FACTS[0]!, id: 'f2' }]);
    expect(JSON.stringify([...mocks.judgeSignificance.mock.calls, ...mocks.gate.mock.calls])).not.toContain('report headline states');
  });

  it('is held when the headline rests on the headline fact and the real fact is about something else', async () => {
    mocks.item = {
      ...mocks.item,
      headline: 'Taylor honored Randy Newman with an award',
      facts: [HEADLINE_FACT, fact('f2', 'Taylor released The Life of a Showgirl on October 3, 2025.')],
    };
    const result = await runExtractStage(fakeDb());
    for (const model of [mocks.gate, mocks.judgeSignificance, mocks.write, mocks.judgeWriting]) expect(model).not.toHaveBeenCalled();
    expect(result.heldPassReasons).toEqual({ [HEADLINE_ONLY_HOLD]: 1 });
  });

  it('never merges into a held or live item about the event', async () => {
    const before = { ...held() };
    mocks.gate.mockReset().mockResolvedValue({ action: 'merge', candidateId: 'dress' });
    mocks.item = { ...mocks.item, facts: [HEADLINE_FACT] };
    await runExtractStage(fakeDb());
    expectUntouched(before);
  });
});

describe('withoutHeadlineFacts', () => {
  it.each([
    'A headline states that Taylor released a new song titled "Carolina".',
    'A headline reports that Taylor Swift has announced plans for a 2028 world tour.',
    "Taylor attended the Academy and Chanel Women's Luncheon, according to WWD's headline.",
    'Taylor attended a Kansas City Chiefs game in Los Angeles, according to a headline from outlets covering the story.',
    'A Yahoo headline reports that Taylor gave her approval to Cleveland during the national TV appearance.',
  ])('drops: %s', (claim) => expect(withoutHeadlineFacts([{ claim }])).toEqual([]));

  it.each([
    'The article says Taylor married Travis Kelce at Madison Square Garden in early July.',
    'The coverage describes the Eras Tour as grossing $2 billion.',
    'Taylor will headline the festival, organizers said.',
    'Taylor made headlines when she walked the red carpet.',
    'Taylor said the headline about her tour was false.',
    'Taylor said the headline stated the wrong date.',
    'Taylor told Roberts a headline says little about a life.',
    'Billboard reports that the single debuted at No. 1.',
  ])('keeps: %s', (claim) => expect(withoutHeadlineFacts([{ claim }])).toHaveLength(1));
});
