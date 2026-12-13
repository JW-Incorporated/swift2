import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cell, mergeReading } from './metric-reading.mjs';
import { reelsToRead, writePieceMetrics } from './piece-metrics.mjs';

const NOW = new Date('2026-12-20T11:05:00Z');
const ENV = { IG_ACCESS_TOKEN: 'tok_SECRET', FB_PAGE_ID: 'page1', ZERNIO_API_KEY: 'zrk_SECRET1' };
type Answer = { status?: number; body?: unknown } | 'network';
let dir: string;
let urls: string[];
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'piece-metrics-'));
  urls = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const unknownMetric = { status: 400, body: { error: { code: 100, message: '(#100) metric[0] must be one of the following values' } } };
const error = (code: number, message = 'nope') => ({ status: 400, body: { error: { code, message } } });
const rows = (values: Record<string, unknown>) => ({ body: { data: Object.entries(values).map(([name, value]) => ({ name, values: [{ value }] })) } });

/** `insights` answers one insights request, given its metric names. */
function graph(insights: (names: string[], id: string) => Answer, node: (id: string) => Answer = () => ({ body: { like_count: 3, comments_count: 0 } })) {
  return async (url: string) => {
    urls.push(url);
    const u = new URL(url);
    const id = u.pathname.split('/')[2];
    const names = u.searchParams.get('metric')?.split(',');
    const answer = u.searchParams.get('fields') === 'access_token' ? { body: { access_token: 'page_SECRET' } } : names ? insights(names, id) : node(id);
    if (answer === 'network') throw new Error('fetch failed');
    return { ok: (answer.status ?? 200) < 400, status: answer.status ?? 200, json: async () => answer.body };
  };
}
const reel = (over: Record<string, unknown> = {}) => ({ reelId: 'twelve-worlds', format: 'site-cut', title: null, campaign: null, timing: 'evergreen', scheduledAt: null, durationSec: 15, platform: 'instagram', postId: '111', url: 'https://x', postedAt: '2026-12-18T00:00:00Z', ...over });
const run = (over: Record<string, unknown>) =>
  writePieceMetrics({ reels: [], metricsDir: dir, now: NOW, env: ENV, readTikTokStats: async () => ({}), mayReadPageInsights: true, fetchImpl: graph(() => rows({})), log: () => {}, ...over } as never);
const stored = (id = '111') => JSON.parse(readFileSync(path.join(dir, 'posts', '2026-12', `${id}.json`), 'utf8'));

const IG = { reach: 140, views: 200, saved: 2, shares: 1, ig_reels_avg_watch_time: 7500, reels_skip_rate: 35 };

describe('one number and its state', () => {
  it('keeps "0", "no number", "not offered" and "failed" apart', async () => {
    const values: Record<string, unknown> = { ...IG, saved: 0 };
    delete values.shares;
    await run({ reels: [reel()], fetchImpl: graph((names) => rows(Object.fromEntries(names.filter((n) => n in values).map((n) => [n, values[n]])))) });
    expect(stored()).toMatchObject({ saved: 0, shares: null, follows: null, status: { saved: 'ok', shares: 'pending', follows: 'not_offered' } });
    await run({ reels: [reel({ postId: '222' })], fetchImpl: graph(() => 'network') });
    expect(stored('222')).toMatchObject({ reach: null, like_count: 3, status: { reach: 'failed', like_count: 'ok' } });
  });

  it('never puts a failed, missing or refused read over a good number', () => {
    const good = mergeReading(null, { reach: cell(140), saved: cell(0) }, '2026-12-19T00:00:00Z');
    for (const state of ['failed', 'pending', 'not_offered']) {
      const next = mergeReading({ ...good.values, readAt: good.readAt }, { reach: { state }, saved: { state } } as never, '2026-12-20T00:00:00Z');
      expect(next).toEqual({ values: { reach: 140, saved: 0 }, status: { reach: state, saved: state }, readAt: { reach: '2026-12-19T00:00:00Z', saved: '2026-12-19T00:00:00Z' } });
    }
  });

  it('takes a 0 after a higher reach for a bad answer, but believes a withdrawn like and a first 0', () => {
    const next = mergeReading({ reach: 140, like_count: 1 }, { reach: cell(0), like_count: cell(0), views: cell(0) }, 'now');
    expect(next.values).toEqual({ reach: 140, like_count: 0, views: 0 });
    expect(next.status).toEqual({ reach: 'failed', like_count: 'ok', views: 'ok' });
  });

  it('keeps the numbers on disk when the next run cannot read', async () => {
    await run({ reels: [reel()], fetchImpl: graph((names) => rows(Object.fromEntries(names.map((n) => [n, IG[n as keyof typeof IG]])))) });
    await run({ reels: [reel()], now: new Date('2026-12-21T11:05:00Z'), fetchImpl: graph(() => 'network', () => error(190)) });
    expect(stored()).toMatchObject({ reach: 140, avg_watch_sec: 7.5, like_count: 3, status: { reach: 'failed', like_count: 'failed' }, readAt: { reach: NOW.toISOString() } });
  });
});

