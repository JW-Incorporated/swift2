import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { n4, n5, n6 } from './assertions-news-cycles.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { runAssertions } from './assertions.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { collectAll, makeCollectors, newsCycleStats } from './collect.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { rollup } from './verdict.mjs';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const H = 3_600_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
type Stats = Record<string, unknown>;
const cyc = (hAgo: number, stats: Stats = {}, ok = true) => ({ at: iso(hAgo * H), ok, stats: { sourcesPolled: 26, realErrors: 0, sourceWarnings: 0, ...stats } });
/** n hourly cycles, newest `startH` hours old; `over(i)` patches cycle i (0 = newest). */
const hourly = (n: number, startH = 0.5, over: (i: number) => Stats = () => ({}), ok: (i: number) => boolean = () => true) =>
  ({ cycles: Array.from({ length: n }, (_, i) => cyc(startH + (n - 1 - i), over(n - 1 - i), ok(n - 1 - i))) });

describe('N4 worker cycles', () => {
  it('is green with the newest age and the ok count', () => {
    expect(n4(hourly(6), NOW)).toEqual({ id: 'N4', stage: 'News', level: 'green', line: 'News worker: newest cycle is 0.5h old; 6 of the last 6 cycles ran ok' });
  });
  it('is yellow when the newest cycle is over 2h old (hourly dispatch late), red over 5h', () => {
    expect(n4(hourly(6, 2.5), NOW)).toMatchObject({ level: 'yellow', line: expect.stringContaining('newest cycle is 2.5h old (hourly dispatch is late)') });
    expect(n4(hourly(6, 5.5), NOW)).toMatchObject({ level: 'red', line: expect.stringContaining('newest cycle is 5.5h old (not even the 4-hourly cron backup is running)') });
  });
  it('reads the cron backup alone (cycles 4h apart) as yellow, not red, until the newest is over 5h old', () => {
    const fourHourly = (newestH: number) => ({ cycles: Array.from({ length: 6 }, (_, i) => cyc(newestH + 4 * (5 - i))) });
    expect(n4(fourHourly(3.5), NOW).level).toBe('yellow');
    expect(n4(fourHourly(5.5), NOW).level).toBe('red');
    expect(n4(hourly(6, 1.5), NOW)).toMatchObject({ level: 'green', line: expect.not.stringContaining('late') });
  });
  it('is yellow for 1–2 failed cycles in the last 6, red at 3', () => {
    expect(n4(hourly(6, 0.5, undefined, (i) => i !== 2), NOW).level).toBe('yellow');
    expect(n4(hourly(6, 0.5, undefined, (i) => i > 1), NOW)).toMatchObject({ level: 'yellow', line: expect.stringContaining('4 of the last 6 cycles ran ok') });
    expect(n4(hourly(6, 0.5, undefined, (i) => i > 2), NOW).level).toBe('red');
  });
  it('only looks at the last 6 cycles', () => {
    expect(n4(hourly(12, 0.5, undefined, (i) => i < 6), NOW).level).toBe('green');
  });
  it('is yellow when real errors show in 3 of the last 6, not in 2', () => {
    expect(n4(hourly(6, 0.5, (i) => ({ realErrors: i < 2 ? 1 : 0 })), NOW).level).toBe('green');
    expect(n4(hourly(6, 0.5, (i) => ({ realErrors: i < 3 ? 2 : 0 })), NOW)).toMatchObject({ level: 'yellow', line: expect.stringContaining('; 3 had real errors') });
  });
  it('ignores cycles with an unparsable at, and is unknown with no data', () => {
    const f = hourly(3);
    expect(n4({ cycles: [...f.cycles, { at: 'not-a-date', ok: false, stats: {} }] }, NOW).level).toBe('green');
    for (const bad of [null, undefined, {}, { cycles: [] }, { cycles: [{ at: 'x', ok: true }] }]) {
      expect(n4(bad, NOW)).toMatchObject({ level: 'unknown', line: 'News: Worker cycles could not be read this run' });
    }
  });
});

