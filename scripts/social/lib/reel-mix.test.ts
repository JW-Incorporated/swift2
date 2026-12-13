import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_MOVE, MIN_PIECES, MIN_SHARE, decideMix, isoWeek, loadMix, weekToDecide } from './reel-mix.mjs';
import { STARTING_SHARES, formatOf } from './reel-formats.mjs';
import { DAY, measured } from './reel-results.test-helper';

const SUNDAY = new Date('2026-12-20T11:05:00Z');
const ago = (days: number, now = SUNDAY) => now.getTime() - days * DAY;
/** `n` pieces of a format, a day apart, with slightly different results. */
const some = (format: string, hold: number, n = 6, now = SUNDAY, over = {}) =>
  Array.from({ length: n }, (_, i) => measured(`${format}-${isoWeek(now)}-${i}`, format, ago(4 + i, now), { hold: hold + i * 0.01, ...over }));
type Mix = ReturnType<typeof decideMix>;
const decide = (pieces: unknown[], previous: Mix | null = null, now = SUNDAY) => decideMix({ pieces, previous, now } as never) as Mix & { shares: Record<string, number>; evidence: Record<string, { lowWeeks: number; pieces: number }> };
const total = (shares: Record<string, number>) => Object.values(shares).reduce((a, b) => a + b, 0);
const movedOf = (m: Mix) => Object.keys(m.shares).reduce((sum, id) => sum + Math.max(0, m.shares[id] - m.previousShares[id]), 0);

describe('decideMix does nothing without enough data', () => {
  it('keeps the starting mix with no piece at all, and says why', () => {
    const mix = decide([]);
    expect(mix.outcome).toBe('not enough data');
    expect(mix.shares['site-cut']).toBeCloseTo(5 / 13, 3);
    expect(mix.reasons.join()).toContain('Not enough data');
  });
  it('does not judge a format one piece short of the minimum, however bad it looks', () => {
    expect(decide([...some('site-cut', 0.9), ...some('clue-file', 0.1, MIN_PIECES - 1)]).outcome).toBe('not enough data');
    expect(decide([...some('site-cut', 0.9), ...some('clue-file', 0.1, MIN_PIECES)]).outcome).toBe('changed');
  });
  it('ignores pieces that too few people saw, that are too new, or whose watch time is missing', () => {
    for (const over of [{ views: 49 }, { hold: null }]) expect(decide([...some('site-cut', 0.9), ...some('clue-file', 0.1, 8, SUNDAY, over)]).outcome).toBe('not enough data');
    const fresh = Array.from({ length: 8 }, (_, i) => measured(`new-${i}`, 'clue-file', ago(2), { hold: 0.1 }));
    expect(decide([...some('site-cut', 0.9), ...fresh]).outcome).toBe('not enough data');
  });
  it('does not move on a lead that one lucky piece makes', () => {
    const lucky = [0.3, 0.3, 0.6, 0.9, 0.9].map((hold, i) => measured(`l${i}`, 'site-cut', ago(5 + i), { hold }));
    const steady = [0.35, 0.4, 0.5, 0.5, 0.5].map((hold, i) => measured(`s${i}`, 'clue-file', ago(5 + i), { hold }));
    expect(decide([...lucky, ...steady])).toMatchObject({ outcome: 'unchanged', reasons: ['The formats are too close to call, so the mix stays.'] });
  });
  it('never judges a piece without a named format', () => {
    const nameless = some('site-cut', 0.9).map((p) => ({ ...p, format: null }));
    expect(decide([...nameless, ...some('clue-file', 0.1)]).outcome).toBe('not enough data');
  });
});