describe('Instagram reels', () => {
  it('turns milliseconds into seconds and the skip rate into the share that stayed', async () => {
    await run({ reels: [reel()], fetchImpl: graph((names) => rows(Object.fromEntries(names.map((n) => [n, IG[n as keyof typeof IG]])))) });
    expect(stored()).toMatchObject({ mediaKind: 'reel', format: 'site-cut', avg_watch_sec: 7.5, held_3s_pct: 65, views: 200 });
  });

  it('asks one by one after an unknown metric, and does not ask for it again for the next reel', async () => {
    const fetchImpl = graph((names) => (names.includes('reels_skip_rate') ? unknownMetric : rows(Object.fromEntries(names.map((n) => [n, IG[n as keyof typeof IG]])))));
    await run({ reels: [reel(), reel({ postId: '222' })], fetchImpl });
    expect(stored()).toMatchObject({ reach: 140, held_3s_pct: null, status: { reach: 'ok', held_3s_pct: 'not_offered' } });
    expect(stored('222')).toMatchObject({ reach: 140, status: { held_3s_pct: 'not_offered' } });
    expect(urls.filter((u) => u.includes('reels_skip_rate'))).toHaveLength(2);
  });

  it('calls a deleted post a failed read, not a metric that is not offered, and goes on', async () => {
    const gone = error(100, "Unsupported get request. Object with ID '1' does not exist");
    await run({ reels: ['1', '2', '3', '4'].map((postId) => reel({ postId })), fetchImpl: graph((names) => rows(Object.fromEntries(names.map((n) => [n, 5000]))), (id) => (id === '4' ? { body: { like_count: 1, comments_count: 1 } } : gone)) });
    expect(stored('1').status.reach).toBe('failed');
    expect(stored('4').reach).toBe(5000);
  });

  it('takes only an answer about the metric for "not offered"', async () => {
    await run({ reels: [reel()], fetchImpl: graph(() => error(100, 'Object with ID 1 cannot be loaded')) });
    expect(stored().status.reach).toBe('failed');
  });

  it.each([[0.4, 'a fraction'], [140, 'more than all'], [-3, 'below none']])('does not store a share past 3 seconds from a skip rate of %s, %s', async (skip) => {
    const odd = { ...IG, reels_skip_rate: skip };
    await run({ reels: [reel()], fetchImpl: graph((names) => rows(Object.fromEntries(names.map((n) => [n, odd[n as keyof typeof IG]])))) });
    expect(stored()).toMatchObject({ held_3s_pct: null, status: { held_3s_pct: 'failed', reach: 'ok' } });
  });

  it('does not store a watch time that cannot be milliseconds', async () => {
    const wrong = { ...IG, ig_reels_avg_watch_time: 7.5 };
    await run({ reels: [reel()], fetchImpl: graph((names) => rows(Object.fromEntries(names.map((n) => [n, wrong[n as keyof typeof IG]])))) });
    expect(stored()).toMatchObject({ avg_watch_sec: null, status: { avg_watch_sec: 'failed' } });
  });

  it('stops asking once the quota is spent, and prints no key', async () => {
    const log = vi.fn();
    const result = await run({ reels: ['1', '2', '3'].map((postId) => reel({ postId })), fetchImpl: graph(() => rows({}), () => error(4, 'limit tok_SECRET')), log });
    expect(urls).toHaveLength(1);
    expect(result).toMatchObject({ written: 3, failed: 3 });
    expect(JSON.stringify(log.mock.calls)).not.toContain('SECRET');
  });
});

