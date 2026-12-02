import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  extractWithLLM: vi.fn(),
  evaluateSameEventGate: vi.fn(),
  loadDedupeCandidates: vi.fn(),
  settleHeldMatch: vi.fn(),
  writeCurrentItem: vi.fn(),
  mergeNewFactsIntoOriginal: vi.fn(),
  runSignificanceStep: vi.fn(),
  sigMode: { value: 'off' },
}));

vi.mock('./extract-stage-finish', () => ({ finishExtractStage: async () => undefined }));
vi.mock('./haiku-client', () => ({ extractWithLLM: mocks.extractWithLLM }));
vi.mock('./image-resolve', () => ({ resolveImageUrl: async () => 'https://www.people.com/new.jpg' }));
vi.mock('./youtube-embed', () => ({ resolveYouTubeEmbed: async () => undefined }));
vi.mock('./project-current-item', () => ({ projectCurrentItemDoc: async () => undefined }));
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
  loadRawItems: async () => [],
  loadClusterSources: async () => SOURCES,
  resolveClusterSources: async () => SOURCES,
  loadCommentThreads: async () => [],
}));
vi.mock('./significance-stage', () => ({
  significanceMode: () => mocks.sigMode.value,
  createSignificanceStore: async () => ({}),
  runSignificanceStep: mocks.runSignificanceStep,
}));
vi.mock('./dedupe-gate', () => ({
  loadDedupeCandidates: mocks.loadDedupeCandidates,
  evaluateSameEventGate: mocks.evaluateSameEventGate,
  settleHeldMatch: mocks.settleHeldMatch,
}));
vi.mock('./write-knowledge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./write-knowledge')>()),
  writeCurrentItem: mocks.writeCurrentItem,
  mergeNewFactsIntoOriginal: mocks.mergeNewFactsIntoOriginal,
}));

import { runExtractStage } from './run-extract-stage';

const SOURCES = [{ outletName: 'People', url: 'https://people.com/a', tier: 'established' }];

const ITEM = {
  observedOn: '2026-12-01',
  category: 'release',
  tags: ['Music'],
  headline: 'New single announced',
  summary: 'Summary.',
  detail: 'Detail.',
  symbols: [],
  entities: [],
  statusHint: 'confirmed',
};

const HELD = {
  id: 'held-1', headline: 'h', summary: 's', detail: 'd', sources: [], imageUrl: null, heat: 1,
  redlineOk: false, holdReason: 'redline_failed',
};
const VISIBLE = { ...HELD, id: 'visible-1', redlineOk: true, holdReason: null };
const RETRACTED = { ...HELD, id: 'retracted-1', holdReason: null, retracted: true };

function chain(result: { data?: unknown; error?: unknown }) {
  const query: Record<string, unknown> = { then: (resolve: (value: typeof result) => void) => resolve(result) };
  for (const method of ['eq', 'is', 'select', 'update', 'single']) query[method] = () => query;
  return query;
}

function fakeDb(): SupabaseClient {
  return {
    from: vi.fn((table: string) => {
      if (table === 'symbol_lexicon') return chain({ data: [], error: null });
      if (table === 'news_story') return chain({ error: null });
      if (table === 'current_item') {
        return chain({ data: { headline: 'h', summary: 's', detail: 'd', sources: [], image_url: null }, error: null });
      }
      throw new Error(`unexpected table ${table}`);
    }),
  } as unknown as SupabaseClient;
}

