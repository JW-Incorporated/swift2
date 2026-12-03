import { describe, expect, it } from 'vitest';
import { sanitizeCycle, sanitizeStats } from './cycle-stats-sanitize.mjs';

const HEADLINE = 'Taylor Swift announces surprise album https://example.com/a?b=1 (People)';

describe('sanitizeStats', () => {
  it('keeps finite numbers, booleans and one-level number maps', () => {
    expect(
      sanitizeStats({ a: 1, b: 0, c: -2.5, d: true, e: false, heldPassReasons: { 'not_notable:x': 3, y: 0 }, empty: {} }),
    ).toEqual({ a: 1, b: 0, c: -2.5, d: true, e: false, heldPassReasons: { 'not_notable:x': 3, y: 0 }, empty: {} });
  });

  it('drops strings, arrays, null, undefined, NaN and Infinity', () => {
    expect(
      sanitizeStats({ s: 'x', arr: [1, 2], n: null, u: undefined, nan: NaN, inf: Infinity, ninf: -Infinity, ok: 4 }),
    ).toEqual({ ok: 4 });
  });

  it('drops anything nested beyond one level and non-number map values', () => {
    expect(
      sanitizeStats({
        deep: { a: { b: 1 }, c: 2 },
        mixed: { n: 1, s: 'x', t: true, l: [1], z: NaN },
      }),
    ).toEqual({ deep: { c: 2 }, mixed: { n: 1 } });
  });

  it('drops keys with spaces or odd characters, over-long keys and prototype keys', () => {
    const out = sanitizeStats(
      JSON.parse(
        `{"has space":1,"slash/key":2,"ünï":3,"":4,"${'k'.repeat(81)}":5,"${'k'.repeat(80)}":6,"__proto__":7,"constructor":8,"fine_key:1.x-y":9,"m":{"bad key":1,"good":2}}`,
      ),
    );
    expect(out).toEqual({ ['k'.repeat(80)]: 6, 'fine_key:1.x-y': 9, m: { good: 2 } });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
  });

  it('never lets a headline, URL or outlet string survive anywhere', () => {
    const out = sanitizeStats({
      headline: HEADLINE,
      list: [HEADLINE],
      nested: { title: HEADLINE, count: 2, deeper: { title: HEADLINE } },
      [HEADLINE]: 1,
      error: new Error(HEADLINE),
      date: new Date(),
      n: 3,
    });
    expect(JSON.stringify(out)).not.toMatch(/Taylor|http|People|surprise/);
    expect(out).toEqual({ nested: { count: 2 }, n: 3 });
  });

  it('returns an empty object for non-objects', () => {
    for (const bad of [null, undefined, 'x', 5, [1, 2], true]) expect(sanitizeStats(bad)).toEqual({});
  });

  it('round-trips the numeric fields of the worker stats shape', () => {
    const real = {
      sourcesPolled: 34,
      itemsIngested: 120,
      newStories: 40,
      storiesClassified: 40,
      storiesVerified: 12,
      clustersConsidered: 30,
      extracted: 9,
      screenedOut: 2,
      skipped: 1,
      deferred: 3,
      dedupeMerged: 1,
      dedupeDiscarded: 2,
      dedupeDiscardReasons: { same_event: 2 },
      dedupeHeld: 0,
      attachedToVideo: 1,
      v2Held: 5,
      dailyTextCapHeld: 0,
      v2Deferred: 1,
      v2MissingFacts: 0,
      v2GaveUp: 1,
      v2GaveUpReasons: { judge_fail: 1 },
      writerBudgetExhausted: false,
      heldImagesChecked: 4,
      heldImagesPublished: 1,
      heldPassReasons: { 'not_notable:minor': 3 },
      embedsChecked: 2,
      embedsAttached: 1,
      embedsCleared: 0,
      embedPassWarnings: 0,
      significanceHeld: 6,
      significanceDeferred: 0,
      significanceFallback: 0,
      significanceBudgetExhausted: false,
      tier2CapHeld: 1,
      tierCounts: { '1': 2, '2': 5, '3': 6 },
      theoriesUpserted: 0,
      theoryHoldReasons: {},
      gnewsResolved: 5,
      gnewsUnresolved: 1,
      imageRejectedHosts: { 'cdn.example.com': 2 },
      errorCount: 0,
      schemaPending: 0,
      realErrors: 0,
      sourceWarnings: 2,
      mode: 'all',
      warningCount: 2,
    };
    const { mode, imageRejectedHosts, ...numeric } = real;
    expect(mode).toBe('all');
    expect(imageRejectedHosts).toEqual({ 'cdn.example.com': 2 });
    expect(sanitizeStats(real)).toEqual({ ...numeric, imageRejectedHostsTotal: 2 });
  });

  it('publishes host-keyed maps as a total only, so no outlet domain can appear', () => {
    const out = sanitizeStats({ imageRejectedHosts: { 'gossip.example.com': 2, 'other.example.org': 3, bad: 'x' }, tierCounts: { '1': 4 } });
    expect(out).toEqual({ imageRejectedHostsTotal: 5, tierCounts: { '1': 4 } });
    expect(JSON.stringify(out)).not.toMatch(/example/);
    expect(sanitizeStats({ imageRejectedHosts: {} })).toEqual({ imageRejectedHostsTotal: 0 });
  });
});

describe('sanitizeCycle', () => {
  it('normalizes at, requires a boolean ok, and sanitizes stats', () => {
    expect(sanitizeCycle({ at: '2026-12-02T01:10:00Z', ok: true, stats: { a: 1, s: 'x' }, extra: HEADLINE })).toEqual({
      at: '2026-12-02T01:10:00.000Z',
      ok: true,
      stats: { a: 1 },
    });
  });

  it('rejects malformed cycles', () => {
    for (const bad of [null, 'x', [], {}, { at: 'nope', ok: true }, { at: '2026-12-02T01:10:00Z', ok: 'yes' }]) {
      expect(sanitizeCycle(bad)).toBeNull();
    }
  });
});
