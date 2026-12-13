import type { SupabaseClient } from '@supabase/supabase-js';
import { splitSentences } from '@swift2/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  gate: vi.fn(),
  write: vi.fn(),
  judgeWriting: vi.fn(),
  judgeSignificance: vi.fn(),
  attempts: vi.fn(),
  item: {} as Record<string, unknown>,
  sources: [] as Record<string, unknown>[],
  rows: [] as Record<string, unknown>[],
  story: {} as Record<string, unknown>,
  storyPatches: [] as Record<string, unknown>[],
  tier2Today: { count: 0 },
  image: { url: undefined as string | undefined },
}));

vi.mock('./extract-stage-finish', () => ({ finishExtractStage: async () => undefined }));
vi.mock('./haiku-client', () => ({ extractWithLLM: async () => ({ kind: 'current_item', currentItem: mocks.item, redlineFlags: [] }) }));
vi.mock('./writer-client', () => ({ writePost: mocks.write }));
vi.mock('./judge-client', () => ({ judgeWriting: mocks.judgeWriting }));
vi.mock('./significance-client', () => ({ judgeSignificance: mocks.judgeSignificance }));
vi.mock('./context-loader', () => ({
  loadEraContext: async () => ({ eraName: 'Era', eraSummary: '', moments: [], crossLane: { moments: [], videos: [] } }),
  loadPriorItems: async () => [],
}));
vi.mock('./image-resolve', () => ({ resolveImageUrl: async () => mocks.image.url }));
vi.mock('./dedupe-gate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./dedupe-gate')>()),
  evaluateSameEventGate: mocks.gate,
}));
vi.mock('./v2-retry', () => ({
  V2_MAX_ATTEMPTS: 3,
  loadPendingStories: async () => ({ data: [mocks.story], error: null }),
  recordV2Attempt: mocks.attempts,
}));
vi.mock('./extract-stage-data', () => ({
  createCommentFetchState: () => ({}),
  loadRawItems: async () => [],
  loadClusterSources: async () => [],
  resolveClusterSources: async () => mocks.sources,
  loadCommentThreads: async () => [],
}));
vi.mock('../sources/fetch-article-text', () => ({ fetchTopArticleTexts: async () => [] }));
vi.mock('./project-current-item', () => ({ projectCurrentItemDoc: async () => undefined }));

import { runExtractStage } from './run-extract-stage';

const day = (ago: number): string => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const fact = (id: string, claim: string) => ({ id, claim, attribution: 'Variety', confidence: 'reported' });
const IMAGE = 'https://www.people.com/photo.jpg';
const FILLER = 'Pass A text that never ships on a visible row because the writer replaces it. '.repeat(6);

/** The real case: Variety's award story matched a held item about the dress she wore to the same dinner. */
const DRESS = {
  id: 'dress', era_id: 'tloas', headline: 'Taylor wears a bejeweled bib dress to a holiday party', summary: FILLER.slice(0, 200), detail: FILLER,
  category: 'fashion', facts: [fact('f1', 'Taylor wore a bejeweled Prada bib dress to the dinner.')],
  sources: [{ name: 'Vogue', url: 'https://vogue.com/a', tier: 'established' }], image_url: IMAGE, heat: 1, entities: [],
  redline_ok: false, quality_hold_reason: 'not_notable:sighting_no_event', retracted_at: null, merged_into: null, promoted_to: null,
};
const AWARD_FACTS = [
  fact('f1', 'Taylor presented Randy Newman with a lifetime achievement award in Los Angeles.'),
  fact('f2', 'The Society of Composers and Lyricists gave the award at its holiday dinner.'),
];

const LEAD =
  'Randy Newman collected a career honor at a songwriters dinner in Los Angeles this week, and Taylor was the one handing it over. She has named him as an influence before, so watching her give him the prize is a full-circle night for anyone who loves a good lyric.';
const BODY =
  'Taylor presented Randy Newman with a lifetime achievement award in Los Angeles. The Society of Composers and Lyricists handed out the honor during its annual holiday dinner. She arrived in a bejeweled Prada bib dress for the occasion. The room was full of people who write songs and scores for a living. Her part of the evening was to introduce him and put the prize in his hands. The group exists to speak for working composers and lyricists. Newman has written for films for decades and also records his own albums.\n\nThe dinner is a small industry night rather than a televised show. Its guests are mostly writers who rarely stand in front of a camera. Taylor was there as a presenter and not as a nominee. The award recognizes a whole career instead of one release. Nothing was announced about a collaboration between the two of them.';
const paragraphs = BODY.split('\n\n').map((p) => ({ sentences: splitSentences(p).map((text) => ({ text, refs: ['f1'] })) }));
const draft = (lead = LEAD) => ({ status: 'ok', draft: { lead, body: BODY, paragraphs, citations: [] } });
const PASS = { status: 'ok', pass: true, writingScore: 17, scores: { voice: 4, context: 4, grounding: 4, non_repetition: 5 }, reasons: { voice: '', context: '', grounding: '', non_repetition: '' } };
const TIER = (tier: 1 | 2 | 3) => ({ status: 'ok', tier, reason: 'r', model: 'm' });