describe('N5 sources', () => {
  it('is green against the median of the earlier cycles', () => {
    expect(n5(hourly(8))).toEqual({ id: 'N5', stage: 'News', level: 'green', line: 'News sources: 26 polled in the newest cycle (median 26 over 7 earlier cycles)' });
  });
  it('is yellow when the newest is below 70% of the median, unless the median is under 5', () => {
    expect(n5(hourly(8, 0.5, (i) => ({ sourcesPolled: i === 0 ? 18 : 26 }))).level).toBe('yellow');
    expect(n5(hourly(8, 0.5, (i) => ({ sourcesPolled: i === 0 ? 19 : 26 }))).level).toBe('green');
    expect(n5(hourly(8, 0.5, (i) => ({ sourcesPolled: i === 0 ? 1 : 4 }))).level).toBe('green');
  });
  it('is yellow when source warnings show in 3 of the last 6', () => {
    expect(n5(hourly(8, 0.5, (i) => ({ sourceWarnings: i < 3 ? 1 : 0 })))).toMatchObject({ level: 'yellow', line: expect.stringContaining('; 3 of the last 6 cycles had source warnings') });
    expect(n5(hourly(8, 0.5, (i) => ({ sourceWarnings: i < 2 ? 1 : 0 }))).level).toBe('green');
  });
  it('names every source down over 48h in the newest cycle, yellow even with the rest healthy', () => {
    const r = n5(hourly(8, 0.5, (i) => (i === 0 ? { sourcesPolled: 24, sourceWarnings: 1, deadSources: { republic_records_press_feed: 5, mtv_youtube_channel: -1 } } : {})));
    expect(r).toMatchObject({ level: 'yellow', line: expect.stringContaining('; no success in over 48h: republic_records_press_feed 5d, mtv_youtube_channel (no success on record)') });
    expect(n5(hourly(2, 0.5, () => ({ deadSources: { mtv: 3 } }))).level).toBe('yellow');
    expect(n5(hourly(8, 0.5, (i) => (i > 0 ? { deadSources: { mtv: 3 } } : { deadSources: {} }))).level).toBe('green');
  });
  it('is red when a whole source group has had no success for 24h in the newest 2 cycles', () => {
    const group = (hours: number, from = 0, to = 2) => n5(hourly(8, 0.5, (i) => ({ sourceGroupHours: { google_news: 0, youtube: i >= from && i < to ? hours : 0 } })));
    expect(group(24)).toMatchObject({ level: 'red', line: expect.stringContaining('every source in a group has failed for over 24h: youtube 24h; 26 polled') });
    expect(group(-1)).toMatchObject({ level: 'red', line: expect.stringContaining('youtube (no success on record)') });
    expect(group(23).level).toBe('green');
    expect(group(60, 1, 3).level).toBe('green');
  });
  it('is not red for one failure after a late worker or a new source\'s first fetch', () => {
    for (const hours of [30, -1]) {
      expect(n5(hourly(8, 0.5, (i) => ({ sourceGroupHours: { google_news: i === 0 ? hours : 0 } }))).level).toBe('green');
      expect(n5(hourly(8, 0.5, (i) => (i === 0 ? { sourceGroupHours: { google_news: hours } } : {}))).level).toBe('green');
    }
  });
  it('is yellow for a feed newly silent in the newest 3 cycles, and names an empty one', () => {
    const silent = (from: number, to: number, n = 8) => n5(hourly(n, 0.5, (i) => ({ silentSources: i >= from && i < to ? { wwd: 18, republic: 0 } : {} })));
    expect(silent(0, 3)).toMatchObject({ level: 'yellow', line: expect.stringContaining('; answers but publishes nothing new: republic (lists no items), wwd 18d') });
    expect(silent(0, 2).level).toBe('green');
    expect(silent(1, 8).level).toBe('green');
    expect(silent(0, 3, 4).level).toBe('yellow');
  });
  it('goes back to green after 6 days of the same silence but still names the feed', () => {
    const week = (startedH: number) => n5(hourly(160, 0.5, (i) => ({ silentSources: i < startedH ? { wwd: 18 } : {} })));
    expect(week(100).level).toBe('yellow');
    expect(week(160)).toMatchObject({ level: 'green', line: expect.stringContaining('; long silent: wwd 18d') });
  });
  it('only names a feed that was already silent for 60 days, but not its silent group', () => {
    const ama = (over: object = {}) => n5(hourly(8, 0.5, () => ({ silentSources: { ama: 199 }, ...over })));
    expect(ama()).toMatchObject({ level: 'green', line: expect.stringContaining('; long silent: ama 199d') });
    expect(ama({ groupsWithoutNews: { youtube: 1 } }).level).toBe('yellow');
    expect(n5(hourly(8, 0.5, () => ({ silentSources: { ama: 59 } }))).level).toBe('yellow');
  });
  it('treats a new silence as new despite one empty answer 6 to 7 days earlier', () => {
    expect(n5(hourly(168, 0.5, (i) => ({ silentSources: i < 3 || i === 150 ? { gn: 0 } : {} })))).toMatchObject({ level: 'yellow', line: expect.stringContaining('publishes nothing new: gn (lists no items)') });
  });
  it('is yellow with no time limit while a whole group has nothing new, through failed fetches', () => {
    const group = (over: (i: number) => Stats, n = 168) => n5(hourly(n, 0.5, (i) => ({ groupsWithoutNews: over(i) })));
    expect(group(() => ({ google_news: 1 }))).toMatchObject({ level: 'yellow', line: expect.stringContaining('; no source in a whole group has anything new: google_news') });
    expect(group((i) => ({ google_news: i < 3 ? 0 : 1 })).level).toBe('yellow');
    expect(group((i) => (i < 2 ? { google_news: 1 } : {})).level).toBe('green');
    expect(group((i) => (i === 1 ? {} : { google_news: 1 })).level).toBe('green');
    expect(group(() => ({ google_news: 0 })).level).toBe('green');
  });
  it('ignores cycles from before the new fields existed', () => {
    expect(n5(hourly(160, 0.5, (i) => (i < 5 ? { silentSources: { wwd: 18 } } : {}))).level).toBe('yellow');
    expect(n5(hourly(8, 0.5, () => ({ silentSources: null, sourceGroupHours: 'x' }))).level).toBe('green');
  });
  it('is red when the newest 2 cycles polled 0 sources, even in a young file', () => {
    expect(n5(hourly(8, 0.5, (i) => ({ sourcesPolled: i < 2 ? 0 : 26 })))).toMatchObject({ level: 'red', line: 'News sources: 0 polled in each of the newest 2 cycles' });
    expect(n5(hourly(2, 0.5, () => ({ sourcesPolled: 0 }))).level).toBe('red');
    expect(n5(hourly(8, 0.5, (i) => ({ sourcesPolled: i === 0 ? 0 : 26 }))).level).toBe('yellow');
  });
  it('is green with "baseline still filling" under 6 cycles, even with a drop', () => {
    expect(n5(hourly(1))).toMatchObject({ level: 'green', line: 'News sources: 26 polled in the newest cycle; baseline still filling (1 of 6 cycles)' });
    expect(n5(hourly(5, 0.5, (i) => ({ sourcesPolled: i === 0 ? 3 : 26 }))).level).toBe('green');
  });
  it('is unknown with no data or no sourcesPolled on the newest cycle', () => {
    expect(n5(null)).toMatchObject({ level: 'unknown', line: 'News: Sources could not be read this run' });
    expect(n5({ cycles: [{ at: iso(H), ok: true, stats: {} }] }).level).toBe('unknown');
  });
});

