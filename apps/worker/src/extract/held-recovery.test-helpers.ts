import type { SupabaseClient } from '@supabase/supabase-js';
import { splitSentences } from '@swift2/shared';
import { expect, vi } from 'vitest';

// Shared by the two run-extract-stage-held-recovery tests: the real stage over an in-memory table, with the models faked.
const hoisted = vi.hoisted(() => ({
  gate: vi.fn(),
  write: vi.fn(),
  judgeWriting: vi.fn(),
  judgeSignificance: vi.fn(),
  attempts: vi.fn(),
  item: {} as Record<string, unknown>,
  sources: [] as Record<string, unknown>[],
  rows: [] as Record<string, unknown>[],
  story: {} as Record<string, unknown>,
  /** Several stories in one cycle: each with its own item and sources, instead of the single ones above. */
  cycle: [] as { story: Record<string, unknown>; item: Record<string, unknown>; sources: Record<string, unknown>[] }[],
  storyPatches: [] as Record<string, unknown>[],
  tier2Today: { count: 0 },
  image: { url: undefined as string | undefined },
}));

export const mocks = hoisted;

vi.mock('./extract-stage-finish', () => ({ finishExtractStage: async () => undefined }));
vi.mock('./haiku-client', () => ({ extractWithLLM: async (_usage: unknown, input: { items: { title: string }[] }) => ({ kind: 'current_item', currentItem: hoisted.cycle.find((entry) => entry.story.canonical_title === input.items[0]?.title)?.item ?? hoisted.item, redlineFlags: [] }) }));
vi.mock('./writer-client', () => ({ writePost: hoisted.write }));
vi.mock('./judge-client', () => ({ judgeWriting: hoisted.judgeWriting }));
vi.mock('./significance-client', () => ({ judgeSignificance: hoisted.judgeSignificance }));
vi.mock('./context-loader', () => ({
  loadEraContext: async () => ({ eraName: 'Era', eraSummary: '', moments: [], crossLane: { moments: [], videos: [] } }),
  loadPriorItems: async () => [],
}));
vi.mock('./image-resolve', () => ({ resolveImageUrl: async () => hoisted.image.url }));
vi.mock('./dedupe-gate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./dedupe-gate')>()),
  evaluateSameEventGate: hoisted.gate,
}));
vi.mock('./v2-retry', () => ({
  V2_MAX_ATTEMPTS: 3,
  loadPendingStories: async () => ({ data: hoisted.cycle.length ? hoisted.cycle.map((entry) => entry.story) : [hoisted.story], error: null }),
  recordV2Attempt: hoisted.attempts,
}));
vi.mock('./extract-stage-data', () => ({
  createCommentFetchState: () => ({}),
  loadRawItems: async () => [],
  loadClusterSources: async () => [],
  resolveClusterSources: async (_db: unknown, id: string) => hoisted.cycle.find((entry) => entry.story.id === id)?.sources ?? hoisted.sources,
  loadCommentThreads: async () => [],
}));
vi.mock('../sources/fetch-article-text', () => ({ fetchTopArticleTexts: async () => [] }));
vi.mock('./project-current-item', () => ({ projectCurrentItemDoc: async () => undefined }));

import { runExtractStage } from './run-extract-stage';

// Not `export ... from`: vitest lifts the mocks above an import only.
export { runExtractStage };

export const day = (ago: number): string => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
export const fact = (id: string, claim: string) => ({ id, claim, attribution: 'Variety', confidence: 'reported' });
const IMAGE = 'https://www.people.com/photo.jpg';
const FILLER = 'Pass A text that never ships on a visible row because the writer replaces it. '.repeat(6);

/** The real case: Variety's award story matched a held item about the dress she wore to the same dinner. */
export const DRESS = {
  id: 'dress', era_id: 'tloas', headline: 'Taylor wears a bejeweled bib dress to a holiday party', summary: FILLER.slice(0, 200), detail: FILLER,
  category: 'fashion', facts: [fact('f1', 'Taylor wore a bejeweled Prada bib dress to the dinner.')],
  sources: [{ name: 'Vogue', url: 'https://vogue.com/a', tier: 'established' }], image_url: IMAGE, heat: 1, entities: [],
  redline_ok: false, quality_hold_reason: 'not_notable:sighting_no_event', retracted_at: null, merged_into: null, promoted_to: null, tags: [],
  significance_verdict: { tier: 3, reason: 'rule:sighting_no_event', model: 'rules', at: '2026-12-10T00:00:00Z' },
};
export const AWARD_FACTS = [
  fact('f1', 'Taylor presented Randy Newman with a lifetime achievement award in Los Angeles.'),
  fact('f2', 'The Society of Composers and Lyricists gave the award at its holiday dinner.'),
];