describe('runExtractStage same-event match on a held row', () => {
  beforeEach(() => {
    vi.stubEnv('NEWS_WRITER_V2', 'off');
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', '');
    mocks.sigMode.value = 'off';
    mocks.extractWithLLM.mockReset().mockResolvedValue({ kind: 'current_item', currentItem: ITEM, redlineFlags: [] });
    mocks.loadDedupeCandidates.mockReset().mockResolvedValue([HELD, VISIBLE, RETRACTED]);
    mocks.evaluateSameEventGate.mockReset();
    mocks.settleHeldMatch.mockReset().mockResolvedValue('visible');
    mocks.writeCurrentItem.mockReset().mockResolvedValue({ id: 'ci-new', redlineOk: true, expiresAt: 'x' });
    mocks.mergeNewFactsIntoOriginal.mockReset().mockResolvedValue({ redlineOk: true });
    mocks.runSignificanceStep.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('writes the story as a new visible item and settles the held match against it', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'held-1', mergedSummary: 'm', mergedDetail: 'm' });
    const db = fakeDb();
    const result = await runExtractStage(db);

    expect(mocks.mergeNewFactsIntoOriginal).not.toHaveBeenCalled();
    expect(mocks.writeCurrentItem).toHaveBeenCalledTimes(1);
    expect(mocks.settleHeldMatch).toHaveBeenCalledWith(
      db, 'story-1', HELD, { id: 'ci-new', redlineOk: true, expiresAt: 'x' },
      { sources: SOURCES, imageUrl: 'https://www.people.com/new.jpg' },
    );
    expect(result.dedupeMerged).toBe(0);
    expect(result.extracted).toBe(1);
  });

  it('bypasses a no-new-info discard into a held row the same way', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'discard', candidateId: 'held-1' });
    await runExtractStage(fakeDb());

    expect(mocks.mergeNewFactsIntoOriginal).not.toHaveBeenCalled();
    expect(mocks.writeCurrentItem).toHaveBeenCalledTimes(1);
    expect(mocks.settleHeldMatch.mock.calls[0]?.[3]).toMatchObject({ id: 'ci-new' });
  });

  it('settles with the held new row when the new item is held too', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'held-1' });
    mocks.writeCurrentItem.mockResolvedValue({ id: 'ci-new', redlineOk: false, expiresAt: 'x', holdReason: 'missing_image' });
    const result = await runExtractStage(fakeDb());

    expect(mocks.settleHeldMatch.mock.calls[0]?.[3]).toMatchObject({ id: 'ci-new', redlineOk: false });
    expect(result.extracted).toBe(0);
  });

  it('settles a significance-held new row by story when the stage has no id for it', async () => {
    mocks.sigMode.value = 'on';
    mocks.runSignificanceStep.mockResolvedValue({ action: 'held' });
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'held-1' });
    await runExtractStage(fakeDb());

    expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
    expect(mocks.settleHeldMatch.mock.calls[0]?.[3]).toBeNull();
  });

  it('records a settle failure as a cycle error without losing the written item', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'held-1' });
    mocks.settleHeldMatch.mockRejectedValue(new Error('boom'));
    const result = await runExtractStage(fakeDb());

    expect(result.errors).toEqual(['dedupe held-match settle failed for story story-1: boom']);
    expect(result.extracted).toBe(1);
  });

  it('absorbs a story that matches a retracted row as before, with no new item and no bypass', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'retracted-1', mergedSummary: 'm', mergedDetail: 'm' });
    mocks.mergeNewFactsIntoOriginal.mockResolvedValue({ redlineOk: false });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await runExtractStage(fakeDb());

    expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
    expect(mocks.settleHeldMatch).not.toHaveBeenCalled();
    expect(mocks.mergeNewFactsIntoOriginal.mock.calls[0]?.[1]).toBe('retracted-1');
    expect(result.dedupeMerged).toBe(1);
    const lines = log.mock.calls.map((call) => String(call[0])).filter((line) => line.includes('dedupe:'));
    expect(lines).toEqual(['news-worker: dedupe: merged story=story-1 into=retracted-1 target_visible=false']);
  });

  it('absorbs a no-new-info discard into a retracted row as before', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'discard', candidateId: 'retracted-1' });
    await runExtractStage(fakeDb());

    expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
    expect(mocks.settleHeldMatch).not.toHaveBeenCalled();
    expect(mocks.mergeNewFactsIntoOriginal.mock.calls[0]?.[1]).toBe('retracted-1');
  });

  it('merges into a visible match as before and logs ids and a boolean only', async () => {
    mocks.evaluateSameEventGate.mockResolvedValue({ action: 'merge', candidateId: 'visible-1', mergedSummary: 'm', mergedDetail: 'm' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await runExtractStage(fakeDb());

    expect(mocks.writeCurrentItem).not.toHaveBeenCalled();
    expect(mocks.settleHeldMatch).not.toHaveBeenCalled();
    expect(mocks.mergeNewFactsIntoOriginal.mock.calls[0]?.[1]).toBe('visible-1');
    expect(result.dedupeMerged).toBe(1);
    const lines = log.mock.calls.map((call) => String(call[0])).filter((line) => line.includes('dedupe:'));
    expect(lines).toEqual(['news-worker: dedupe: merged story=story-1 into=visible-1 target_visible=true']);
  });
});
