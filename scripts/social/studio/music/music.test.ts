// The studio's music: fit to publish, repeatable, and new with every seed.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { band } from './instruments.mjs';
import { faults, listen } from './listen.mjs';
import { TRACKS, playScore, renderTrack, trackMarks } from './tracks.mjs';

const moods = Object.keys(TRACKS);
const PITCH_FIRST = ['pluck', 'piano', 'chime'];
const PITCHED = [...PITCH_FIRST, 'saws', 'pad', 'keys', 'bass', 'sub'];

/** Every note and every hit of a piece, as "when:what", without rendering sound. */
function written(name: string, seed?: number) {
  const notes = new Set<string>();
  const hits = new Set<string>();
  const players = Object.fromEntries(
    Object.keys(band(1)).map((who) => [
      who,
      (_bus: unknown, at: number, a: number, b: number | number[]) => {
        const when = Math.round(at * 48);
        if (!PITCHED.includes(who)) hits.add(`${when}:${who}`);
        else
          for (const note of [PITCH_FIRST.includes(who) ? a : b].flat())
            notes.add(`${when}:${note}`);
      },
    ]),
  );
  playScore(name, seed, players, { bus: {}, beat: (x: number) => x, hits: [] });
  return { notes, hits };
}
const shared = (a: Set<string>, b: Set<string>) => {
  const both = [...a].filter((x) => b.has(x)).length;
  return both / (a.size + b.size - both);
};

describe.each(moods)('%s', (name) => {
  it('is fit to publish as written', () => {
    expect(faults(listen(renderTrack(name)))).toEqual([]);
  });

  it.each([7, 481, 1989])('is fit to publish with seed %i', { timeout: 30_000 }, (seed) => {
    expect(faults(listen(renderTrack(name, seed)))).toEqual([]);
  });

  it('is another piece with another seed: notes, drums and shape', () => {
    const pieces = Array.from({ length: 12 }, (_, n) => written(name, n + 1));
    const pairs = pieces.flatMap((a, i) => pieces.slice(i + 1).map((b) => [a, b]));
    const mean = (of: (pair: (typeof pairs)[number]) => number) =>
      pairs.reduce((sum, pair) => sum + of(pair), 0) / pairs.length;
    expect(Math.max(...pairs.map(([a, b]) => shared(a.notes, b.notes)))).toBeLessThan(0.6);
    expect(mean(([a, b]) => shared(a.notes, b.notes))).toBeLessThan(0.15);
    expect(mean(([a, b]) => shared(a.hits, b.hits))).toBeLessThan(0.75);
    const shapes = Array.from({ length: 12 }, (_, n) => JSON.stringify(trackMarks(name, n + 1)));
    expect(new Set(shapes).size).toBeGreaterThan(1);
  });

  it('gives the marks without playing, inside the track', () => {
    for (const seed of [undefined, 1, 2, 3]) {
      const marks = Object.values<number>(trackMarks(name, seed));
      expect(marks).toEqual([...marks].sort((a, b) => a - b));
      expect(marks.at(-1)).toBeLessThan(TRACKS[name as keyof typeof TRACKS].beats);
    }
  });
});

it('gives the same samples for the same seed', { timeout: 30_000 }, () => {
  const first = renderTrack('glasshouse', 13);
  const again = renderTrack('glasshouse', 13);
  expect(Buffer.from(first.bus.l.buffer).equals(Buffer.from(again.bus.l.buffer))).toBe(true);
  expect(Buffer.from(first.bus.r.buffer).equals(Buffer.from(again.bus.r.buffer))).toBe(true);
  expect(first.marks).toEqual(trackMarks('glasshouse', 13));
});

it('never gives two committed reels the same piece', () => {
  const dir = path.join(import.meta.dirname, '../reels');
  const pieces = readdirSync(dir).map((file) => {
    const { track, seed } = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    return `${track} ${seed ?? 'as written'}`;
  });
  expect(new Set(pieces).size).toBe(pieces.length);
});