describe('decideMix moves slots within its limits', () => {
  const clear = [...some('site-cut', 0.9), ...some('on-this-day', 0.1), ...some('clue-file', 0.1)];
  it('moves at most 20% of the slots a week, towards the format that holds viewers', () => {
    const mix = decide(clear);
    expect(movedOf(mix)).toBeCloseTo(MAX_MOVE, 3);
    expect(mix.shares['site-cut']).toBeCloseTo(STARTING_SHARES['site-cut'] + MAX_MOVE, 3);
    expect(total(mix.shares)).toBeCloseTo(1, 3);
  });
  it('decides a week once: later runs of the same week change nothing', () => {
    const mix = decide(clear);
    expect(decide(clear, mix, new Date('2026-12-23T11:05:00Z'))).toBe(mix);
    expect(decide(clear, mix, new Date('2026-12-27T11:05:00Z')).forWeek).not.toBe(mix.forWeek);
  });
  it('leaves every format that is not dropped a small share, week after week', () => {
    let mix: Mix | null = null;
    for (let week = 0; week < 8; week += 1) {
      const now = new Date(SUNDAY.getTime() + week * 7 * DAY);
      mix = decide([...some('site-cut', 0.9, 6, now), ...some('on-this-day', 0.5, 6, now), ...some('clue-file', 0.5, 6, now)], mix, now);
      expect(movedOf(mix)).toBeLessThanOrEqual(MAX_MOVE + 0.001);
      expect(Math.min(...Object.values(mix.shares))).toBeGreaterThanOrEqual(MIN_SHARE - 0.001);
      expect(total(mix.shares)).toBeCloseTo(1, 3);
    }
  });
  it('gives a once-a-week format no more slots, even when it does best', () => {
    const weekly = Array.from({ length: 6 }, (_, i) => measured(`w${i}`, 'then-now', ago(5 + i * 8), { hold: 1 }));
    const mix = decide([...weekly, ...some('site-cut', 0.5), ...some('clue-file', 0.2)]);
    expect(mix.evidence['then-now'].pieces).toBe(6);
    expect(mix.shares['then-now']).toBeLessThanOrEqual(mix.previousShares['then-now']);
  });
  it('counts follows only once there are enough of them', () => {
    const base = (follows: number) => [...some('site-cut', 0.5, 6, SUNDAY, { follows }), ...some('clue-file', 0.5, 6, SUNDAY, { follows: 0 })];
    expect(decide(base(1)).outcome).toBe('unchanged');
    expect(decide(base(4))).toMatchObject({ outcome: 'changed' });
  });
});

describe('dropping a format', () => {
  const week = (n: number) => new Date(SUNDAY.getTime() + n * 7 * DAY);
  const bad = (now: Date) => [...some('site-cut', 0.9, 6, now), ...some('on-this-day', 0.9, 6, now), ...some('clue-file', 0.2, 6, now)];
  it('takes three weeks below half of the usual result, then says it needs a redesign', () => {
    const one = decide(bad(week(0)), null, week(0));
    const two = decide(bad(week(1)), one, week(1));
    expect([one.dropped, two.dropped]).toEqual([[], []]);
    expect(two.reasons.join()).toContain('week 2 of 3');
    const three = decide(bad(week(2)), two, week(2));
    expect(three.dropped).toEqual(['clue-file']);
    expect(three.shares['clue-file']).toBe(0);
    expect(three.reasons.join()).toContain('needs a redesign');
  });
  it('does not count the same pieces twice', () => {
    const pieces = bad(week(0));
    const one = decide(pieces, null, week(0));
    const two = decide(pieces, one, week(1));
    expect(two.evidence['clue-file'].lowWeeks).toBe(1);
  });
  it('starts again after one good week', () => {
    const one = decide(bad(week(0)), null, week(0));
    const good = [...some('site-cut', 0.9, 6, week(1)), ...some('on-this-day', 0.9, 6, week(1)), ...some('clue-file', 0.8, 6, week(1))];
    expect(decide(good, one, week(1)).evidence['clue-file'].lowWeeks).toBe(0);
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

describe('loadMix, what the planner gets', () => {
  let root = '';
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const load = (content?: unknown) => {
    root = mkdtempSync(path.join(tmpdir(), 'mix-'));
    mkdirSync(path.join(root, 'social/metrics/reels'), { recursive: true });
    if (content !== undefined) writeFileSync(path.join(root, 'social/metrics/reels/mix.json'), typeof content === 'string' ? content : JSON.stringify(content));
    return loadMix(root);
  };
  const shares = { 'site-cut': 0.6, 'on-this-day': 0.1, 'clue-file': 0.1, 'this-week': 0.1, 'then-now': 0.1 };
  it('hands over shares and reasons, and nothing that could touch a limit', () => {
    const mix = load({ shares: { ...shares, 'fan-edit': 5 }, dropped: ['clue-file', 'fan-edit'], reasons: ['because'], maxPerPlatformPerDay: 9, topics: ['x'] });
    expect(Object.keys(mix).sort()).toEqual(['dropped', 'reasons', 'shares']);
    expect(Object.keys(mix.shares).sort()).toEqual(Object.keys(shares).sort());
    expect(mix.dropped).toEqual(['clue-file']);
  });
  it.each([undefined, '{ broken', { shares: { ...shares, 'site-cut': 7 } }, { shares: { 'site-cut': 1 } }, { shares: { ...shares, 'site-cut': '1' } }])('falls back to the starting mix for %j', (content) => {
    expect(load(content).shares).toEqual(STARTING_SHARES);
  });
});

describe('formatOf', () => {
  it('reads the format field, then the campaign, and never guesses', () => {
    expect(formatOf({ format: 'clue-file', campaign: 'site-cut:x' })).toBe('clue-file');
    expect(formatOf({ campaign: 'on-this-day:2014' })).toBe('on-this-day');
    expect(formatOf({ format: 'constructor', timing: 'news' })).toBeNull();
  });
});
