import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  extractWithLLM: vi.fn(),
  evaluateSameEventGate: vi.fn(),
  mergeNewFactsIntoOriginal: vi.fn(),
  writeCurrentItem: vi.fn(),
  record: vi.fn(),
  writerMode: vi.fn(),
  hasCapacity: vi.fn(),
  tierFloorHold: vi.fn(),
  rawItems: vi.fn(),
  sources: vi.fn(),
}));

vi.mock('./extract-stage-finish', () => ({ finishExtractStage: async () => undefined }));
vi.mock('./haiku-client', () => ({ extractWithLLM: mocks.extractWithLLM }));
vi.mock('./image-resolve', () => ({ resolveImageUrl: async () => undefined, youtubeThumbnail: () => undefined }));
vi.mock('./youtube-embed', () => ({ resolveYouTubeEmbed: async () => undefined }));
vi.mock('./project-current-item', () => ({ projectCurrentItemDoc: async () => undefined }));
vi.mock('./write-fan-signal-theories', () => ({ writeFanSignalTheories: async () => undefined }));
vi.mock('./usage-store', () => ({
  ExtractUsageStore: { create: async () => ({ hasCapacity: () => true }) },
  supabaseExtractUsageDb: () => ({}),
}));
vi.mock('./v2-retry', () => ({
  loadPendingStories: async () => ({ data: [{ id: 'story-1', canonical_title: 'Title', summary: '' }], error: null }),
  recordV2Attempt: vi.fn(),
}));
vi.mock('./extract-stage-data', () => ({
  createCommentFetchState: () => ({}),
  loadRawItems: mocks.rawItems,
  loadClusterSources: async () => [],
  resolveClusterSources: mocks.sources,
  loadCommentThreads: async () => [],
}));
vi.mock('./dedupe-gate', () => ({ loadDedupeCandidates: async () => [], evaluateSameEventGate: mocks.evaluateSameEventGate }));
vi.mock('./write-knowledge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./write-knowledge')>()),
  mergeNewFactsIntoOriginal: mocks.mergeNewFactsIntoOriginal,
  writeCurrentItem: mocks.writeCurrentItem,
}));
vi.mock('./v2-stage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./v2-stage')>()),
  writerMode: mocks.writerMode,
  createWriterStore: async () => ({ hasCapacity: mocks.hasCapacity }),
  createJudgeStore: async () => ({}),
  tierFloorHold: mocks.tierFloorHold,
}));
vi.mock('./extract-outcome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./extract-outcome')>()),
  recordExtractOutcome: mocks.record,
}));

import { runExtractStage } from './run-extract-stage';

const ITEM = {
  observedOn: '2026-12-01', category: 'release', tags: ['Music'], headline: 'New single announced',
  summary: 'Summary.', detail: 'Detail.', symbols: [], entities: [], statusHint: 'confirmed',
};
const SOURCES = expect.arrayContaining([expect.objectContaining({ url: 'https://people.com/a' })]);

function fakeDb(failOutcome = false): SupabaseClient {
  return {
    from: vi.fn((table: string) => {
      let row: Record<string, unknown> = {};
      const fails = () => table === 'news_story' && failOutcome && 'extract_outcome' in row;
      const data = table === 'current_item'
        ? { headline: 'h', summary: 's', detail: 'd', sources: [], image_url: null }
        : [];
      const query: Record<string, unknown> = {
        then: (resolve: (value: unknown) => void) => resolve(fails() ? { error: { message: 'boom' } } : { data, error: null }),
      };
      for (const method of ['eq', 'is', 'select', 'single']) query[method] = () => query;
      query.update = (next: Record<string, unknown>) => { row = next; return query; };
      return query;
    }),
  } as unknown as SupabaseClient;
}

function recorded(): unknown[][] {
  return mocks.record.mock.calls.map((call) => call.slice(2));
}