describe('N6 news flow', () => {
  const flow = (i: number) => ({ newStories: 2, extracted: i % 4 === 0 ? 1 : 0, dedupeMerged: 1, mergeReleased: i === 1 ? 1 : 0, v2Held: 3, heldPassReasons: { below_tier_floor: 2, 'not_notable:celebrity_remark': 1 } });
  it('is an info line summing the last 24h with the top reasons', () => {
    expect(n6(hourly(30, 0.5, flow), NOW)).toEqual({
      id: 'N6', stage: 'News', level: 'info',
      line: 'News flow: 24h: 48 new stories, 6 published as new items, 24 merged (1 held items released), 72 held story-cycles (top reasons: below_tier_floor ×48, not_notable:celebrity_remark ×24)',
    });
  });
  it('caps the reasons at 3 and sanitises a hostile key', () => {
    const r = n6({ cycles: [cyc(1, { v2Held: 9, heldPassReasons: { '<b>x y': 4, 'a.b-c': 3, zz: 2, yy: 1, '<>': 5 } })] }, NOW);
    expect(r.line).toContain('(top reasons: bxy ×4, abc ×3, zz ×2)');
    expect(r.line).not.toMatch(/[<> ]x|yy/);
  });
  it('is yellow when 48h had 20+ new stories and nothing published, merged or released', () => {
    const quiet = hourly(40, 0.5, () => ({ newStories: 1, extracted: 0, mergeReleased: 0, dedupeMerged: 0 }));
    expect(n6(quiet, NOW)).toMatchObject({ level: 'yellow', line: expect.stringContaining('; 48h: 40 new stories but none published, merged or released') });
    expect(n6(hourly(40, 0.5, (i) => ({ newStories: 1, dedupeMerged: i === 30 ? 1 : 0 })), NOW).level).toBe('info');
    expect(n6(hourly(40, 0.5, () => ({ newStories: 1, extracted: 1, itemsPublished: 0 })), NOW)).toMatchObject({ level: 'yellow', line: expect.stringContaining(' 0 published as new items') });
    expect(n6(hourly(19, 0.5, () => ({ newStories: 1 })), NOW).level).toBe('info');
    expect(n6(hourly(40, 0.5, (i) => ({ newStories: 1, mergeReleased: i === 30 ? 1 : 0 })), NOW).level).toBe('info');
  });
  it('is yellow when a budget ran out in 3 of the last 24 cycles, naming which', () => {
    const r = n6(hourly(24, 0.5, (i) => ({ significanceBudgetExhausted: i < 3, writerBudgetExhausted: i < 2 })), NOW);
    expect(r.level).toBe('yellow');
    expect(r.line).toContain('; significance budget exhausted in 3 of the last 24 cycles');
    expect(r.line).not.toContain('writer budget');
  });
  it('is never red and is unknown with no data', () => {
    expect(n6(hourly(40, 30, () => ({ newStories: 5, writerBudgetExhausted: true })), NOW).level).toBe('yellow');
    expect(n6(null, NOW)).toMatchObject({ level: 'unknown', line: 'News: News flow could not be read this run' });
  });
  it('does not change the overall verdict while info', () => {
    const results = runAssertions({ newsCycles: hourly(8) }, NOW).filter((r: { id: string }) => ['N4', 'N5', 'N6'].includes(r.id));
    expect(results.map((r: { level: string }) => r.level)).toEqual(['green', 'green', 'info']);
    expect(rollup(results, null, NOW).level).toBe('green');
  });
});

