// The music bank: only listed pieces, only the approved bytes, and the planner's turns with them.
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memory } from '../../planner/memory.mjs';
import { bankMoods, mostBeats, trackName } from '../../planner/music.mjs';
import { bankFor } from '../../planner/plan.mjs';
import { cutsFor } from '../by-hand/series.mjs';
import { entryFor } from './add-to-bank.mjs';
import { BANK, addBankTrack, bankAsset, bankBeats, bankFaults, beginsAt, bankBytes, bankUrl, finished, firstBeat, renderBankTrack } from './bank.mjs';
import { listen } from './listen.mjs';
import { FRAME } from '../camera.mjs';
import { SR, loudness } from './dsp.mjs';
import { TRACKS } from './tracks.mjs';

const KINDS = ['week', 'clue', 'on-this-day', 'site-cut'];
const bytes = Buffer.from('a piece of our own');
const piece = (name: string, kinds: string[], more = {}) => ({
  name, title: name, feel: 'warm', kinds, bpm: 90, start: 0.03, seconds: 20,
  bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...more,
});
const listed = [...BANK];
beforeEach(() => void BANK.splice(0));
afterEach(() => {
  BANK.splice(0, BANK.length, ...listed);
  for (const name of Object.keys(TRACKS)) if (name.startsWith('bank.')) delete TRACKS[name as keyof typeof TRACKS];
});