describe('Facebook reels', () => {
  const node = () => ({ body: { likes: { summary: { total_count: 2 } }, comments: { summary: { total_count: 1 } } } });
  const fb = reel({ platform: 'facebook', postId: '333' });
  const values: Record<string, unknown> = { post_impressions_unique: 80, fb_reels_total_plays: 95, post_video_avg_time_watched: 6000, post_video_followers: 1, post_video_social_actions: { COMMENT: 1, SHARE: 4 }, post_video_retention_graph: { 0: 1, 3: 0.7 } };

  it('reads the Page numbers with the Page key and takes the older reach name while the new one is refused', async () => {
    await run({ reels: [fb], fetchImpl: graph((names) => (names.includes('post_total_media_view_unique') ? unknownMetric : rows(Object.fromEntries(names.map((n) => [n, values[n]])))), node) });
    expect(stored('333')).toMatchObject({ reach: 80, views: 95, avg_watch_sec: 6, held_3s_pct: 70, follows: 1, shares: 4, like_count: 2, comments_count: 1, saved: null, status: { reach: 'ok', saved: 'not_offered' } });
    expect(urls.filter((u) => u.includes('/333')).every((u) => u.includes('page_SECRET'))).toBe(true);
  });

  it('says "not offered" when the key may not read insights, instead of an endless "pending"', async () => {
    await run({ reels: [fb], mayReadPageInsights: false, fetchImpl: graph(() => rows({}), node) });
    expect(stored('333')).toMatchObject({ reach: null, like_count: 2, status: { reach: 'not_offered', like_count: 'ok' } });
  });
});

describe('TikTok reels', () => {
  const tt = reel({ platform: 'tiktok', postId: 'abc' });
  it('uses readTikTokStats, its nulls included', async () => {
    const read = async () => ({ views: 90, likes: 0, comments: 1, shares: 0, averageWatchSeconds: 8, reach: null, saves: null, follows: null, profileViews: null, heldAt3s: 0.6 });
    await run({ reels: [tt], readTikTokStats: read });
    expect(stored('abc')).toMatchObject({ views: 90, like_count: 0, held_3s_pct: 60, reach: null, status: { like_count: 'ok', reach: 'pending' } });
  });
  it('stops after two failures in a row and marks the rest as failed', async () => {
    const read = vi.fn(async () => Promise.reject(new Error('zernio is down')));
    await run({ reels: ['a', 'b', 'c', 'd'].map((postId) => reel({ platform: 'tiktok', postId })), readTikTokStats: read });
    expect(read).toHaveBeenCalledTimes(2);
    expect(stored('d').status.views).toBe('failed');
  });
  it('does not take a percentage for a fraction', async () => {
    await run({ reels: [tt], readTikTokStats: async () => ({ views: 90, heldAt3s: 60 }) });
    expect(stored('abc')).toMatchObject({ held_3s_pct: null, status: { held_3s_pct: 'failed' } });
  });
  it('leaves the platform out without its key, and writes nothing', async () => {
    expect(await run({ reels: [tt], env: { IG_ACCESS_TOKEN: 'tok_SECRET' } })).toEqual({ written: 0, failed: 0, skipped: 1 });
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe('reelsToRead', () => {
  const at = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
  const pick = (p: object, fetchedAt?: string) => reelsToRead([reel(p)], () => (fetchedAt ? { fetchedAt } : null), { now: NOW }).length;
  it('reads a young reel daily, an older one every third day, and none without an id or after 30 days', () => {
    expect(pick({ postedAt: at(3) }, at(1))).toBe(1);
    expect(pick({ postedAt: at(10) }, at(1))).toBe(0);
    expect(pick({ postedAt: at(10) }, at(3))).toBe(1);
    expect(pick({ postedAt: at(10) })).toBe(1);
    expect(pick({ postedAt: at(31) })).toBe(0);
    expect(pick({ postId: null })).toBe(0);
  });
});
