// The music bank: finished pieces of our own that the owner approved by ear, next to the tracks the studio
// plays itself. bank.json lists them and is all that git holds; the files are assets of the release that
// also keeps the reels (lib/reel-store.mjs), and every read is held to the listed size and sha256.
//
// A track's name is its whole recipe, `bank.<name>.<beats>`, so a timeline that names it can be rendered again.
// `add-to-bank.mjs` writes an entry:
//   { name, title, family?, feel, kinds, bpm, start, bar?, seconds, cuts?, bytes, sha256 }
// `kinds`: the planner's formats it suits. `start`: the second its first beat falls on. `bar`: the second its
// first whole bar falls on, where a reel begins that is short enough to. `family` and `cuts` (the maker's fade
// points for 12 s and 15 s reels, `{ seconds, fadeFrom, fadeTo }`) are optional notes copied from the piece's own
// .json by hand; nothing reads them, and add-to-bank.mjs does not write `cuts`.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REEL_RELEASE_TAG, REEL_REPO } from '../../lib/reel-store.mjs';
import { FRAME } from '../camera.mjs';
import { SR, limit, loudness } from './dsp.mjs';
import { faults } from './listen.mjs';
import { TRACKS } from './tracks.mjs';

/** Open on purpose, like TRACKS: a test brings its own. */
export const BANK = JSON.parse(readFileSync(new URL('./bank.json', import.meta.url), 'utf8'));

const NAME = /^bank\.([a-z0-9]+(?:-[a-z0-9]+)*)\.(\d+)$/;
const MOST_BEATS = 64;
export const inBank = (name) => String(name).startsWith('bank.');
export const bankAsset = ({ name, sha256 }) => `music-${name}-${sha256.slice(0, 12)}.mp3`;
export const bankUrl = (entry) =>
  `https://github.com/${REEL_REPO}/releases/download/${REEL_RELEASE_TAG}/${bankAsset(entry)}`;
/** Frames per beat; not a whole number for most, so a cut lands within half a frame of its beat. */
export const bankFrames = ({ bpm }) => (60 * FRAME.fps) / bpm;
/** The most beats, in whole bars, that fit in `seconds` of it. */
export const bankBeats = (entry, seconds = entry.seconds) =>
  Math.min(
    MOST_BEATS,
    Math.floor((Math.min(seconds, entry.seconds - entry.start) * entry.bpm) / 60 / 4 + 1e-6) * 4,
  );

/** Makes `bank.<name>.<beats>` known to the studio. Throws for a piece that is not in the bank, or is shorter. */
export function addBankTrack(full) {
  if (Object.hasOwn(TRACKS, full)) return TRACKS[full];
  const [, name, beats] = NAME.exec(full) ?? [];
  const entry = BANK.find((track) => track.name === name);
  if (!entry || beats % 4 || beats < 16 || beats > bankBeats(entry))
    throw new Error(`no such track in the bank: ${full}`);
  TRACKS[full] = {
    title: entry.title,
    mood: entry.feel,
    framesPerBeat: bankFrames(entry),
    beats: Number(beats),
    marks: { hook: 0, end: Number(beats) - 4 },
    bank: entry,
  };
  return TRACKS[full];
}

const same = (bytes, { bytes: size, sha256 }) =>
  bytes.length === size && createHash('sha256').update(bytes).digest('hex') === sha256;

