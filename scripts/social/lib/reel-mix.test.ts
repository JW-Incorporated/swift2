import { describe, expect, it } from 'vitest';
import { rankTest } from './mix-evidence.mjs';
import { LOW_WEEKS_TO_DROP, MAX_MOVE, MIN_SHARE, TRIAL_AFTER_WEEKS, decideMix, isoWeek, weekToDecide } from './reel-mix.mjs';
import { STARTING_SHARES, formatOf } from './reel-formats.mjs';
import { DAY, measured } from './reel-results.test-helper';

const SUNDAY = new Date('2026-12-20T11:05:00Z');
const week = (n: number) => new Date(SUNDAY.getTime() + n * 7 * DAY);
let seq = 0;
/** `n` pieces of a format, the newest `from` days old, all a little different. */
const some = (format: string, hold: number, n = 8, { now = SUNDAY, from = 4, step = 1, ...over }: Record<string, unknown> & { now?: Date; from?: number; step?: number } = {}) =>
  Array.from({ length: n }, (_, i) => measured(`${format}-${(seq += 1)}`, format, now.getTime() - (from + i * step) * DAY, { hold: hold + i * 0.01, ...over }));
type Mix = { forWeek: string; outcome: string; shares: Record<string, number>; previousShares: Record<string, number>; dropped: string[]; droppedAt: Record<string, string>; reasons: string[]; evidenceFrom: string | null; evidence: Record<string, { lowWeeks: number; pieces: number; z: number | null }> };
const decide = (pieces: unknown[], previous: Mix | null = null, now = SUNDAY) => decideMix({ pieces, previous, now } as never) as unknown as Mix;
const total = (shares: Record<string, number>) => Object.values(shares).reduce((a, b) => a + b, 0);
const movedOf = (m: Mix) => Object.keys(m.shares).reduce((sum, id) => sum + Math.max(0, m.shares[id] - m.previousShares[id]), 0);
const clear = (now = SUNDAY) => [...some('site-cut', 0.4, 10, { now }), ...some('on-this-day', 0.4, 8, { now }), ...some('clue-file', 0.9, 8, { now })];

describe('without enough data the mix stays', () => {
  it('starts with the Start column of the plan', () => {
    const mix = decide([]);
    expect(mix.outcome).toBe('not enough data');
    expect(mix.shares).toEqual({ 'site-cut': 3 / 8, 'on-this-day': 2 / 8, 'clue-file': 1 / 8, 'this-week': 1 / 8, 'then-now': 1 / 8 });
    expect(mix.reasons.join()).toContain('Not enough data');
  });
  it('does not judge a format one piece short of the minimum, however good it looks', () => {
    const others = [...some('site-cut', 0.3, 12), ...some('on-this-day', 0.3, 12)];
    expect(decide([...others, ...some('clue-file', 1, 4)]).evidence['clue-file'].z).toBeNull();
    expect(decide([...others, ...some('clue-file', 1, 5)])).toMatchObject({ outcome: 'changed' });
  });
  it('ignores pieces that too few people saw, that are too new, without a watch time or without a format', () => {
    const others = [...some('site-cut', 0.3, 12), ...some('on-this-day', 0.3, 12)];
    for (const over of [{ views: 49 }, { hold: null }, { from: 2, step: 0 }]) expect(decide([...others, ...some('clue-file', 1, 8, over as never)]).evidence['clue-file'].pieces).toBe(0);
    const nameless = some('clue-file', 1).map((p) => ({ ...p, format: null }));
    expect(decide([...others, ...nameless]).outcome).not.toBe('changed');
  });
});

describe('a move', () => {
  it('takes at most 20% of the slots, leaves every format its floor and goes to the proven format', () => {
    const mix = decide(clear());
    expect(movedOf(mix)).toBeGreaterThan(0.15);
    expect(movedOf(mix)).toBeLessThanOrEqual(MAX_MOVE + 0.001);
    expect(mix.shares['clue-file']).toBeGreaterThan(STARTING_SHARES['clue-file']);
    expect(Math.min(...Object.values(mix.shares))).toBeGreaterThanOrEqual(MIN_SHARE - 0.001);
    expect(total(mix.shares)).toBeCloseTo(1, 3);
  });
  it('never takes a format below its floor', () => {
    const near = { ...decide([]), forWeek: '2026-W51', shares: { 'site-cut': 0.45, 'on-this-day': 0.11, 'clue-file': 0.2, 'this-week': 0.12, 'then-now': 0.12 } };
    const low = { ...near, shares: { ...near.shares, 'site-cut': 0.15, 'clue-file': 0.5 } };
    for (const previous of [near, low]) {
      const mix = decide(clear(), previous);
      expect(mix.outcome).toBe('changed');
      expect(Math.min(...Object.values(mix.shares))).toBeGreaterThanOrEqual(MIN_SHARE - 0.001);
    }
  });
  it('uses its evidence up: the same pieces do not move the mix again', () => {
    const pieces = clear();
    const first = decide(pieces);
    const second = decide(pieces, first, week(1));
    expect(first.outcome).toBe('changed');
    expect(second.evidence['clue-file'].pieces).toBe(0);
    expect(second.shares['clue-file']).toBeLessThan(first.shares['clue-file']);
    const later = decide([...pieces, ...clear(week(4))], second, week(4));
    expect(later.outcome).toBe('changed');
  });
  it('slides back to the starting mix without a new proof', () => {
    let mix = decide(clear());
    const away = mix.shares['clue-file'] - STARTING_SHARES['clue-file'];
    for (let n = 1; n <= 26; n += 1) mix = decide([], mix, week(n));
    expect(mix.shares['clue-file'] - STARTING_SHARES['clue-file']).toBeLessThan(away * 0.3);
    expect(total(mix.shares)).toBeCloseTo(1, 2);
  });
  it('gives a once-a-week format no more slots, even when it does best', () => {
    const mix = decide([...some('then-now', 1.2, 8, { step: 7 }), ...some('site-cut', 0.4, 12), ...some('on-this-day', 0.4, 12)]);
    expect(mix.shares['then-now']).toBeLessThanOrEqual(STARTING_SHARES['then-now']);
    expect(mix.reasons.join()).toContain('goes out at most once a week');
  });
  it('decides a week once', () => {
    const mix = decide(clear());
    expect(decide(clear(), mix, new Date('2026-12-23T11:05:00Z'))).toBe(mix);
    expect(decide(clear(), mix, week(1)).forWeek).not.toBe(mix.forWeek);
  });
});