describe('newsCycles collector', () => {
  const ok = (doc: unknown) => async () => ({ stdout: JSON.stringify({ content: Buffer.from(JSON.stringify(doc)).toString('base64') }) });
  it('reads the stats file from news-digest through the contents API', async () => {
    const calls: string[][] = [];
    const gh = async (args: string[]) => { calls.push(args); return ok(hourly(2))(); };
    const out = await newsCycleStats(gh, 'o/r');
    expect(calls[0]).toEqual(['api', 'repos/o/r/contents/docs/content-ops/news-cycle-stats.json?ref=news-digest']);
    expect(out.cycles).toHaveLength(2);
  });
  it('throws on a 404, missing content or bad JSON', async () => {
    await expect(newsCycleStats(async () => { throw new Error('HTTP 404'); }, 'o/r')).rejects.toThrow('404');
    await expect(newsCycleStats(async () => ({ stdout: '{"message":"Not Found"}' }), 'o/r')).rejects.toThrow();
    await expect(newsCycleStats(async () => ({ stdout: JSON.stringify({ content: Buffer.from('{oops').toString('base64') }) }), 'o/r')).rejects.toThrow();
    await expect(newsCycleStats(ok({ version: 1 }), 'o/r')).rejects.toThrow();
  });
  it('makes N4, N5 and N6 unknown on a 404 while the other checks still run', async () => {
    const gh = async (args: string[]) => {
      if (args[1].includes('/contents/')) throw new Error('gh: Not Found (HTTP 404)');
      return { stdout: '[]' };
    };
    const { newsCycles, alerts } = makeCollectors({ gh, repo: 'o/r', root: '.', env: {} });
    const inputs = await collectAll({ newsCycles, alerts });
    expect(inputs.newsCycles).toBeNull();
    const out = runAssertions(inputs, NOW);
    const level = (id: string) => out.find((r: { id: string }) => r.id === id).level;
    expect(['N4', 'N5', 'N6'].map(level)).toEqual(['unknown', 'unknown', 'unknown']);
    expect(level('A1')).toBe('green');
  });
});