it('lists only whole entries, each name once', () => {
  expect(new Set(listed.map(({ name }) => name)).size).toBe(listed.length);
  for (const entry of listed) {
    expect(entry.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(entry.kinds.length).toBeGreaterThan(0);
    expect(KINDS).toEqual(expect.arrayContaining(entry.kinds));
    expect(bankBeats(entry, 16)).toBeGreaterThanOrEqual(16);
  }
});

describe('a track of the bank', () => {
  it('is known by name and length, and refused when it is not listed or is shorter', () => {
    BANK.push(piece('porch', ['week']));
    expect(addBankTrack('bank.porch.28')).toMatchObject({ framesPerBeat: 20, beats: 28 });
    for (const name of ['bank.attic.28', 'bank.porch.32', 'bank.porch.27', 'bank.porch.12', 'bank.porch'])
      expect(() => addBankTrack(name)).toThrow(/no such track in the bank/);
  });

  it('gives a series reel its cuts at any length', () => {
    for (const beats of [16, 20, 28, 40]) {
      const cuts = [0, ...Object.values(cutsFor(beats)), beats];
      expect(cuts.every(Number.isInteger)).toBe(true);
      expect(cuts.slice(1).every((at, n) => at - cuts[n] >= 1)).toBe(true);
    }
  });

  it('plays only the approved bytes, from the folder or from the release', async () => {
    const entry = piece('porch', ['week']);
    const dir = mkdtempSync(path.join(os.tmpdir(), 'bank-test-'));
    try {
      const asked: string[] = [];
      const get = async (url: string) => (asked.push(url), new Response(bytes));
      expect(await bankBytes(entry, { dir, get })).toEqual(bytes);
      expect(asked).toEqual([bankUrl(entry)]);
      writeFileSync(path.join(dir, bankAsset(entry)), bytes);
      await bankBytes(entry, { dir, get });
      expect(asked).toHaveLength(1);
      writeFileSync(path.join(dir, bankAsset(entry)), 'a piece of our 0wn');
      await expect(bankBytes(entry, { dir, get })).rejects.toThrow(/not the approved "porch"/);
      const gone = async () => new Response('', { status: 404 });
      await expect(bankBytes(entry, { dir: '', get: gone })).rejects.toThrow(/HTTP 404/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** A soft chord with a knock on every beat, the first at `start`. */
const knocks = (bpm: number, start: number, seconds = 20) => {
  const bus = { l: new Float64Array(SR * seconds), r: new Float64Array(SR * seconds) };
  for (let i = 0; i < bus.l.length; i++) {
    const since = (i / SR - start) % (60 / bpm);
    const hit = i / SR < start ? 0 : Math.exp(-since * 30) * Math.sin(2 * Math.PI * 160 * since);
    bus.l[i] = bus.r[i] = 0.05 * Math.sin((2 * Math.PI * 330 * i) / SR) + 0.5 * hit;
  }
  return bus;
};

it('begins on a whole bar when the reel is short enough, else on the first beat', () => {
  const entry = piece('porch', ['week'], { start: 0.45, bar: 2.03 });
  expect(beginsAt(entry, 16)).toBe(2.03);
  expect(beginsAt(entry, 19.2)).toBe(0.45);
  expect(beginsAt(piece('attic', ['week']), 16)).toBe(0.03);
});

it('finds the first beat, levels the piece and fades its end', () => {
  expect(firstBeat(knocks(90, 0.3), 90)).toBeCloseTo(0.3, 1);
  const { bus } = finished(knocks(90, 0.1), 2.667);
  const loudest = (from: number) => bus.l.slice(from * SR, (from + 0.6) * SR).reduce((most, v) => Math.max(most, v), 0);
  expect(loudest(19.3)).toBeLessThan(loudest(17) / 2);
  expect(Math.abs(bus.l.at(-1) ?? 1)).toBeLessThan(0.001);
  expect(bus.l.reduce((most, v) => Math.max(most, Math.abs(v)), 0)).toBeLessThanOrEqual(0.881);
  expect(loudness(bus)).toBeLessThan(-12);
});

it('brings a quiet piece with sharp peaks up to the loudness the studio wants, without clipping', () => {
  // A soft bed under hard knocks: -20 LUFS or so with its peaks already at the ceiling, like the quietest pieces listed.
  const quiet = knocks(85, 0.02);
  for (const x of [quiet.l, quiet.r]) for (let i = 0; i < x.length; i++) x[i] *= 0.88 / 0.55;
  expect(loudness(quiet)).toBeLessThan(-17);
  const { bus, lufs } = finished(quiet, (4 * 60) / 85);
  expect(lufs).toBeGreaterThan(-14.5);
  expect(lufs).toBeLessThan(-13.5);
  expect(bus.l.reduce((most, v) => Math.max(most, Math.abs(v)), 0)).toBeLessThanOrEqual(0.881);
  const heard = listen({ bus, seconds: 20, beat: 60 / 85 });
  expect(bankFaults(heard).filter((fault) => /^(loudness|\d+ clipped|peak |crest)/.test(fault))).toEqual([]);
});

it('cuts the sound to whole frames, as long as the picture the cut makes', async () => {
  const fake = (bpm: number) => piece('porch', ['clue'], { bpm, seconds: 40 });
  const dir = mkdtempSync(path.join(os.tmpdir(), 'bank-frames-'));
  // ffmpeg as far as a cut needs it: `-t` seconds of sound, at the asked rate, as 32-bit floats.
  const tools = {
    ffmpeg: async (args: string[]) => {
      const seconds = Number(args[args.indexOf('-t') + 1]);
      const out = Buffer.alloc(Math.round(seconds * SR) * 8);
      for (let i = 0; i < out.length / 4; i++) out.writeFloatLE(0.2 * Math.sin(i / 7), i * 4);
      writeFileSync(args.at(-1) as string, out);
    },
  };
  try {
    writeFileSync(path.join(dir, bankAsset(fake(85.01))), bytes);
    for (const [bpm, beats] of [[85.01, 24], [67.98, 20], [70, 16], [89.95, 28]] as const) {
      BANK.splice(0, BANK.length, fake(bpm));
      for (const name of Object.keys(TRACKS)) if (name.startsWith('bank.')) delete TRACKS[name as keyof typeof TRACKS];
      const { framesPerBeat } = addBankTrack(`bank.porch.${beats}`);
      const frames = Math.round(beats * framesPerBeat);
      const { bus, seconds } = await renderBankTrack(`bank.porch.${beats}`, { tools, workDir: dir, dir });
      expect(seconds * FRAME.fps).toBeCloseTo(frames, 6);
      expect(bus.l.length).toBe((frames * SR) / FRAME.fps);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('does not list a piece without a proper name, tempo or format', () => {
  const given = { bytes, bus: knocks(90, 0.1), title: 'Porch', feel: 'warm' };
  expect(() => entryFor({ ...given, name: 'My Porch', kinds: [], bpm: 400 })).toThrow(/--name.*--bpm.*--kinds/);
  expect(() => entryFor({ ...given, name: 'porch', kinds: ['advert'], bpm: 90 })).toThrow(/--kinds is some of/);
  // Half a beat beside the first one.
  expect(() => entryFor({ ...given, name: 'porch', kinds: ['week'], bpm: 90, bar: 0.43 })).toThrow(/not on a beat/);
});

describe("the planner's turns", () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
  /** The pieces of the bank a run of reels gets, one a day. */
  const run = (kinds: string[]) => {
    const made: { id: string; date: string; kind: string; mood: string; stories: never[] }[] = [];
    kinds.forEach((kind, n) => {
      const mood = bankFor(kind, memory(made, day(n)), `${kind}${n}`)[0] ?? 'own';
      made.push({ id: `r${n}`, date: day(n), kind, mood, stories: [] });
    });
    return made.map(({ mood }) => mood);
  };

  it('never plays one twice in a row, and plays every other one before it comes back', () => {
    for (const name of ['a', 'b', 'c', 'd']) BANK.push(piece(name, ['site-cut']));
    const moods = run(Array(12).fill('site-cut'));
    for (let n = 0; n + 4 <= moods.length; n++) expect(new Set(moods.slice(n, n + 4)).size).toBe(4);
  });

  it('leaves the only piece out the next time, and keeps to the formats a piece suits', () => {
    BANK.push(piece('calm', ['week']), piece('drums', ['clue']));
    expect(run(['week', 'week', 'week'])).toEqual(['bank.calm', 'own', 'bank.calm']);
    expect(bankMoods('week')).toEqual(['bank.calm']);
    expect(run(['on-this-day'])).toEqual(['own']);
  });

  it('looks ahead too, and remembers what a reel made by hand played', () => {
    BANK.push(piece('a', ['clue']), piece('b', ['clue']));
    const next = { id: 'x', date: day(6), kind: 'by-hand', track: 'bank.a.28', stories: [] };
    expect(bankFor('clue', memory([next], day(5)), 's')).toEqual(['bank.b']);
  });

  it('names the track by its length, within the piece', () => {
    BANK.push(piece('a', ['clue']));
    expect(mostBeats('bank.a')).toBe(28);
    expect(trackName({ mood: 'bank.a', beats: 24 } as never)).toBe('bank.a.24');
  });
});
