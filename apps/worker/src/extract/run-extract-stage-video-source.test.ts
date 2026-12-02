// Video-first slice 6: a Taylor-titled upload from an allowlisted talk-show
// channel, ingested as a worker source, ends as a live item carrying a verified
// embed with the video thumbnail as its poster. The LLM stages are mocked; the
// embed check and image fallback run for real against a stubbed fetch.
import type { SupabaseClient } from '@supabase/supabase-js';
import { splitSentences } from '@swift2/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  extractWithLLM: vi.fn(),
  writePost: vi.fn(),
  judgeWriting: vi.fn(),
  judgeSignificance: vi.fn(),
  tier2PublishedToday: { count: 0 },
}));

vi.mock('./held-image-pass', () => ({
  reresolveHeldImages: async () => ({ checked: 0, published: 0, errors: [] }),
}));
vi.mock('./held-theory-image-pass', () => ({
  reresolveHeldTheoryImages: async () => ({
    checked: 0,
    published: 0,
    holdReasons: {},
    errors: [],
  }),
}));
vi.mock('./extract-stage-maintenance', () => ({
  runExtractMaintenance: async () => ({ abandonedTheories: 0, countdownsResolved: 0, errors: [] }),
}));
vi.mock('./haiku-client', () => ({ extractWithLLM: mocks.extractWithLLM }));
vi.mock('./writer-client', () => ({ writePost: mocks.writePost }));
vi.mock('./judge-client', () => ({ judgeWriting: mocks.judgeWriting }));
vi.mock('./significance-client', () => ({ judgeSignificance: mocks.judgeSignificance }));
vi.mock('./context-loader', () => ({
  loadEraContext: async () => ({
    eraName: 'The Life of a Showgirl era',
    eraSummary: 'Her current era.',
    moments: [],
    crossLane: { moments: [], videos: [] },
  }),
  loadPriorItems: async () => [],
}));
vi.mock('./dedupe-gate', () => ({
  loadDedupeCandidates: async () => [],
  evaluateSameEventGate: async () => ({ action: 'publish' }),
}));
vi.mock('./usage-store', () => ({
  ExtractUsageStore: { create: async () => ({ hasCapacity: () => true }) },
  supabaseExtractUsageDb: () => ({}),
  supabaseWriterUsageDb: () => ({}),
  supabaseJudgeUsageDb: () => ({}),
  supabaseSignificanceUsageDb: () => ({}),
  JUDGE_PER_RUN_CAP: 100,
  JUDGE_DAILY_CAP: 400,
  WRITER_PER_RUN_CAP: 40,
  WRITER_DAILY_CAP: 150,
  SIGNIFICANCE_PER_RUN_CAP: 30,
  SIGNIFICANCE_DAILY_CAP: 250,
}));
vi.mock('./extract-stage-data', () => ({
  createCommentFetchState: () => ({}),
  loadRawItems: async () => [],
  loadClusterSources: async () => SOURCES,
  resolveClusterSources: async () => SOURCES,
  loadCommentThreads: async () => [],
}));
vi.mock('../sources/fetch-article-text', () => ({ fetchTopArticleTexts: async () => [] }));
vi.mock('./write-knowledge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./write-knowledge')>()),
  projectKnowledgeDoc: async () => undefined,
}));

import { runExtractStage } from './run-extract-stage';

const VIDEO_ID = 'AbCdEfGhIjK';
const FALLON_CHANNEL_ID = 'UC8-Th83bH_thdKZDJCrn88g';
const SOURCES = [
  {
    outletName: 'The Tonight Show Starring Jimmy Fallon — YouTube channel',
    url: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
    tier: 'established',
  },
];
const FACTS = [
  {
    id: 'f1',
    claim: 'Taylor announced a new tour date in Toronto.',
    attribution: 'official',
    confidence: 'reported',
  },
  {
    id: 'f2',
    claim: 'Tickets go on sale Friday.',
    attribution: 'official',
    confidence: 'reported',
  },
];
const ITEM = {
  observedOn: '2026-12-02',
  category: 'tour',
  tags: ['Tour'],
  headline: 'Taylor announces a new tour date in Toronto',
  summary:
    'Pass A summary sentence one. Pass A summary sentence two is a little longer than the first so it reads like prose does, and a third clause pushes it past the legacy character floor.',
  detail:
    'Pass A detail text stays on a held row only. ' + 'It is filler that never ships. '.repeat(14),
  symbols: [],
  entities: ['Toronto'],
  statusHint: 'reported',
  facts: FACTS,
};
const LEAD =
  'Taylor added a Toronto stop to the schedule this week, and fans have been trading ticket plans ever since the date went public, with group chats filling up fast. The announcement came with very little warning, and the on-sale day is now the only thing anyone is talking about.';
const BODY =
  'Taylor announced a new tour date in Toronto on Tuesday. Tickets go on sale Friday according to the announcement. Fans noticed the new stop within hours. The announcement did not say whether more dates would follow. The Toronto stop adds to a schedule that has already filled most weekends. Details on seating and pricing were not part of the first post. Everything beyond the date and the on-sale day stays open for now. Toronto has hosted her shows before and the crowds there have always been loud and loyal. Fans who missed earlier legs are already organizing group chats to coordinate the Friday sale. Nothing about the announcement suggests the plan has changed for the rest of the run. Watch her official channels for the full list of details, since updates have usually landed with very little warning.';

