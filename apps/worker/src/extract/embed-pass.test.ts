import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readCuratedVideoIds } from '../sources/curated-videos';
import { embedPassEnabled, runEmbedPass } from './embed-pass';
import { finishExtractStage } from './extract-stage-finish';
import { emptyResult } from './extract-stage-result';

vi.mock('./held-image-pass', () => ({ reresolveHeldImages: async () => ({ checked: 0, published: 0, errors: [] }) }));
vi.mock('./held-theory-image-pass', () => ({
  reresolveHeldTheoryImages: async () => ({ checked: 0, published: 0, holdReasons: {}, errors: [] }),
}));
vi.mock('./extract-stage-maintenance', () => ({
  runExtractMaintenance: async () => ({ abandonedTheories: 0, countdownsResolved: 0, errors: [] }),
}));

type Row = Record<string, unknown>;
const NOW = new Date('2026-12-02T12:00:00.000Z');
const TAYLOR = 'https://www.youtube.com/channel/UCqECaJ8Gagnn7YCbPEzWH6g';
const FALLON = 'https://www.youtube.com/@FallonTonight';
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const vid = (letter: string) => letter.repeat(11);

const item = (over: Row = {}): Row => ({
  id: 'ci-1',
  story_id: 'st-1',
  era_id: 'tloas',
  redline_ok: true,
  retracted_at: null,
  promoted_to: null,
  merged_into: null,
  expires_at: '2027-02-01T00:00:00.000Z',
  observed_on: '2026-12-01',
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  headline: 'Taylor Swift performs at the CMA Awards',
  summary: 'She performed on the awards stage.',
  detail: 'The performance closed the night.',
  image_url: 'https://www.billboard.com/cma.jpg',
  embed: null,
  media_kind: 'image',
  sources: [{ name: 'Billboard', url: 'https://www.billboard.com/cma', tier: 'established' }],
  ...over,
});
const source = (over: Row = {}): Row => ({
  story_id: 'st-1',
  raw_item_id: null,
  outlet_name: 'Taylor Swift',
  url: watch(vid('A')),
  tier: 'official',
  created_at: '2026-12-02T09:00:00.000Z',
  ...over,
});

function fakeDb(tables: { items?: Row[]; sources?: Row[]; raw?: Row[] }, failTable?: string) {
  const store: Record<string, Row[]> = {
    current_item: tables.items ?? [],
    news_story_source: tables.sources ?? [],
    news_raw_item: tables.raw ?? [],
  };
  const updates: { id: unknown; patch: Row }[] = [];
  const query = (table: string, patch?: Row) => {
    const tests: ((row: Row) => boolean)[] = [];
    const orders: { col: string; asc: boolean }[] = [];
    let max = Infinity;
    const q: Record<string, unknown> = {};
    const where = (test: (row: Row) => boolean) => {
      tests.push(test);
      return q;
    };
    q.select = () => q;
    q.eq = (col: string, value: unknown) => where((row) => row[col] === value);
    q.is = (col: string, value: unknown) => where((row) => (row[col] ?? null) === value);
    q.not = (col: string, _op: string, value: unknown) => where((row) => (row[col] ?? null) !== value);
    q.gt = (col: string, value: string) => where((row) => String(row[col]) > value);
    q.gte = (col: string, value: string) => where((row) => String(row[col]) >= value);
    q.ilike = (col: string, pattern: string) =>
      where((row) => String(row[col]).toLowerCase().includes(pattern.replace(/%/g, '').toLowerCase()));
    q.in = (col: string, values: unknown[]) => where((row) => values.includes(row[col]));
    q.order = (col: string, o: { ascending: boolean }) => {
      orders.push({ col, asc: o.ascending });
      return q;
    };
    q.limit = (n: number) => {
      max = n;
      return q;
    };
    q.then = (resolve: (value: unknown) => void) => {
      if (table === failTable) return resolve({ data: null, error: { message: 'boom' } });
      const hits = store[table]!.filter((row) => tests.every((test) => test(row)));
      hits.sort((x, y) => {
        for (const { col, asc } of orders) {
          const c = String(x[col] ?? '').localeCompare(String(y[col] ?? ''));
          if (c !== 0) return asc ? c : -c;
        }
        return 0;
      });
      const rows = hits.slice(0, max);
      for (const row of patch ? rows : []) {
        updates.push({ id: row.id, patch: patch! });
        Object.assign(row, patch);
      }
      resolve({ data: rows.map((row) => ({ ...row })), error: null });
    };
    return q;
  };
  const db = {
    from: (table: string) => ({ select: () => query(table), update: (patch: Row) => query(table, patch) }),
  } as unknown as SupabaseClient;
  return { db, updates };
}

