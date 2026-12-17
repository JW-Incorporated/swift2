// The real list of approved pieces: every format has a family to draw from, and a reel never repeats its neighbour.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { memory } from '../../planner/memory.mjs';
import { bankMoods } from '../../planner/music.mjs';
import { bankFor } from '../../planner/plan.mjs';
import { BANK, bankBeats } from './bank.mjs';

const FAMILIES = ['calm round-up', 'cosy indie-folk', 'warm country-pop', 'dark dramatic pop'];
const KINDS = ['week', 'clue', 'on-this-day', 'site-cut'];
const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
const run = (kind: string, count: number) => {
  const made: { id: string; date: string; kind: string; mood: string; stories: never[] }[] = [];
  for (let n = 0; n < count; n++) {
    const mood = bankFor(kind, memory(made, day(n)), `${kind}${n}`)[0] ?? 'own';
    made.push({ id: `r${n}`, date: day(n), kind, mood, stories: [] });
  }
  return made.map(({ mood }) => mood);
};

describe('the approved bank', () => {
  it('names a family for every piece, and has 3 to 5 in each of the four', () => {
    for (const { family } of BANK) expect(FAMILIES).toContain(family);
    for (const family of FAMILIES) expect(BANK.filter((e) => e.family === family).length).toBeGreaterThanOrEqual(3);
    expect(BANK.length).toBe(18);
  });

  it('begins each piece on a beat, and piano-and-cello after its low piano opening', () => {
    for (const { name, start, bar = start, bpm } of BANK) {
      const beats = (bar - start) / (60 / bpm);
      expect(Math.abs(beats - Math.round(beats)) * (60 / bpm), name).toBeLessThanOrEqual(0.04);
    }
    // From its first beat its cuts measure -33 dB of presence, under the -32 the studio refuses as dull; from bar 2, -27 to -23.
    const cello = BANK.find(({ name }) => name === 'piano-and-cello')!;
    expect((cello.bar - cello.start) * (cello.bpm / 60)).toBeCloseTo(4, 1);
  });

  it('gives every format at least four pieces that are long enough for a reel', () => {
    for (const kind of KINDS) {
      const own = BANK.filter(({ kinds }) => kinds.includes(kind));
      expect(own.length, kind).toBeGreaterThanOrEqual(4);
      for (const entry of own) expect(bankBeats(entry, 16)).toBeGreaterThanOrEqual(16);
    }
  });

  it('keeps the tracks the Blank Spaces series names', () => {
    const text = readFileSync(new URL('../../lib/blank-spaces-series.mjs', import.meta.url), 'utf8');
    for (const [, name, beats] of text.matchAll(/'bank\.([a-z0-9-]+)\.(\d+)'/g)) {
      const entry = BANK.find((e) => e.name === name);
      expect(entry, name).toBeDefined();
      expect(Number(beats)).toBeLessThanOrEqual(bankBeats(entry as never));
    }
  });

  it('never repeats a neighbour and plays every piece of a format before one comes back', () => {
    for (const kind of KINDS) {
      const moods = run(kind, 40);
      const size = bankMoods(kind).length;
      moods.slice(1).forEach((mood, n) => expect(mood).not.toBe(moods[n]));
      for (let n = 0; n + size <= moods.length; n++) expect(new Set(moods.slice(n, n + size)).size, `${kind} ${n}`).toBe(size);
      const counts = bankMoods(kind).map((m) => moods.filter((x) => x === m).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    }
  });

  it('skips a piece that only a hand-made reel played, which is recorded by its track', () => {
    for (const kind of KINDS) {
      const [first] = bankFor(kind, memory([], day(5)), 's');
      const byHand = { id: 'h', date: day(4), kind: 'by-hand', track: `${first}.28`, stories: [] };
      const next = bankFor(kind, memory([byHand], day(5)), 's');
      expect(next).not.toContain(first);
      expect(next.length).toBe(bankMoods(kind).length - 1);
      const ahead = { ...byHand, date: day(6) };
      expect(bankFor(kind, memory([ahead], day(5)), 's')).not.toContain(first);
    }
  });

  it('keeps a mixed run of on-this-day and site-cut, which share pieces, off its neighbours', () => {
    const made: { id: string; date: string; kind: string; mood: string; stories: never[] }[] = [];
    for (let n = 0; n < 40; n++) {
      const kind = n % 3 === 0 ? 'on-this-day' : 'site-cut';
      const mood = bankFor(kind, memory(made, day(n)), `${kind}${n}`)[0] ?? 'own';
      made.push({ id: `r${n}`, date: day(n), kind, mood, stories: [] });
    }
    made.slice(1).forEach(({ mood }, n) => expect(mood).not.toBe(made[n].mood));
    expect(made.some(({ mood }) => mood === 'own')).toBe(false);
  });
});
