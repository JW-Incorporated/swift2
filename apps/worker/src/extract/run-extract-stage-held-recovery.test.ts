import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AWARD_FACTS, DRESS, LEAD, PASS, TIER, day, expectUntouched, fact, fakeDb, held, merge, mocks, runExtractStage, setUp, visible,
} from './held-recovery.test-helpers';

describe('runExtractStage: a stronger story matched to a held item', () => {
  let logged: () => string[];
  beforeEach(() => { logged = setUp(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  const judgedBy = (recoveries: number, model = 'm') => ({ tier: 3, reason: 'r', model, at: 'x', recoveries });

  it('publishes the award story on its own evidence and points the dress row at it', async () => {
    const result = await runExtractStage(fakeDb());
    expect(result.errors).toEqual([]);
    expect(visible()).toHaveLength(1);
    expect(visible()[0]).toMatchObject({
      headline: 'Taylor presents Randy Newman with a lifetime achievement award', summary: LEAD, observed_on: day(0),
      significance_verdict: { tier: 2, recoveries: 0 }, facts: AWARD_FACTS,
    });
    expect((visible()[0]!.sources as { name: string }[]).map((source) => source.name)).toEqual(['Variety']);
    expect(held()).toMatchObject({ redline_ok: false, quality_hold_reason: 'not_notable:sighting_no_event', merged_into: visible()[0]!.id });
    expect([result.heldRecovered, result.extracted, result.dedupeMerged]).toEqual([1, 1, 0]);
    expect(logged()[0]).toContain('action=stand_alone story=story-1 held=dress from=not_notable:sighting_no_event tier=2');
    expect(logged()[1]).toContain('action=published held=dress');
  });

  it('never shows the held row to the judge, the writer or the card', async () => {
    Object.assign(held(), {
      facts: [{ id: 'f1', claim: 'An insider claims Taylor snubbed a guest at the dinner.', attribution: 'Page Six', confidence: 'rumor' }],
      sources: [{ name: 'Page Six', url: 'https://pagesix.com/a', tier: 'unverified' }, { name: 'TMZ', url: 'https://tmz.com/a', tier: 'unverified' }],
      entities: ['Insider'], tags: ['drama'],
    });
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
    const seen = JSON.stringify([mocks.judgeSignificance.mock.calls.map((call) => call[1]), mocks.write.mock.calls.map((call) => call[1]), visible()]);
    expect(seen).not.toMatch(/insider|snubbed|page ?six|tmz|drama|Prada bib dress to the dinner/i);
  });

  it.each([
    ['facts', { facts: [fact('f1', 'A source says Taylor is pregnant and hid it at the dinner.')] }],
    ['fact, said by a refused outlet,', { facts: [fact('f0', 'Taylor wore a bib dress.'), { ...fact('f1', 'A source says Taylor is pregnant.'), attribution: 'Page Six' }] }],
    ['headline', { headline: 'Taylor wears loose dress amid pregnancy rumors' }],
    ['tags', { tags: ['pregnancy rumors'] }],
  ])('keeps a held row whose %s hit a redline the stored reason hides', async (_name, over) => {
    Object.assign(held(), over);
    const before = { ...held() };
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(result.heldRecoveryKept).toEqual({ redline: 1 });
    expect(mocks.rows).toHaveLength(1);
    expectUntouched(before);
  });

  it('screens a fact as extraction does, so a track list reveal is not lost here', async () => {
    mocks.item = { ...mocks.item, facts: [...AWARD_FACTS, fact('f3', 'Taylor posted a video revealing the track list of her new album.')] };
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
  });

  it.each([
    ['the judge says no', 'writing_quality:voice', 0, 'not_notable_judge'],
    ['the judge says no to an importance hold', 'not_notable:sighting_no_event', 0, 'not_notable_judge'],
    ['the event is old', 'writing_quality:voice', 10, 'old_event'],
  ])('leaves the held row alone when %s (%s)', async (_name, reason, age, why) => {
    mocks.judgeSignificance.mockResolvedValue(TIER(3));
    Object.assign(held(), { quality_hold_reason: reason, observed_on: day(age) });
    const before = { ...held() };
    const result = await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expectUntouched(before);
    expect(mocks.write).not.toHaveBeenCalled();
    expect([result.heldRecoveryKept, result.mergeReleased]).toEqual([{ [why]: 1 }, 0]);
    expect(mocks.storyPatches.find((patch) => patch.extract_outcome)).toMatchObject({ extract_outcome: 'merged', extract_detail: `held_kept:${why}`, merged_into_item: 'dress' });
    expect(mocks.storyPatches.some((patch) => patch.extracted_at)).toBe(true);
  });

  it('a lucky tier 2 that fails the writing gate leaves nothing a later weak story could release', async () => {
    const before = { ...held() };
    mocks.judgeWriting.mockResolvedValue({ ...PASS, pass: false, scores: { ...PASS.scores, voice: 2 } });
    const first = await runExtractStage(fakeDb());
    expect(first.heldRecoveryKept).toEqual({ 'writing_quality:voice': 1 });
    expect(mocks.rows).toHaveLength(1);
    mocks.judgeWriting.mockResolvedValue(PASS);
    mocks.judgeSignificance.mockResolvedValue(TIER(3));
    mocks.item = { ...mocks.item, category: 'fashion', headline: 'Taylor wears a Prada minidress and a new hairstyle', facts: [fact('f1', 'Her hair was styled in a bob.')] };
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    const second = await runExtractStage(fakeDb());
    expect([mocks.rows.length, second.mergeReleased]).toEqual([1, 0]);
    expectUntouched(before);
  });

  it.each([
    ['retracted', { retracted_at: '2026-12-11T00:00:00Z', quality_hold_reason: null }],
    ['retired', { quality_hold_reason: 'retired_not_notable' }],
    ['redlined', { quality_hold_reason: 'redline_failed' }],
    ['capped', { quality_hold_reason: 'daily_tier2_cap' }],
    ['held with redline text', { quality_hold_reason: 'not_notable:judge', tags: ['pregnancy rumors'] }],
  ])('does not publish an event that was %s in another row', async (_name, over) => {
    mocks.rows.push({ ...DRESS, id: 'other', headline: mocks.item.headline, facts: AWARD_FACTS, observed_on: day(0), ...over });
    const before = { ...held() };
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress'))
      .mockImplementation(async (_u: unknown, rows: { id: string }[]) => (rows.some((row) => row.id === 'other') ? merge('other') : { action: 'publish' }));
    const result = await runExtractStage(fakeDb());
    expect(result.heldRecoveryKept).toEqual({ blocked_event: 1 });
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expectUntouched(before);
  });

  it('stops asking the model after it rejected an event twice, however many reports arrive', async () => {
    mocks.judgeSignificance.mockResolvedValueOnce(TIER(3)).mockResolvedValueOnce(TIER(3)).mockResolvedValue(TIER(2));
    for (let i = 0; i < 8; i++) {
      mocks.story = { id: `s${i}`, canonical_title: 'x', summary: '' };
      mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
      await runExtractStage(fakeDb());
    }
    expect(mocks.judgeSignificance).toHaveBeenCalledTimes(2);
    expect(held().significance_verdict).toMatchObject({ model: 'rules', recoveries: 2 });
    expect(visible()).toEqual([]);
  });

  it.each([
    ['the model rejected the held item itself and one more report', judgedBy(1), 'rejected_twice'],
    ['nothing says who judged it', null, 'no_stored_verdict'],
  ])('asks no judge when %s', async (_name, verdict, why) => {
    held().significance_verdict = verdict;
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(result.heldRecoveryKept).toEqual({ [why]: 1 });
  });

  describe('an item that passed importance and was held only for its wording', () => {
    const report = async (id: string, over: object = {}) => {
      mocks.story = { id, canonical_title: 'x', summary: '', ...over };
      mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
      return runExtractStage(fakeDb());
    };
    const passed = (tier: 1 | 2) => Object.assign(held(), { quality_hold_reason: 'writing_quality:voice', significance_verdict: { tier, reason: 'r', model: 'm', at: 'x' } });

    it('publishes the good report that follows one that failed writing', async () => {
      passed(2);
      mocks.judgeWriting.mockResolvedValue({ ...PASS, pass: false, scores: { ...PASS.scores, voice: 2 } });
      expect((await report('r1')).heldRecoveryKept).toEqual({ 'writing_quality:voice': 1 });
      mocks.judgeWriting.mockResolvedValue(PASS);
      await report('r2');
      expect(visible()).toHaveLength(1);
    });

    it('publishes tier 1 news on a day when the tier 2 cap is full', async () => {
      passed(1);
      mocks.tier2Today.count = 4;
      mocks.judgeSignificance.mockResolvedValue(TIER(1));
      await report('r1');
      expect(visible()).toHaveLength(1);
    });

    it('publishes on the next cycle when the writer was out after the judge passed', async () => {
      passed(2);
      mocks.write.mockResolvedValueOnce({ status: 'deferred', reason: 'limit' });
      await report('r1');
      expect([visible().length, mocks.attempts.mock.calls.length]).toEqual([0, 1]);
      await report('r1', { v2_attempts: 1 });
      expect(visible()).toHaveLength(1);
    });

    it('is not itself a rejection: one weak report does not shut the event out', async () => {
      passed(2);
      mocks.judgeSignificance.mockResolvedValueOnce(TIER(3));
      await report('r1');
      expect(held().significance_verdict).toMatchObject({ recoveries: 1 });
      await report('r2');
      expect(visible()).toHaveLength(1);
    });

    it('counts a writer error as an attempt, so the story is not judged every cycle without end', async () => {
      passed(2);
      mocks.write.mockRejectedValue(new Error('Claude writer returned invalid output'));
      const result = await report('r1', { v2_attempts: 1 });
      expect(result.errors).toEqual([expect.stringContaining('extract failed for story r1')]);
      expect(mocks.attempts).toHaveBeenCalledExactlyOnceWith(expect.anything(), result, 'r1', 1, 'recovery_failed');
    });
  });

  it('carries the rejections onto the row that replaces the held one', async () => {
    held().significance_verdict = judgedBy(0);
    await runExtractStage(fakeDb());
    expect(visible()[0]!.significance_verdict).toMatchObject({ tier: 2, model: 'm', recoveries: 1 });
  });

  it('applies the importance rules to the new story too, at no judgement', async () => {
    mocks.item = { ...mocks.item, category: 'fashion', headline: 'Taylor wears a Prada minidress and a new hairstyle' };
    const before = { ...held() };
    await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(held()).toEqual(before);
  });

  it.each([
    ['visible', { redline_ok: true, quality_hold_reason: null }],
    ['waiting for a picture', { quality_hold_reason: 'missing_image' }],
  ])('merges into an item about the event that is %s, at no judgement', async (_name, over) => {
    mocks.rows.push({ ...DRESS, id: 'live', headline: 'Randy Newman gets an award from Taylor', observed_on: day(0), ...over });
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue(merge('live'));
    const result = await runExtractStage(fakeDb());
    expect(mocks.gate.mock.calls[1]![1].map((row: { id: string }) => row.id)).toEqual(['live']);
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(mocks.rows).toHaveLength(2);
    expect(visible().map((row) => row.id)).toEqual(['live']);
    expect([result.heldRecoveryRedirected, result.dedupeMerged, result.heldRecovered]).toEqual([1, 1, 0]);
  });

  it('publishes one row, not two, when folding failed and the next report arrives', async () => {
    const db = fakeDb();
    const from = db.from.bind(db);
    (db as unknown as { from: unknown }).from = (name: string) => {
      const query = from(name) as unknown as Record<string, (patch: Record<string, unknown>) => unknown>;
      const update = query.update!;
      query.update = (patch) => { if (patch.merged_into) throw new Error('boom'); return update(patch); };
      return query;
    };
    const crashed = await runExtractStage(db);
    expect(crashed.errors).toEqual([expect.stringContaining('could not fold dress')]);
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress'))
      .mockImplementation(async (_u: unknown, rows: { id: string }[]) => (rows.length ? merge(rows[0]!.id) : { action: 'publish' }));
    mocks.story = { id: 's2', canonical_title: 'x', summary: '' };
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
  });
});