describe('dropping a format', () => {
  const bad = (now: Date) => [...some('site-cut', 0.9, 8, { now }), ...some('on-this-day', 0.9, 8, { now }), ...some('clue-file', 0.2, 8, { now })];
  const run = (weeks: number) => {
    const mixes: Mix[] = [];
    const pieces: unknown[] = [];
    for (let n = 0; n < weeks; n += 1) {
      if (!mixes.at(-1)?.dropped.length) pieces.push(...bad(week(n)));
      mixes.push(decide(pieces, mixes.at(-1) ?? null, week(n)));
    }
    return mixes;
  };
  it('takes three weeks below half of the usual result', () => {
    const mixes = run(LOW_WEEKS_TO_DROP + 1);
    expect(mixes.map((m) => m.dropped.length)).toEqual([0, 0, 1, 1]);
    expect(mixes[2].shares['clue-file']).toBe(0);
    expect(mixes[2].reasons.join()).toContain('Redesign it');
  });
  it('does not count a week without a new piece', () => {
    const pieces = bad(SUNDAY);
    let mix = decide(pieces);
    for (let n = 1; n < 5; n += 1) mix = decide(pieces, mix, week(n));
    expect(mix.evidence['clue-file'].lowWeeks).toBe(1);
  });
  it('gives it a second, small trial after eight weeks, judged on new pieces only', () => {
    const mixes = run(LOW_WEEKS_TO_DROP + TRIAL_AFTER_WEEKS + 2);
    const at = mixes.findIndex((m) => m.dropped.length);
    const back = mixes.findIndex((m, i) => i > at && !m.dropped.length);
    expect(back - at).toBe(TRIAL_AFTER_WEEKS);
    expect(mixes[back].shares['clue-file']).toBeCloseTo(MIN_SHARE, 3);
    expect(mixes[back].evidence['clue-file']).toMatchObject({ lowWeeks: 0 });
    expect(mixes[back + 1]?.dropped ?? []).toEqual([]);
  });
});

it('does not hold the pieces from before against a format in its second trial', () => {
  const pieces = [...some('site-cut', 0.9, 30, { now: week(3) }), ...some('on-this-day', 0.9, 30, { now: week(3) }), ...some('clue-file', 0.2, 20, { now: week(0) })];
  const back = { ...decide([]), forWeek: '2026-W51', trialFrom: { 'clue-file': week(0).toISOString() } };
  const mix = decide([...pieces, ...some('clue-file', 0.9, 6, { now: week(3) })], back, week(3));
  expect(mix.evidence['clue-file']).toMatchObject({ lowWeeks: 0, pieces: 6 });
});

describe('the rank test', () => {
  it('knows the textbook value, is blind to how far an outlier lies, and takes ties for no difference', () => {
    // 5 against 5, fully separated: U = 25, (12.5 - 0.5) / sqrt(25 * 11 / 12) = 2.507
    expect(rankTest([6, 7, 8, 9, 10], [1, 2, 3, 4, 5])).toBeCloseTo(2.507, 3);
    expect(rankTest([6, 7, 8, 9, 9999], [1, 2, 3, 4, 5])).toBeCloseTo(2.507, 3);
    expect(rankTest([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])).toBeCloseTo(-2.507, 3);
    expect(rankTest([1, 1, 1], [1, 1, 1, 1])).toBe(0);
  });
});

describe('the week', () => {
  it('is the coming one from Sunday on, so the plan of Monday morning has it', () => {
    expect(weekToDecide(new Date('2026-12-19T11:05:00Z'))).toBe('2026-W51');
    expect(weekToDecide(SUNDAY)).toBe('2026-W52');
    expect(weekToDecide(new Date('2026-12-21T11:05:00Z'))).toBe('2026-W52');
    expect(isoWeek(new Date('2027-01-01T00:00:00Z'))).toBe('2026-W53');
  });
});

describe('formatOf', () => {
  it('reads the format field, then the campaign, and never guesses', () => {
    expect(formatOf({ format: 'clue-file', campaign: 'site-cut:x' })).toBe('clue-file');
    expect(formatOf({ campaign: 'on-this-day:2014' })).toBe('on-this-day');
    expect(formatOf({ format: 'constructor', timing: 'news' })).toBeNull();
  });
});
