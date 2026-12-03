import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  evaluateSameEventGate: vi.fn(),
  mergeNewFactsIntoOriginal: vi.fn(),
}));

vi.mock('./extract-stage-finish', () => ({ finishExtractStage: async () => undefined }));
vi.mock('./haiku-client', () => ({
  extractWithLLM: async () => ({ kind: 'current_item', currentItem: ITEM, redlineFlags: [] }),
}));
vi.mock('./image-resolve', () => ({ resolveImageUrl: async () => 'https://www.people.com/new.jpg' }));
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
  loadClusterSources: async () => [],
  resolveClusterSources: async () => [{ outletName: 'People', url: 'https://people.com/a', tier: 'established' }],
  loadCommentThreads: async () => [],
}));
vi.mock('./dedupe-gate', () => ({
  loadDedupeCandidates: async () => [],
  evaluateSameEventGate: mocks.evaluateSameEventGate,
}));
vi.mock('./write-knowledge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./write-knowledge')>()),
  mergeNewFactsIntoOriginal: mocks.mergeNewFactsIntoOriginal,
}));

import { runExtractStage } from './run-extract-stage';

const ITEM = {
  observedOn: '2026-12-01', category: 'release', tags: ['Music'], headline: 'New single announced',
  summary: 'Summary.', detail: 'Detail.', symbols: [], entities: [], statusHint: 'confirmed',
};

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

const LOG_LINE = /^news-worker: dedupe: merged( [a-z_]+=[A-Za-z0-9_:-]+)+$/;

describe('runExtractStage merge log line', () => {
  beforeEach(() => {
    vi.stubEnv('NEWS_WRITER_V2', 'off');
    vi.stubEnv('NEWS_SIGNIFICANCE', 'off');
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', '');
    mocks.evaluateSameEventGate.mockReset().mockResolvedValue({ action: 'merge', candidateId: 'item-1', mergedSummary: 'm', mergedDetail: 'm' });
    mocks.mergeNewFactsIntoOriginal.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function mergedLines(): Promise<string[]> {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await runExtractStage(fakeDb());
    return log.mock.calls.map((call) => String(call[0])).filter((line) => line.includes('dedupe: merged'));
  }

  it('logs ids, visibility and none for a visible target', async () => {
    mocks.mergeNewFactsIntoOriginal.mockResolvedValue({ redlineOk: true });
    const lines = await mergedLines();
    expect(lines).toEqual(['news-worker: dedupe: merged story=story-1 into=item-1 target_visible=true target_hold=none']);
    expect(lines[0]).toMatch(LOG_LINE);
  });

  it('logs the hold reason for a held target', async () => {
    mocks.mergeNewFactsIntoOriginal.mockResolvedValue({ redlineOk: false, holdReason: 'sighting_no_event' });
    const lines = await mergedLines();
    expect(lines).toEqual([
      'news-worker: dedupe: merged story=story-1 into=item-1 target_visible=false target_hold=sighting_no_event',
    ]);
    expect(lines[0]).toMatch(LOG_LINE);
  });
});