function chain(result: { data?: unknown; count?: number; error?: unknown }) {
  const query: Record<string, unknown> = {
    then: (resolve: (value: typeof result) => void) => resolve(result),
  };
  for (const method of [
    'eq',
    'is',
    'limit',
    'not',
    'select',
    'update',
    'gte',
    'order',
    'overlaps',
    'or',
  ]) {
    query[method] = () => query;
  }
  return query;
}

function fakeDb(inserted: Record<string, unknown>[]): SupabaseClient {
  let storyCalls = 0;
  return {
    from: vi.fn((table: string) => {
      if (table === 'symbol_lexicon') return chain({ data: [], error: null });
      if (table === 'news_story') {
        storyCalls++;
        return chain({
          data:
            storyCalls === 1
              ? [
                  {
                    id: 'story-1',
                    canonical_title: 'Taylor Swift Announces a Toronto Date | The Tonight Show',
                    summary: '',
                    top_image_url: null,
                  },
                ]
              : [{ id: 'story-1' }],
          error: null,
        });
      }
      if (table === 'current_item') {
        return {
          select: () => chain({ count: mocks.tier2PublishedToday.count, error: null }),
          insert: (row: Record<string, unknown>) => {
            inserted.push(row);
            return {
              select: () => ({ single: async () => ({ data: { id: 'ci-1' }, error: null }) }),
            };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    }),
  } as unknown as SupabaseClient;
}

function stubFetch(oembed: { title: string; author_url: string } | null) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith('https://www.youtube.com/oembed?') && oembed) {
      return new Response(JSON.stringify(oembed), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('not found', { status: 404 });
  });
  return calls;
}

async function run() {
  mocks.extractWithLLM.mockResolvedValue({
    kind: 'current_item',
    currentItem: ITEM,
    redlineFlags: [],
  });
  const inserted: Record<string, unknown>[] = [];
  const result = await runExtractStage(fakeDb(inserted));
  return { result, inserted, row: inserted[0] };
}

describe('runExtractStage: an upload from an allowlisted channel source', () => {
  beforeEach(() => {
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'test-token');
    vi.stubEnv('NEWS_WRITER_V2', 'on');
    vi.stubEnv('NEWS_SIGNIFICANCE', 'on');
    mocks.tier2PublishedToday.count = 0;
    mocks.extractWithLLM.mockReset();
    mocks.writePost.mockReset().mockResolvedValue({
      status: 'ok',
      draft: {
        lead: LEAD,
        body: BODY,
        citations: splitSentences(BODY).map((_, sentence) => ({ sentence, ref: 'f1' })),
        paragraphs: [{ sentences: splitSentences(BODY).map((text) => ({ text, refs: ['f1'] })) }],
      },
    });
    mocks.judgeWriting.mockReset().mockResolvedValue({
      status: 'ok',
      pass: true,
      writingScore: 4,
      scores: { voice: 4, context: 5, grounding: 4, non_repetition: 5 },
      reasons: { voice: '', context: '', grounding: '', non_repetition: '' },
    });
    mocks.judgeSignificance
      .mockReset()
      .mockResolvedValue({
        status: 'ok',
        tier: 2,
        reason: 'on-record appearance',
        model: 'claude-opus-5-5',
      });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('publishes a live item with the verified embed and the video thumbnail as poster', async () => {
    stubFetch({
      title: 'Taylor Swift Announces a Toronto Date | The Tonight Show',
      author_url: 'https://www.youtube.com/@FallonTonight',
    });
    const { result, inserted, row } = await run();

    expect(result.errors).toEqual([]);
    expect(result.extracted).toBe(1);
    expect(inserted).toHaveLength(1);
    expect(row).toMatchObject({
      redline_ok: true,
      quality_hold_reason: null,
      source_tier: 'established',
      image_url: `https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`,
      embed: {
        provider: 'youtube',
        videoId: VIDEO_ID,
        title: 'Taylor Swift Announces a Toronto Date | The Tonight Show',
        channelId: FALLON_CHANNEL_ID,
      },
      significance_verdict: { tier: 2 },
    });
  });

  it('attaches no embed when the clip is not Taylor-titled, and the item is then held for its missing image', async () => {
    stubFetch({
      title: 'Jimmy Reads Thank You Notes',
      author_url: 'https://www.youtube.com/@FallonTonight',
    });
    const { row } = await run();
    expect(row).not.toHaveProperty('embed');
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'missing_image' });
  });

  it('is held by the tier-2 daily cap like any other tier-2 item (the cap does not exempt video)', async () => {
    const calls = stubFetch({
      title: 'Taylor Swift Announces a Toronto Date | The Tonight Show',
      author_url: 'https://www.youtube.com/@FallonTonight',
    });
    mocks.tier2PublishedToday.count = 4;
    const { result, row } = await run();
    expect(mocks.writePost).not.toHaveBeenCalled();
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'daily_tier2_cap' });
    expect(result.tier2CapHeld).toBe(1);
    expect(calls.some((url) => url.includes('/oembed?'))).toBe(true);
  });
});
