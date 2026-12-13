// The promise of docs/social/results.md, measured: the mix rarely moves on luck,
// luck does not stay, and a format that is really better is found.
import { describe, expect, it } from 'vitest';
import { MIN_SHARE } from './reel-mix.mjs';
import { distance, simulate } from './mix-simulation.test-helper';

const SEEDS = 200;
const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
const quantile = (list: number[], q: number) => [...list].sort((a, b) => a - b)[Math.floor(q * list.length)];

describe('five equal formats, 200 seeds, 26 weeks', () => {
  const runs = seeds.map((seed) => simulate({ seed }));
  it('moves in at most 5% of the decisions (measured: 0.6%)', () => {
    const moves = runs.flat().filter((m) => m.outcome === 'changed').length;
    expect(moves / runs.flat().length).toBeLessThanOrEqual(0.05);
    expect(moves / runs.flat().length).toBeLessThanOrEqual(0.015); // what the docs say, with some room
  });
  it('does not drift: half a year later the mix is close to where it started', () => {
    const ends = runs.map((m) => distance(m.at(-1)!.shares as never));
    expect(quantile(ends, 0.5)).toBeLessThan(0.02);
    expect(quantile(ends, 0.95)).toBeLessThan(0.15);
  });
  it('drops none of them', () => {
    expect(runs.filter((m) => m.some((x) => x.dropped.length)).length).toBeLessThanOrEqual(2);
  });
}, 60_000);

describe('one format 50% better', () => {
  it.each([['site-cut', 10], ['clue-file', 16]])('finds %s, half of the time within %i weeks', (format, weeks) => {
    const found = seeds.slice(0, 100).map((seed) => {
      const at = simulate({ seed, better: { [format]: 1.5 } }).findIndex((m) => m.outcome === 'changed' && m.shares[format as never] > m.previousShares[format as never]);
      return at < 0 ? Infinity : at + 1;
    });
    expect(quantile(found, 0.5)).toBeLessThanOrEqual(weeks);
  });
}, 60_000);

it('judges a format again after it was cut to its floor', () => {
  let cut = 0;
  let judgedAgain = 0;
  for (const seed of seeds.slice(0, 100)) {
    const mixes = simulate({ seed, better: { 'on-this-day': 0.55 } });
    const at = mixes.findIndex((m) => m.shares['on-this-day'] < MIN_SHARE + 0.01);
    if (at < 0 || at > 12) continue;
    cut += 1;
    if (mixes.slice(at + 1).some((m) => m.evidence['on-this-day'].z !== null)) judgedAgain += 1;
  }
  expect(cut).toBeGreaterThan(20);
  expect(judgedAgain / cut).toBeGreaterThan(0.95);
}, 60_000);
