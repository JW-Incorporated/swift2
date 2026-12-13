// Runs the real chain hour by hour: ingest stage -> rolling stats file -> check N5 -> the daily verdict.
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rollCycles } from '../../../../scripts/news/roll-cycle-stats.mjs';
import { n5 } from '../../../../scripts/ops/pipeline-health/assertions-news-cycles.mjs';
import { rollup } from '../../../../scripts/ops/pipeline-health/verdict.mjs';
import { runIngestStage } from './ingest-stage';

const START = Date.parse('2026-12-01T00:30:00Z');
const HOUR = 3_600_000;
type Answer = 'news' | 'empty' | 'fail';
const YT = 'https://www.youtube.com/feeds/videos.xml?channel_id=';
const SOURCES = [
  ['gn', 'google_news', 'https://news.google.com/rss/search?q=x'],
  ['yt_a', 'rss', `${YT}UCa`], ['yt_b', 'rss', `${YT}UCb`], ['yt_off_season', 'rss', `${YT}UCc`],
  ['press_a', 'rss', 'https://variety.com/t/x/feed/'], ['press_b', 'rss', 'https://wwd.com/tag/x/feed/'],
] as const;

/** Level and verdict per cycle; hour 0 is the first hour `answer` sees. The off-season channel is empty throughout. */
async function simulate(hours: number[], answer: (id: string, hour: number) => Answer) {
  const rows = SOURCES.map(([id, source_type, url]) => ({
    id, name: id, source_type, config: { url }, consecutive_failures: 0,
    last_ok_at: new Date(START + hours[0]! * HOUR - HOUR).toISOString(), last_polled_at: new Date(START).toISOString(),
  }));
  const db = {
    from: (table: string) => ({
      select: () => { const q = Promise.resolve({ data: rows.map((row) => ({ ...row })), error: null }); return Object.assign(q, { eq: () => q }); },
      update: (patch: object) => ({ eq: (_c: string, id: string) => { if (table === 'news_source') Object.assign(rows.find((row) => row.id === id)!, patch); return Promise.resolve({ error: null }); } }),
      upsert: () => Promise.resolve({ error: null }),
    }),
  } as unknown as SupabaseClient;
  let file: unknown;
  let cache: { results: { level: string }[] } | undefined;
  const out = new Map<number, { level: string; line: string; verdict: string | undefined }>();
  for (const hour of hours) {
    const now = START + hour * HOUR;
    vi.setSystemTime(now);
    const result: Parameters<typeof runIngestStage>[2] = { sourcesPolled: 0, itemsIngested: 0, errors: [], warnings: [], deadSources: {} };
    await runIngestStage(db, {
      adapterFor: () => ({
        fetch: async ({ id }) => {
          const does = id === 'yt_off_season' ? (answer(id, hour) === 'fail' ? 'fail' : 'empty') : answer(id, hour);
          if (does === 'fail') throw new Error('Status code 500');
          return does === 'empty' ? [] : Array.from({ length: 8 }, (_, i) => ({ externalId: `${i}`, url: `https://x.test/${i}`, title: 't', publishedAt: new Date(now - (i + 1) * HOUR).toISOString() }));
        },
      }),
    }, result);
    const { errors, warnings, ...stats } = result;
    file = rollCycles(file, { at: new Date(now).toISOString(), ok: errors.length === 0, stats: { ...stats, sourceWarnings: warnings.length } }, now);
    const check = n5(file) as { level: string; line: string };
    if (hour % 24 === 0) cache = rollup([check], cache, now);
    out.set(hour, { ...check, verdict: cache?.results[0]?.level });
  }
  return out;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
// A week of healthy cycles first, so the off-season channel has already faded and the file is full.
const DAY_9 = range(-8 * 24, 9 * 24);

describe('news source outages on the status page', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it.each([
    ['Google News lists nothing', 'google_news', (id: string) => id === 'gn'],
    ['every YouTube feed lists nothing', 'youtube', (id: string) => id.startsWith('yt')],
  ])('%s: yellow from cycle 3, never green again, red from day 7', async (_name, group, hit) => {
    const days = await simulate(DAY_9, (id, hour) => (hour >= 0 && hit(id) ? 'empty' : 'news'));
    expect(days.get(-1)).toMatchObject({ level: 'green', verdict: 'green' });
    expect(days.get(1)!.level).toBe('green');
    expect(range(2, 9 * 24).every((hour) => days.get(hour)!.level === 'yellow')).toBe(true);
    expect(days.get(9 * 24)!.line).toContain(`no source in a whole group has anything new: ${group}`);
    // The verdict runs once a day; its first yellow is hour 24.
    expect(days.get(7 * 24)!.verdict).toBe('yellow');
    expect([8 * 24, 9 * 24].map((hour) => days.get(hour)!.verdict)).toEqual(['red', 'red']);
  }, 60_000);

  it('stays yellow when some fetches of the empty source also fail', async () => {
    const days = await simulate(DAY_9, (id, hour) => (hour >= 0 && id === 'gn' ? (hour % 5 === 4 ? 'fail' : 'empty') : 'news'));
    expect(range(2, 9 * 24).every((hour) => days.get(hour)!.level === 'yellow')).toBe(true);
  }, 60_000);

  it('turns red after 24h when every YouTube feed fails, though an off-season channel still answers', async () => {
    const days = await simulate(range(-24 * 8, 30), (id, hour) => (hour >= 0 && (id === 'yt_a' || id === 'yt_b') ? 'fail' : 'news'));
    expect(days.get(22)!.level).not.toBe('red');
    expect(days.get(25)).toMatchObject({ level: 'red', line: expect.stringContaining('youtube 2') });
  }, 60_000);

  it('lets one silent feed fade after 6 days while its group works, and keeps naming it', async () => {
    const days = await simulate(DAY_9, (id, hour) => (hour >= 0 && id === 'press_b' ? 'empty' : 'news'));
    expect([2, 72, 143].map((hour) => days.get(hour)!.level)).toEqual(['yellow', 'yellow', 'yellow']);
    expect(days.get(9 * 24)).toMatchObject({ level: 'green', line: expect.stringContaining('silent for over 6d: press_b (lists no items)') });
    expect(days.get(9 * 24)!.verdict).toBe('green');
  }, 60_000);

  it('is not red when the worker was down for 30 hours and Google News then fails once', async () => {
    const days = await simulate([...range(-200, -30), 0, 1], (id, hour) => (id === 'gn' && hour === 0 ? 'fail' : 'news'));
    expect([0, 1].map((hour) => days.get(hour)!.level)).not.toContain('red');
  }, 60_000);

  it('calls a new outage new despite one empty answer 6.5 days before it', async () => {
    const days = await simulate(range(-200, 4), (id, hour) => (id === 'press_b' && (hour === -156 || hour >= 0) ? 'empty' : 'news'));
    expect([1, 2, 4].map((hour) => days.get(hour)!.level)).toEqual(['green', 'yellow', 'yellow']);
  }, 60_000);
});