export const LEAD =
  'Randy Newman collected a career honor at a songwriters dinner in Los Angeles this week, and Taylor was the one handing it over. She has named him as an influence before, so watching her give him the prize is a full-circle night for anyone who loves a good lyric.';
const BODY =
  'Taylor presented Randy Newman with a lifetime achievement award in Los Angeles. The Society of Composers and Lyricists handed out the honor during its annual holiday dinner. She arrived in a bejeweled Prada bib dress for the occasion. The room was full of people who write songs and scores for a living. Her part of the evening was to introduce him and put the prize in his hands. The group exists to speak for working composers and lyricists. Newman has written for films for decades and also records his own albums.\n\nThe dinner is a small industry night rather than a televised show. Its guests are mostly writers who rarely stand in front of a camera. Taylor was there as a presenter and not as a nominee. The award recognizes a whole career instead of one release. Nothing was announced about a collaboration between the two of them.';
const paragraphs = BODY.split('\n\n').map((p) => ({ sentences: splitSentences(p).map((text) => ({ text, refs: ['f1'] })) }));
export const draft = (lead = LEAD) => ({ status: 'ok', draft: { lead, body: BODY, paragraphs, citations: [] } });
export const PASS = { status: 'ok', pass: true, writingScore: 17, scores: { voice: 4, context: 4, grounding: 4, non_repetition: 5 }, reasons: { voice: '', context: '', grounding: '', non_repetition: '' } };
export const TIER = (tier: 1 | 2 | 3) => ({ status: 'ok', tier, reason: 'r', model: 'm' });

/** In-memory current_item with the filters the stage uses, so the real candidate load, write, cap count and fold all run. */
export function fakeDb(): SupabaseClient {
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

export const merge = (candidateId: string) => ({ action: 'merge', candidateId, needsRewrite: true, mergedFacts: [...DRESS.facts, ...AWARD_FACTS], mergedSources: mocks.sources });
export const visible = () => mocks.rows.filter((row) => row.redline_ok === true && !row.merged_into);
export const held = () => mocks.rows.find((row) => row.id === 'dress')!;

/** Every switch on, one new award story, and the held dress row. Returns the recovery's log lines. */
export function setUp(): () => string[] {
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'test');
  vi.stubEnv('NEWS_WRITER_V2', 'on');
  vi.stubEnv('NEWS_SIGNIFICANCE', 'on');
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  mocks.rows = [{ ...DRESS, observed_on: day(0) }];
  mocks.item = {
    observedOn: day(0), category: 'award', tags: [], headline: 'Taylor presents Randy Newman with a lifetime achievement award',
    summary: FILLER.slice(0, 200), detail: FILLER, symbols: [], entities: [], statusHint: 'reported', facts: AWARD_FACTS,
  };
  mocks.sources = [{ outletName: 'Variety', url: 'https://variety.com/a', tier: 'established' }];
  mocks.story = { id: 'story-1', canonical_title: 'Award', summary: '' };
  mocks.storyPatches.length = 0;
  mocks.cycle.length = 0;
  mocks.tier2Today.count = 0;
  mocks.image.url = IMAGE;
  mocks.attempts.mockReset();
  mocks.gate.mockReset().mockResolvedValueOnce(merge('dress')).mockResolvedValue({ action: 'publish' });
  mocks.write.mockReset().mockResolvedValue(draft());
  mocks.judgeWriting.mockReset().mockResolvedValue(PASS);
  mocks.judgeSignificance.mockReset().mockResolvedValue(TIER(2));
  return () => log.mock.calls.map((call: unknown[]) => String(call[0])).filter((line: string) => line.includes('held_recovery'));
}

/** Nothing was published, and the held row is byte for byte what it was, apart from the judgement count. */
export const expectUntouched = (before: Record<string, unknown>) => {
  expect({ ...held(), significance_verdict: null }).toEqual({ ...before, significance_verdict: null });
  expect(visible()).toEqual([]);
};