function oembed(videos: Record<string, { title: string; author_url: string }>) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL) => {
    const id = new URL(new URL(String(input)).searchParams.get('url')!).searchParams.get('v')!;
    calls.push(id);
    return videos[id] ? new Response(JSON.stringify(videos[id])) : new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const taylorUpload = { title: 'Taylor Swift - CMA Awards performance', author_url: TAYLOR };
const run = (db: SupabaseClient, fetchImpl: typeof fetch, over: Parameters<typeof runEmbedPass>[2] = {}) =>
  runEmbedPass(db, 'tloas', { fetchImpl, now: NOW, env: {}, curatedIds: () => new Set(), ...over });

describe('runEmbedPass', () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('attaches a verified video that reached the story after the item was written, and changes nothing else', async () => {
    const live = item();
    const before = { ...live };
    const { db, updates } = fakeDb({ items: [live], sources: [source()] });
    const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
    const result = await run(db, fetchImpl);
    expect(result).toEqual({ checked: 1, attached: 1, cleared: 0, warnings: [] });
    expect(Object.keys(updates[0]!.patch).sort()).toEqual(['embed', 'sources', 'updated_at']);
    expect(live.embed).toEqual({
      provider: 'youtube',
      videoId: vid('A'),
      title: taylorUpload.title,
      channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g',
      verifiedAt: NOW.toISOString(),
    });
    expect(live.sources).toEqual([
      ...(before.sources as Row[]),
      expect.objectContaining({ url: watch(vid('A')), tier: 'official' }),
    ]);
    for (const key of ['headline', 'summary', 'detail', 'observed_on', 'image_url', 'redline_ok', 'expires_at']) {
      expect(live[key]).toEqual(before[key]);
    }
    expect(log).toHaveBeenCalledWith(`news-worker: embed pass attached video ${vid('A')} (Taylor Swift) to item ci-1`);
  });

  it('never attaches a video the curated seed already cites', async () => {
    const { db, updates } = fakeDb({ items: [item()], sources: [source()] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    const result = await run(db, fetchImpl, { curatedIds: () => new Set([vid('A')]) });
    expect(result).toMatchObject({ checked: 0, attached: 0 });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('reads the real curated seed when no lookup is injected', async () => {
    const [curatedId] = readCuratedVideoIds();
    const { db, updates } = fakeDb({ items: [item()], sources: [source({ url: watch(curatedId!) })] });
    const { fetchImpl, calls } = oembed({ [curatedId!]: taylorUpload });
    await runEmbedPass(db, 'tloas', { fetchImpl, now: NOW, env: {} });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('clears an embed whose video became a curated record, leaving an image card', async () => {
    const embed = { provider: 'youtube', videoId: vid('C'), channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g' };
    const curatedNow = item({ embed, media_kind: 'video' });
    const stillLive = item({ id: 'ci-2', story_id: 'st-2', embed: { ...embed, videoId: vid('D') }, media_kind: 'video' });
    const { db, updates } = fakeDb({ items: [curatedNow, stillLive] });
    const result = await run(db, oembed({}).fetchImpl, { curatedIds: () => new Set([vid('C')]) });
    expect(result).toEqual({ checked: 0, attached: 0, cleared: 1, warnings: [] });
    expect(updates).toEqual([{ id: 'ci-1', patch: { embed: null, media_kind: 'image', updated_at: NOW.toISOString() } }]);
    expect(curatedNow.image_url).toBe('https://www.billboard.com/cma.jpg');
    expect(stillLive.embed).toMatchObject({ videoId: vid('D') });
    expect(log).toHaveBeenCalledWith(
      `news-worker: embed pass cleared video ${vid('C')} (Taylor Swift) from item ci-1: now a curated record`,
    );
  });

  it('attaches at most five embeds per cycle and picks up the rest next cycle', async () => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const items = letters.map((l) => item({ id: `ci-${l}`, story_id: `st-${l}` }));
    const sources = letters.map((l) => source({ story_id: `st-${l}`, url: watch(vid(l)) }));
    const { db } = fakeDb({ items, sources });
    const { fetchImpl, calls } = oembed(Object.fromEntries(letters.map((l) => [vid(l), taylorUpload])));
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 5, attached: 5 });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 2, attached: 2 });
    expect(calls).toHaveLength(7);
    expect(items.every((row) => row.embed !== null)).toBe(true);
  });

  it.each([
    ['observed outside the 90-day window', { observed_on: '2026-08-20' }],
    ['expired', { expires_at: '2026-12-01T00:00:00.000Z' }],
    ['held', { redline_ok: false }],
    ['retracted', { retracted_at: '2026-12-02T00:00:00.000Z' }],
    ['already carrying an embed', { embed: { provider: 'youtube', videoId: vid('Z') }, media_kind: 'video' }],
  ])('leaves an item alone when it is %s', async (_name, over) => {
    const { db, updates } = fakeDb({ items: [item(over)], sources: [source()] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 0, attached: 0, cleared: 0 });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('does not re-check a source that was already there when the item was written', async () => {
    const { db } = fakeDb({ items: [item()], sources: [source({ created_at: '2026-12-01T09:00:00.000Z' })] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl, { now: new Date('2026-12-01T12:00:00.000Z') })).toMatchObject({ checked: 0, attached: 0 });
    expect(calls).toEqual([]);
  });

  it.each([
    ['a channel off the allowlist', { title: 'Taylor Swift reaction', author_url: 'https://www.youtube.com/@SomeoneElse' }],
    ['a video oEmbed refuses', undefined],
  ])('changes nothing for %s and stops retrying once the source is a day old', async (_name, answer) => {
    const { db, updates } = fakeDb({ items: [item()], sources: [source()] });
    const { fetchImpl, calls } = oembed(answer ? { [vid('A')]: answer } : {});
    expect(await run(db, fetchImpl)).toEqual({ checked: 1, attached: 0, cleared: 0, warnings: [] });
    expect(await run(db, fetchImpl, { now: new Date('2026-12-03T09:00:01.000Z') })).toMatchObject({ checked: 0 });
    expect(calls).toEqual([vid('A')]);
    expect(updates).toEqual([]);
  });

  it("prefers Taylor Swift's own channel, then the earliest upload, with one oEmbed call per video", async () => {
    const fallon = { title: 'Taylor Swift on The Tonight Show', author_url: FALLON };
    const sources = [
      source({ outlet_name: 'Fallon', tier: 'established', url: watch(vid('F')), raw_item_id: 'raw-f', created_at: '2026-12-02T08:00:00.000Z' }),
      source({ outlet_name: 'Fallon', tier: 'established', url: watch(vid('E')), raw_item_id: 'raw-e', created_at: '2026-12-02T08:30:00.000Z' }),
      source({ url: watch(vid('T')), raw_item_id: 'raw-t', created_at: '2026-12-02T09:00:00.000Z' }),
    ];
    const raw = [
      { id: 'raw-f', published_at: '2026-12-02T07:00:00.000Z' },
      { id: 'raw-e', published_at: '2026-12-02T06:00:00.000Z' },
      { id: 'raw-t', published_at: '2026-12-02T08:45:00.000Z' },
    ];
    const answers = { [vid('F')]: fallon, [vid('E')]: fallon, [vid('T')]: taylorUpload };
    const withTaylor = item();
    const first = oembed(answers);
    await run(fakeDb({ items: [withTaylor], sources, raw }).db, first.fetchImpl);
    expect(withTaylor.embed).toMatchObject({ videoId: vid('T') });
    expect([...first.calls].sort()).toEqual([vid('E'), vid('F'), vid('T')]);

    const withoutTaylor = item();
    await run(fakeDb({ items: [withoutTaylor], sources: [...sources.slice(0, 2)].reverse(), raw }).db, oembed(answers).fetchImpl);
    expect(withoutTaylor.embed).toMatchObject({ videoId: vid('E') });
  });

  it('puts one video on one live item only', async () => {
    const items = [item(), item({ id: 'ci-2', story_id: 'st-2' })];
    const { db } = fakeDb({ items, sources: [source(), source({ story_id: 'st-2' })] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 1, attached: 1 });
    expect(calls).toEqual([vid('A')]);
    expect(items.filter((row) => row.embed !== null)).toHaveLength(1);
  });

  it('is a no-op when NEWS_EMBED_PASS is off', async () => {
    const from = vi.fn();
    const result = await runEmbedPass({ from } as unknown as SupabaseClient, 'tloas', { env: { NEWS_EMBED_PASS: ' OFF ' } });
    expect(result).toEqual({ checked: 0, attached: 0, cleared: 0, warnings: [] });
    expect(from).not.toHaveBeenCalled();
    expect(embedPassEnabled({})).toBe(true);
    expect(embedPassEnabled({ NEWS_EMBED_PASS: 'on' })).toBe(true);
  });

  it('turns its own failures into warnings and never fails the cycle', async () => {
    const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
    const loadFails = await run(fakeDb({ items: [item()], sources: [source()] }, 'news_story_source').db, fetchImpl);
    expect(loadFails).toEqual({ checked: 0, attached: 0, cleared: 0, warnings: ['embed pass failed: video source load failed: boom'] });

    const seedUnreadable = fakeDb({ items: [item()], sources: [source()] });
    const noLaneCheck = await run(seedUnreadable.db, fetchImpl, {
      curatedIds: () => {
        throw new Error('seed unreadable');
      },
    });
    expect(noLaneCheck).toMatchObject({ attached: 0, warnings: ['embed pass failed: seed unreadable'] });
    expect(seedUnreadable.updates).toEqual([]);

    const cycle = emptyResult();
    const broken = { from: () => { throw new Error('db down'); } } as unknown as SupabaseClient;
    await expect(finishExtractStage(broken, cycle, '2026-12-02', 'tloas')).resolves.toBeUndefined();
    expect(cycle.errors).toEqual([]);
    expect(cycle).toMatchObject({ embedsAttached: 0, embedsCleared: 0, embedPassWarnings: 1 });
  });
});
