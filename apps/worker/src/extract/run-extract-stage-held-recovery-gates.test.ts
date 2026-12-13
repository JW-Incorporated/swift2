import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LEAD, day, draft, expectUntouched, fact, fakeDb, held, merge, mocks, runExtractStage, setUp, visible,
} from './held-recovery.test-helpers';

describe('runExtractStage: a story recovered from a held match still meets every gate', () => {
  beforeEach(() => { setUp(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('holds when the duplicate check cannot answer, rather than risk a duplicate', async () => {
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'hold', reason: 'dedupe-gate unavailable' });
    const result = await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expect(result.dedupeHeld).toBe(1);
  });

  it('never publishes a new report about an old event, and keeps the new story its own date', async () => {
    mocks.item = { ...mocks.item, observedOn: day(30) };
    expect((await runExtractStage(fakeDb())).heldRecoveryKept).toEqual({ old_event: 1 });
    expect(visible()).toEqual([]);

    mocks.item = { ...mocks.item, observedOn: day(0) };
    held().observed_on = day(2);
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    await runExtractStage(fakeDb());
    expect(visible()[0]).toMatchObject({ observed_on: day(0) });
  });

  it.each(['daily_tier2_cap', 'retired_below_floor', 'redline_failed', 'missing_image', 'below_tier_floor', null])('leaves a %s hold to the ordinary merge', async (reason) => {
    held().quality_hold_reason = reason;
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect([result.dedupeMerged, result.heldRecoveryKept]).toEqual([1, {}]);
  });

  it('never replaces a retracted row', async () => {
    Object.assign(held(), { retracted_at: '2026-12-01T00:00:00Z' });
    await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expect(visible()).toEqual([]);
  });

  it.each([
    ['a rule', 'rules'],
    ['the model', 'm'],
  ])('reports capped on a full day do not use up the event: held by %s, a report the next day publishes', async (_name, model) => {
    held().significance_verdict = { tier: 3, reason: 'r', model, at: 'x' };
    const before = { ...held() };
    mocks.tier2Today.count = 4;
    for (let report = 0; report < 3; report++) {
      mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
      expect((await runExtractStage(fakeDb())).heldRecoveryKept).toEqual({ daily_tier2_cap: 1 });
    }
    expect(mocks.rows).toHaveLength(1);
    expectUntouched(before);
    mocks.tier2Today.count = 0;
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
    expect(mocks.judgeSignificance).toHaveBeenCalledTimes(4);
  });

  it('still obeys the image gate, and does not borrow the held picture', async () => {
    mocks.image.url = undefined;
    await runExtractStage(fakeDb());
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'missing_image', image_url: null });
    expect(held().merged_into).toBeNull();
  });

  it('still obeys the redline screen', async () => {
    mocks.item = { ...mocks.item, tags: ['pregnancy rumors'] };
    expect((await runExtractStage(fakeDb())).heldRecoveryKept).toEqual({ redline: 1 });
    expect(visible()).toEqual([]);
  });

  it('ignores a redline in the first draft, which the writer replaces (the Carly Simon tribute, 2026-12-11)', async () => {
    mocks.item = { ...mocks.item, summary: "Simon also spoke about her Parkinson's diagnosis.", detail: "Simon's diagnosis came up again." };
    await runExtractStage(fakeDb());
    expect(visible()).toHaveLength(1);
    expect(JSON.stringify(visible())).not.toMatch(/diagnosis/);
  });

  it.each([['headline', { headline: 'Taylor presents an award amid pregnancy rumors' }], ['entities', { entities: ['Gaylor'] }], ['facts', { facts: [fact('f1', 'A source says Taylor is pregnant.')] }]])(
    'refuses a new story whose %s hit a redline, before the judge', async (_name, over) => {
      mocks.item = { ...mocks.item, ...over };
      expect((await runExtractStage(fakeDb())).heldRecoveryKept).toEqual({ redline: 1 });
      expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    });

  it('screens the text the writer returns, and leaves the held row alone when it hits', async () => {
    mocks.write.mockReset().mockResolvedValue(draft(LEAD.replace('a full-circle night', 'a night about her diagnosis and a full-circle moment')));
    await runExtractStage(fakeDb());
    expect(visible()).toEqual([]);
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'redline_failed' });
    expect(held().merged_into).toBeNull();
  });

  it('waits when the judge is out, and gives up on the last attempt', async () => {
    mocks.judgeSignificance.mockResolvedValue({ status: 'deferred', reason: 'no_token' });
    const before = { ...held() };
    await runExtractStage(fakeDb());
    expect(mocks.attempts).toHaveBeenCalledOnce();
    expect(mocks.storyPatches.some((patch) => patch.extracted_at)).toBe(false);

    mocks.story = { ...mocks.story, v2_attempts: 2 };
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    expect((await runExtractStage(fakeDb())).heldRecoveryKept).toEqual({ judge_unavailable: 1 });
    expect(held()).toEqual(before);
  });

  describe('a draft held only for its headline', () => {
    const REPEATS = 'Taylor presents Randy Newman with a lifetime achievement award at a dinner in Los Angeles this week, and the room was on its feet. She has named him as an influence before, so watching her give him the prize is a full-circle night for anyone who loves a good lyric.';
    beforeEach(() => { mocks.gate.mockReset().mockResolvedValue({ action: 'publish' }); });

    it('gets one more draft, told what the fault was, and publishes', async () => {
      mocks.write.mockReset().mockResolvedValueOnce(draft(REPEATS)).mockResolvedValueOnce(draft(REPEATS)).mockResolvedValue(draft());
      const result = await runExtractStage(fakeDb());
      expect(mocks.write).toHaveBeenCalledTimes(3);
      expect(mocks.write.mock.calls[2]![1].rewriteReasons).toEqual([expect.stringContaining("repeats the headline's words")]);
      expect(visible()[0]).toMatchObject({ summary: LEAD });
      expect([result.headlineRetries, result.headlineRetryPassed, result.extracted]).toEqual([1, 1, 1]);
    });

    it('stays held after that one draft and is not tried again', async () => {
      mocks.write.mockReset().mockResolvedValue(draft(REPEATS));
      const result = await runExtractStage(fakeDb());
      expect(mocks.write).toHaveBeenCalledTimes(3);
      expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'writing_quality:headline_lead_overlap' });
      expect(result.headlineRetryPassed).toBe(0);
      expect(mocks.attempts).not.toHaveBeenCalled();
      expect(mocks.storyPatches.some((patch) => patch.extracted_at)).toBe(true);
    });
  });

  it('settles the story when the retried writer call throws', async () => {
    mocks.gate.mockReset().mockResolvedValue({ action: 'publish' });
    const repeats = 'Taylor presents Randy Newman with a lifetime achievement award at a dinner in Los Angeles this week, and the room was on its feet. She has named him as an influence before, so watching her give him the prize is a full-circle night for anyone who loves a good lyric.';
    mocks.write.mockReset().mockResolvedValueOnce(draft(repeats)).mockResolvedValueOnce(draft(repeats)).mockRejectedValue(new Error('Claude writer returned invalid output'));
    const result = await runExtractStage(fakeDb());
    expect(result.errors).toEqual([]);
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'writing_quality:headline_lead_overlap' });
    expect(mocks.storyPatches.some((patch) => patch.extracted_at)).toBe(true);
  });

  it('does nothing unless the importance gate is on', async () => {
    vi.stubEnv('NEWS_SIGNIFICANCE', 'shadow');
    await runExtractStage(fakeDb());
    expect(mocks.gate).toHaveBeenCalledOnce();
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
  });
  it.each(['Variety first', 'People first'])('two reports of it in one cycle make one row, through the real duplicate check (%s)', async (order) => {
    const { evaluateSameEventGate } = await vi.importActual<typeof import('./dedupe-gate')>('./dedupe-gate');
    const offered: string[][] = [];
    // An honest judge: prefers the award row when it is offered, else the dress row.
    const claude = vi.fn(async ({ user }: { user: string }) => {
      const ids = [...user.matchAll(/^- id: (\S+)/gm)].map((match) => match[1]!);
      offered.push(ids);
      const id = ids.find((candidate) => candidate.startsWith('new')) ?? ids[0] ?? null;
      return { status: 'ok', data: { same_event: id !== null, match_id: id, adds_new_info: true, new_facts: ['x'] } };
    }) as never;
    mocks.gate.mockReset().mockImplementation((usage, rows, item, _claude, options) => evaluateSameEventGate(usage, rows, item, claude, options));
    const variety = { story: { id: 'v', canonical_title: 'V', summary: '' }, item: mocks.item, sources: mocks.sources };
    const people = {
      story: { id: 'p', canonical_title: 'P', summary: '' },
      item: { ...mocks.item, headline: 'Taylor presents Randy Newman with a music award', facts: [fact('f1', 'Taylor gave Randy Newman a music award on Wednesday night.'), fact('f2', 'Newman thanked her from the stage.')] },
      sources: [{ outletName: 'People', url: 'https://people.com/a', tier: 'established' }],
    };
    mocks.cycle.push(...(order === 'Variety first' ? [variety, people] : [people, variety]));
    const result = await runExtractStage(fakeDb());
    expect(result.errors).toEqual([]);
    expect(offered).toEqual([['dress'], ['new-1']]);
    expect(mocks.rows).toHaveLength(2);
    expect(visible().map((row) => row.id)).toEqual(['new-1']);
    expect((visible()[0]!.sources as { name: string }[]).map((source) => source.name).sort()).toEqual(['People', 'Variety']);
    expect(held()).toMatchObject({ redline_ok: false, merged_into: 'new-1' });
  });
});