/** The approved bytes: from `dir` when the file is there, else from the release. Any other bytes are refused. */
export async function bankBytes(entry, { dir = process.env.REEL_MUSIC_DIR, get = fetch } = {}) {
  const here = dir && path.join(dir, bankAsset(entry));
  const from = here && existsSync(here) ? here : bankUrl(entry);
  let bytes;
  if (from === here) bytes = await readFile(here);
  else {
    const res = await get(from, { signal: globalThis.AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`the music could not be loaded from ${from}: HTTP ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (!same(bytes, entry)) throw new Error(`the file at ${from} is not the approved "${entry.name}"`);
  return bytes;
}

/** Interleaved 32-bit floats to the studio's two channels. */
export function channels(pcm) {
  const bus = { l: new Float64Array(pcm.length / 8), r: new Float64Array(pcm.length / 8) };
  for (let i = 0; i < bus.l.length; i++) {
    bus.l[i] = pcm.readFloatLE(i * 8);
    bus.r[i] = pcm.readFloatLE(i * 8 + 4);
  }
  return bus;
}

/** What a piece the owner approved by ear may still not be. Its shape and how tightly it is played are his call. */
export const bankFaults = (heard) =>
  faults(heard).filter((fault) => !/^(no shape|hits sit)/.test(fault));

/** The second a reel of that many seconds begins on: the first whole bar, or the first beat when that leaves too little. */
export const beginsAt = ({ start, bar = start, seconds: all }, seconds) => (bar + seconds <= all ? bar : start);

/**
 * Seconds of whole frames for that many beats, rounded as the cut rounds them (timeline.mjs): sound that ends
 * inside the last frame makes ffmpeg's -shortest drop that frame.
 */
export const wholeFrames = (beats, beat) => Math.round(beats * beat * FRAME.fps) / FRAME.fps;

/** Exactly `seconds` of sound: silence after a piece that ran out, nothing past the end. */
export function sized(bus, seconds) {
  const size = Math.round(seconds * SR);
  const to = (x) => (x.length === size ? x : Float64Array.from({ length: size }, (_, i) => x[i] ?? 0));
  return { l: to(bus.l), r: to(bus.r) };
}

/** The piece cut to the length its name says, at the studio's loudness, with an end: what renderTrack gives. */
export async function renderBankTrack(full, { tools, workDir, beats: wanted, ...where }) {
  const { bank: entry, framesPerBeat, beats, marks } = addBankTrack(full);
  const beat = framesPerBeat / FRAME.fps;
  const seconds = wholeFrames(wanted ?? beats, beat);
  const [file, raw] = ['bank.mp3', 'bank.f32'].map((name) => path.join(workDir, name));
  await writeFile(file, await bankBytes(entry, where));
  const cut = ['-ss', String(beginsAt(entry, seconds)), '-t', String(seconds)];
  await tools.ffmpeg(['-i', file, ...cut, '-f', 'f32le', '-ar', String(SR), '-ac', '2', raw]);
  const bus = sized(channels(await readFile(raw)), seconds);
  await Promise.all([file, raw].map((name) => rm(name, { force: true })));
  return { ...finished(bus, 4 * beat), seconds, beat, marks };
}

/** The loudness a reel plays at, and the sample peak it may reach: 1 dB of room for the codec. */
export const LEVEL = Object.freeze({ lufs: -14, peak: 0.88 });

/**
 * -14 LUFS under the peak, then an end: the last bar is struck, rings and is gone by the last frame. A quiet piece
 * with sharp peaks reaches it only when those peaks are held down, so a lookahead limiter takes them; the level is
 * measured again after each pass, as the limiter lowers it. The fade comes last, so nothing lifts its tail.
 */
export function finished(bus, bar) {
  const size = bus.l.length;
  const tail = Math.max(0.5, bar - 0.15) * SR;
  const soft = 0.004 * SR;
  for (let pass = 0; pass < 6; pass++) {
    const lufs = loudness(bus);
    if (pass && Math.abs(lufs - LEVEL.lufs) < 0.1) break;
    const gain = 10 ** ((LEVEL.lufs - lufs) / 20);
    for (const x of [bus.l, bus.r]) for (let i = 0; i < size; i++) x[i] *= gain;
    limit(bus, LEVEL.peak);
  }
  for (const x of [bus.l, bus.r])
    for (let i = 0; i < size; i++)
      x[i] *= Math.min(1, i / soft) * Math.sin((Math.PI / 2) * Math.min(1, (size - 1 - i) / tail));
  return { bus, lufs: loudness(bus) };
}

/**
 * The second the first beat falls on: where, through the whole piece, a comb at its tempo meets the most
 * attacks. Encoders and players add a few hundredths, and a cut that misses by that looks late.
 */
export function firstBeat(bus, bpm) {
  const hop = SR / 100;
  const loud = Array.from({ length: Math.floor(bus.l.length / hop) }, (_, i) => {
    let sum = 0;
    for (let n = i * hop; n < (i + 1) * hop; n++) sum += (bus.l[n] + bus.r[n]) ** 2;
    return Math.sqrt(sum);
  });
  const rise = loud.map((v, i) => Math.max(0, v - (loud[i - 1] ?? 0)));
  const per = 6000 / bpm;
  let best = { at: 0, score: -1 };
  for (let at = 0; at < per; at++) {
    let score = 0;
    let count = 0;
    for (let t = at; t < rise.length - 200; t += per, count++)
      score += Math.max(...[-1, 0, 1].map((near) => rise[Math.round(t) + near] ?? 0));
    if (score / count > best.score) best = { at, score: score / count };
  }
  return best.at / 100;
}