/** In-memory current_item with the filters the stage uses, so the real candidate load, write, cap count and fold all run. */
function fakeDb(): SupabaseClient {
  const table = (name: string) => {
    const filters: ((row: Record<string, unknown>) => boolean)[] = [];
    let patch: Record<string, unknown> | undefined;
    let counting = false;
    const hits = () => mocks.rows.filter((row) => filters.every((f) => f(row)));
    const q: Record<string, unknown> = {};
    for (const m of ['gte', 'gt', 'order', 'limit', 'not', 'or', 'lt', 'overlaps']) q[m] = () => q;
    q.select = (_c: string, o?: { count?: string }) => { counting = Boolean(o?.count); return q; };
    q.update = (next: Record<string, unknown>) => { patch = next; if (name === 'news_story') mocks.storyPatches.push(next); return q; };
    q.insert = (row: Record<string, unknown>) => { const made = { id: `new-${mocks.rows.length}`, ...row }; mocks.rows.push(made); return { select: () => ({ single: async () => ({ data: made, error: null }) }) }; };
    q.eq = (c: string, v: unknown) => { if (!c.includes('->')) filters.push((row) => row[c] === v); return q; };
    q.is = (c: string, v: unknown) => { filters.push((row) => (row[c] ?? null) === v); return q; };
    q.single = async () => ({ data: hits()[0] ?? null, error: null });
    q.maybeSingle = q.single;
    q.then = (resolve: (r: unknown) => void) => {
      if (name !== 'current_item') return resolve({ data: [], error: null });
      if (counting) return resolve({ count: mocks.tier2Today.count, error: null });
      if (patch) { for (const row of hits()) Object.assign(row, patch); return resolve({ error: null }); }
      return resolve({ data: hits().map((row) => ({ ...row })), error: null });
    };
    return q;
  };
  return { from: table, rpc: async () => ({ error: null }) } as unknown as SupabaseClient;
}

const merge = (candidateId: string) => ({ action: 'merge', candidateId, needsRewrite: true, mergedFacts: [...DRESS.facts, ...AWARD_FACTS], mergedSources: mocks.sources });
const visible = () => mocks.rows.filter((row) => row.redline_ok === true && !row.merged_into);
const held = () => mocks.rows.find((row) => row.id === 'dress')!;