describe('runExtractStage records one extract outcome per story', () => {
  beforeEach(() => {
    vi.stubEnv('NEWS_SIGNIFICANCE', 'off');
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', '');
    mocks.extractWithLLM.mockReset().mockResolvedValue({ kind: 'current_item', currentItem: ITEM, redlineFlags: [] });
    mocks.evaluateSameEventGate.mockReset().mockResolvedValue({ action: 'proceed' });
    mocks.mergeNewFactsIntoOriginal.mockReset().mockResolvedValue({ redlineOk: true });
    mocks.writeCurrentItem.mockReset().mockResolvedValue({ id: 'item-9', redlineOk: true });
    mocks.rawItems.mockReset().mockResolvedValue([]);
    mocks.sources.mockReset().mockResolvedValue([
      { outletName: 'People', url: 'https://people.com/a', tier: 'established' },
      { outletName: 'People', url: 'https://www.people.com/b', tier: 'established' },
      { outletName: 'Fan', url: 'https://fan.example/c', tier: 'fan' },
    ]);
    mocks.record.mockReset().mockResolvedValue(undefined);
    mocks.writerMode.mockReset().mockReturnValue('off');
    mocks.hasCapacity.mockReset().mockReturnValue(true);
    mocks.tierFloorHold.mockReset().mockReturnValue(undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('item_written', async () => {
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'item_written', null, { sources: SOURCES }]]);
  });

  describe('refused outlets', () => {
    const GOOGLE = 'https://news.google.com/rss/articles/';
    const SIX = { outletName: 'Page Six', url: `${GOOGLE}six`, tier: 'unverified' };
    const TMZ = { outletName: '', url: 'https://www.tmz.com/a', tier: 'unverified' };
    const PEOPLE = { outletName: 'People', url: 'https://people.com/a', tier: 'established' };
    const HELD = [['story-1', 'held', 'refused_outlets_only', { sources: [] }]];

    it('holds a confirmed release that only they carry, before any model call', async () => {
      mocks.sources.mockResolvedValue([SIX, TMZ]);
      await runExtractStage(fakeDb());
      expect(recorded()).toEqual(HELD);
      expect(mocks.extractWithLLM).not.toHaveBeenCalled();
      expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
    });

    it('leaves their articles and links out of everything that follows', async () => {
      const raw = (id: string, title: string) => ({ id, title, snippet: id, url: GOOGLE + id, fetchedCommentsAt: null, countdownTargetAt: null });
      mocks.rawItems.mockResolvedValue([raw('1', 'Taylor drama - Page Six'), raw('2', 'New single announced - People')]);
      mocks.sources.mockResolvedValue([SIX, PEOPLE]);
      await runExtractStage(fakeDb());
      expect(mocks.extractWithLLM.mock.calls[0]![1].items).toEqual([{ title: 'New single announced - People', snippet: '2' }]);
      expect(mocks.writeCurrentItem.mock.calls[0]![4]).toEqual([PEOPLE]);
    });

    const fact = (id: string, attribution: string, claim = 'New single announced for Friday') => ({ id, claim, attribution, confidence: 'reported' });
    const extract = async (headline: string, facts: object[]) => {
      mocks.writeCurrentItem.mockClear();
      mocks.record.mockClear();
      mocks.extractWithLLM.mockResolvedValue({ kind: 'current_item', currentItem: { ...ITEM, headline, facts }, redlineFlags: [] });
      await runExtractStage(fakeDb());
      return mocks.writeCurrentItem.mock.calls[0]?.[3].facts ?? recorded()[0]!.slice(1, 3);
    };
    const AWARD = 'Taylor presents Randy Newman with a lifetime achievement award';
    it.each([
      ['publishes when another outlet carries the main fact too', AWARD, [fact('f1', 'TMZ', 'Taylor gave Randy Newman an award.'), fact('f2', 'Variety', `${AWARD}.`)], ['f2']],
      ['publishes when both state it equally well', AWARD, [fact('f1', 'TMZ', `${AWARD}!`), fact('f2', 'Variety', `${AWARD}.`)], ['f2']],
      ['holds when the headline rests on their fact, wherever it stands', 'Taylor wants a Tony award, source says', [fact('f1', 'Variety', 'Taylor attended the dinner.'), fact('f2', 'Yahoo', 'A source told Page Six that Taylor wants a Tony award.')], 'held'],
      ['holds a headline that credits them', 'Taylor tells Page Six about her award', [fact('f1', 'Variety', 'Taylor won an award.')], 'held'],
      ['holds a story whose only fact was confirmed to them', 'Taylor Swift will present at the Grammys', [fact('f1', 'Yahoo', 'A rep confirmed to Page Six that Taylor Swift will present at the Grammys.')], 'held'],
      ['drops a side fact that puts a court word next to their credit', AWARD, [fact('f1', 'Variety', `${AWARD}.`), fact('f2', 'Yahoo', 'TMZ obtained the court documents.')], ['f1']],
      ['publishes news about them', 'Taylor sues the Daily Mail', [fact('f1', 'Variety', 'Taylor sues the Daily Mail over photos.')], ['f1']],
    ])('%s', async (_name, headline, facts, expected) => {
      const got = await extract(headline, facts);
      expect(expected === 'held' ? got : got.map((kept: { id: string }) => kept.id)).toEqual(expected === 'held' ? ['held', 'refused_outlets_only'] : expected);
    });

    it('drops a side fact another outlet repeats from them, and holds a story whose main fact is theirs', async () => {
      mocks.extractWithLLM.mockResolvedValue({ kind: 'current_item', currentItem: { ...ITEM, headline: 'New single announced', facts: [fact('f1', 'People'), fact('f2', 'Us Weekly', 'Taylor wore blue')] }, redlineFlags: [] });
      await runExtractStage(fakeDb());
      expect(mocks.writeCurrentItem.mock.calls[0]![3].facts).toEqual([fact('f1', 'People')]);

      mocks.writeCurrentItem.mockClear();
      mocks.record.mockClear();
      mocks.extractWithLLM.mockResolvedValue({ kind: 'current_item', currentItem: { ...ITEM, headline: 'New single announced', facts: [fact('f1', 'Us Weekly'), fact('f2', 'People', 'Taylor wore blue')] }, redlineFlags: [] });
      await runExtractStage(fakeDb());
      expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
      expect(recorded()[0]!.slice(0, 3)).toEqual(['story-1', 'held', 'refused_outlets_only']);
    });
  });

  it('held when the written row is not servable', async () => {
    mocks.writeCurrentItem.mockResolvedValue({ id: 'item-9', redlineOk: false });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'held', 'screened_out', { sources: SOURCES }]]);
  });

  it('held by the same-event gate, as a code without the error text', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'hold', reason: 'dedupe-gate call failed: socket hang up' });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'held', 'same_event_gate:call_failed', { sources: SOURCES }]]);
  });

  it('skipped with the skip reason', async () => {
    mocks.extractWithLLM.mockResolvedValue({ kind: 'skip', skipReason: 'not_about_taylor' });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'skipped', 'not_about_taylor', { sources: SOURCES }]]);
  });

  it('deferred when the extract call is unavailable', async () => {
    mocks.extractWithLLM.mockResolvedValue(null);
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'deferred', 'extract_unavailable', { sources: SOURCES }]]);
  });

  it('attached_to_video, with one log line', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'attach_video', videoId: 'vid-1' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'attached_to_video', null, { sources: SOURCES }]]);
    expect(log.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('attached_to_video'))).toEqual([
      expect.stringMatching(/^news-worker: attached_to_video reason=video:vid-1 story=story-1 /),
    ]);
  });

  it('discarded as a duplicate of a moment, with one log line', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'discard', candidateId: 'item-1', momentId: 'moment-1' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'discarded', 'duplicate_of_moment', { sources: SOURCES }]]);
    expect(log.mock.calls.filter((c) => String(c[0]).startsWith('news-worker: discarded'))).toHaveLength(1);
  });

  it('discarded into an existing item records the target and logs once', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'discard', candidateId: 'item-1' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'discarded', 'no_new_info', { sources: SOURCES, mergedIntoItem: 'item-1' }]]);
    expect(log.mock.calls.filter((c) => String(c[0]).startsWith('news-worker: discarded reason=no_new_info'))).toHaveLength(1);
  });

  it('merged records the target item', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'item-1', mergedSummary: 'm', mergedDetail: 'm' });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'merged', null, { sources: SOURCES, mergedIntoItem: 'item-1' }]]);
  });

  it('discarded with merge_failed and no target when the merge write throws', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'item-1', mergedSummary: 'm', mergedDetail: 'm' });
    mocks.mergeNewFactsIntoOriginal.mockRejectedValue(new Error('write failed'));
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'discarded', 'merge_failed', { sources: SOURCES }]]);
  });

  it.each(['merge_target_missing', 'merge_call_failed', 'merge_unavailable', 'merge_limit'])('discarded with the gate code %s', async (code) => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'discard', candidateId: 'item-1', outcomeCode: code });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'discarded', code, { sources: SOURCES, mergedIntoItem: 'item-1' }]]);
  });

  it('skipped as theories_only when only fan theories came back', async () => {
    mocks.extractWithLLM.mockResolvedValue({ kind: 'current_item', redlineFlags: [], fanSignal: { theories: [] } });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'skipped', 'theories_only', { sources: SOURCES }]]);
  });

  it('below_tier_floor with the floor reason', async () => {
    mocks.writerMode.mockReturnValue('on');
    mocks.tierFloorHold.mockReturnValue({ facts: [], holdReason: 'single_fan_source' });
    mocks.extractWithLLM.mockResolvedValue({ kind: 'current_item', currentItem: { ...ITEM, facts: [{ text: 'f' }] }, redlineFlags: [] });
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'below_tier_floor', 'single_fan_source', { sources: SOURCES }]]);
  });

  it('deferred for every remaining story when the writer budget is spent', async () => {
    mocks.writerMode.mockReturnValue('on');
    mocks.hasCapacity.mockReturnValue(false);
    await runExtractStage(fakeDb());
    expect(recorded()).toEqual([['story-1', 'deferred', 'writer_budget_exhausted']]);
  });

  it('a failing outcome write changes nothing in the stage result', async () => {
    const actual = await vi.importActual<typeof import('./extract-outcome')>('./extract-outcome');
    mocks.record.mockImplementation(actual.recordExtractOutcome);
    const ok = await runExtractStage(fakeDb(false));
    const failed = await runExtractStage(fakeDb(true));
    expect(ok.outcomeRecordFailed).toBe(0);
    expect(failed.outcomeRecordFailed).toBe(1);
    expect({ ...failed, outcomeRecordFailed: 0 }).toEqual(ok);
  });
});