describe('runExtractStage: a stronger story matched to a held item', () => {
  let log: ReturnType<typeof vi.spyOn>;
  const logged = () => log.mock.calls.map((call: unknown[]) => String(call[0])).filter((line: string) => line.includes('held_recovery'));

  beforeEach(() => {
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'test');
    vi.stubEnv('NEWS_WRITER_V2', 'on');
    vi.stubEnv('NEWS_SIGNIFICANCE', 'on');
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mocks.rows = [{ ...DRESS, observed_on: day(0) }];
    mocks.item = {
      observedOn: day(0), category: 'award', tags: [], headline: 'Taylor presents Randy Newman with a lifetime achievement award',
      summary: FILLER.slice(0, 200), detail: FILLER, symbols: [], entities: [], statusHint: 'reported', facts: AWARD_FACTS,
    };
    mocks.sources = [{ outletName: 'Variety', url: 'https://variety.com/a', tier: 'established' }];
    mocks.story = { id: 'story-1', canonical_title: 'Award', summary: '' };
    mocks.storyPatches.length = 0;
    mocks.tier2Today.count = 0;
    mocks.image.url = IMAGE;
    mocks.attempts.mockReset();
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    mocks.write.mockReset().mockResolvedValue(draft());
    mocks.judgeWriting.mockReset().mockResolvedValue(PASS);
    mocks.judgeSignificance.mockReset().mockResolvedValue(TIER(2));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it('publishes the award story and folds the dress row into it, leaving one visible row', async () => {
    const result = await runExtractStage(fakeDb());
    expect(result.errors).toEqual([]);
    expect(visible()).toHaveLength(1);
    expect(visible()[0]).toMatchObject({
      headline: 'Taylor presents Randy Newman with a lifetime achievement award', summary: LEAD, observed_on: day(0),
      significance_verdict: { tier: 2 }, sources: [{ name: 'Variety' }, { name: 'Vogue' }],
    });
    expect(held()).toMatchObject({ redline_ok: false, quality_hold_reason: 'not_notable:sighting_no_event', merged_into: visible()[0]!.id });
    expect([result.heldRecovered, result.extracted, result.dedupeMerged]).toEqual([1, 1, 0]);
    expect(mocks.judgeSignificance.mock.calls[0]![1].facts).toEqual([...AWARD_FACTS, ...DRESS.facts].map((f) => f.claim));
    expect(logged()[0]).toContain('action=stand_alone story=story-1 held=dress from=not_notable:sighting_no_event tier=2');
    expect(logged()[1]).toContain('action=written held=dress');
  });

  it('keeps the old merge when the judge still says it is not important', async () => {
    mocks.judgeSignificance.mockResolvedValue(TIER(3));
    const result = await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expect(held()).toMatchObject({ redline_ok: false, quality_hold_reason: 'not_notable:sighting_no_event', merged_into: null });
    expect([result.heldRecovered, result.dedupeMerged, result.mergedIntoHeld]).toEqual([0, 1, 1]);
    expect(result.heldRecoveryKept).toEqual({ still_held: 1 });
  });

  it('applies the importance rules to the new story too', async () => {
    mocks.item = { ...mocks.item, category: 'fashion', headline: 'Taylor wears a Prada minidress and a new hairstyle' };
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(visible()).toEqual([]);
    expect(result.heldRecoveryKept).toEqual({ still_held: 1 });
  });

  it('merges into the visible item instead of publishing a second one for the event', async () => {
    mocks.rows.push({ ...DRESS, id: 'live', headline: 'Randy Newman gets an award from Taylor', observed_on: day(0), redline_ok: true, quality_hold_reason: null });
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue(merge('live'));
    const result = await runExtractStage(fakeDb());
    expect(mocks.gate.mock.calls[1]![1].map((row: { id: string }) => row.id)).toEqual(['live']);
    expect(mocks.gate.mock.calls[1]![2].facts).toEqual(AWARD_FACTS);
    expect(mocks.rows).toHaveLength(2);
    expect(visible().map((row) => row.id)).toEqual(['live']);
    expect([result.heldRecoveryRedirected, result.dedupeMerged, result.heldRecovered]).toEqual([1, 1, 0]);
  });

  it('holds when the duplicate check cannot answer, rather than risk a duplicate', async () => {
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'hold', reason: 'dedupe-gate unavailable' });
    const result = await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expect(result.dedupeHeld).toBe(1);
  });

  it.each([
    ['the held item is old', () => { held().observed_on = day(4); }],
    ['the new report is about an old event', () => { mocks.item = { ...mocks.item, observedOn: day(30) }; }],
  ])('never publishes as new when %s', async (_name, arrange) => {
    arrange();
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(visible()).toEqual([]);
    expect(result.heldRecoveryKept).toEqual({ old_event: 1 });
  });

  it('dates the published row to the earlier report', async () => {
    held().observed_on = day(2);
    await runExtractStage(fakeDb());
    expect(visible()[0]).toMatchObject({ observed_on: day(2) });
  });

  it.each(['daily_tier2_cap', 'retired_below_floor', 'redline_failed', 'missing_image', 'below_tier_floor', null])('does not judge a %s hold again', async (reason) => {
    held().quality_hold_reason = reason;
    const result = await runExtractStage(fakeDb());
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
    expect(result.dedupeMerged).toBe(1);
  });

  it('never replaces a retracted row', async () => {
    held().retracted_at = '2026-12-01T00:00:00Z';
    await runExtractStage(fakeDb());
    expect(mocks.rows).toHaveLength(1);
    expect(visible()).toEqual([]);
  });

  it('still obeys the daily cap, the image gate and the redline screen', async () => {
    mocks.tier2Today.count = 4;
    await runExtractStage(fakeDb());
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'daily_tier2_cap' });

    mocks.tier2Today.count = 0;
    mocks.rows = [{ ...DRESS, observed_on: day(0), image_url: null }];
    mocks.image.url = undefined;
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    await runExtractStage(fakeDb());
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false, quality_hold_reason: 'missing_image' });

    mocks.rows = [{ ...DRESS, observed_on: day(0) }];
    mocks.image.url = IMAGE;
    mocks.item = { ...mocks.item, tags: ['pregnancy rumors'] };
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
    await runExtractStage(fakeDb());
    expect(mocks.rows[1]).toMatchObject({ redline_ok: false });
    expect(visible()).toEqual([]);
  });

  it('waits when the judge is out, and folds in as before on the last attempt', async () => {
    mocks.judgeSignificance.mockResolvedValue({ status: 'deferred', reason: 'no_token' });
    await runExtractStage(fakeDb());
    expect(mocks.attempts).toHaveBeenCalledOnce();
    expect(mocks.storyPatches.some((patch) => patch.extracted_at)).toBe(false);

    mocks.story = { ...mocks.story, v2_attempts: 2 };
    mocks.gate.mockReset().mockResolvedValueOnce(merge('dress'));
    const last = await runExtractStage(fakeDb());
    expect([last.dedupeMerged, last.heldRecoveryKept]).toEqual([1, { judge_unavailable: 1 }]);
    expect(visible()).toEqual([]);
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

  it('does nothing unless the importance gate is on', async () => {
    vi.stubEnv('NEWS_SIGNIFICANCE', 'shadow');
    await runExtractStage(fakeDb());
    expect(mocks.gate).toHaveBeenCalledOnce();
    expect(mocks.judgeSignificance).not.toHaveBeenCalled();
  });
});
