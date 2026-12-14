// Music for planned reels: nine moods, each a small score that takes a key, a chord loop, a tune
// seed and a length. No two pieces need share a track, and every one is still our own code playing
// our own notes: no samples, no model, nothing of hers. The studio masters and measures them.
//
// A track's name is its whole recipe, "mood.key.loop.seed.beats", so a timeline that names it can
// always be rendered again.
import { rng } from '../studio/music/dsp.mjs';
import { BANK, addBankTrack, bankBeats, bankFrames, inBank } from '../studio/music/bank.mjs';
import { TRACKS } from '../studio/music/tracks.mjs';

const range = (n, from = 0) => Array.from({ length: n }, (_, i) => i + from);

/** Chord loops as [semitones above the key, quality], one chord a bar. Plain harmony in common use. */
const LOOPS = {
  bright: [
    [[5, 'maj7'], [7, 'sus'], [9, 'min7'], [0, 'maj']],
    [[0, 'add9'], [9, 'min7'], [5, 'maj7'], [7, 'maj']],
    [[0, 'maj7'], [4, 'min7'], [5, 'maj7'], [7, 'sus']],
  ],
  tender: [
    [[0, 'add9'], [7, 'maj'], [2, 'min7'], [5, 'maj7']],
    [[9, 'min7'], [5, 'maj7'], [0, 'add9'], [4, 'min7']],
    [[5, 'add9'], [0, 'maj'], [2, 'min7'], [7, 'sus']],
  ],
  dark: [
    [[0, 'min7'], [8, 'maj7'], [3, 'maj'], [10, 'sus']],
    [[0, 'min'], [5, 'min7'], [8, 'maj7'], [7, 'min7']],
    [[0, 'min7'], [3, 'maj7'], [5, 'min'], [8, 'maj']],
  ],
  // No sevenths: folded into one octave they rub against the root, and a quiet piece has nothing to hide that behind.
  still: [
    [[0, 'add9'], [9, 'min'], [5, 'add9'], [7, 'sus']],
    [[5, 'maj'], [0, 'add9'], [9, 'min'], [7, 'maj']],
    [[0, 'maj'], [5, 'add9'], [2, 'min'], [7, 'sus']],
  ],
};
const QUALITY = {
  maj: [0, 4, 7, 12], min: [0, 3, 7, 12], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], add9: [0, 4, 7, 14], sus: [0, 5, 7, 12],
};

/** Notes of a chord folded into one octave and a half above `floor`, so loops move by small steps. */
const voiced = (key, [root, quality], floor) =>
  QUALITY[quality].map((n) => { let m = 48 + key + root + n; while (m >= floor + 14) m -= 12; while (m < floor) m += 12; return m; }).sort((a, b) => a - b);
const low = (key, [root]) => { let m = 24 + key + root; while (m > 38) m -= 12; while (m < 27) m += 12; return m; };

const RHYTHMS = [[0, 0.75, 1.5, 2.5], [0, 0.5, 1.5, 2, 3], [0, 1, 1.75, 2.5, 3.25], [0.5, 1, 2, 2.75], [0, 0.75, 1.25, 2, 3.5]];

/** A two-bar tune on chord notes that answers itself: the same shape again, with its last note moved. */
function tuneFor(random, chords) {
  const rhythm = RHYTHMS[Math.floor(random() * RHYTHMS.length)];
  const shape = rhythm.map(() => Math.floor(random() * 4));
  return (bar) => {
    const chord = chords[bar % chords.length];
    return rhythm.map((x, i) => [bar * 4 + x, chord[(shape[i] + (bar % 2 && i === rhythm.length - 1 ? 1 : 0)) % chord.length]]);
  };
}

/** The last bar: one big hit that rings out, the same in every mood. */
function ending({ b, bus, beat, hits }, end, chord, root, { lead = 'saws' } = {}) {
  b.kick(bus.drums, beat(end), { gain: 1 });
  hits.push(beat(end));
  b.impact(bus.fx, beat(end), { gain: 0.5 });
  if (lead === 'saws') b.saws(bus.music, beat(end), beat(2.4), chord, { gain: 1.05, open: 6000, shut: 700, sweep: 0.8, release: 0.6 });
  else b.keys(bus.keys, beat(end), beat(3), chord, { gain: 1.7, strum: 0.02 });
  b.bass(bus.bass, beat(end), beat(2), root, { gain: 0.8 });
  for (const [i, n] of chord.entries()) b.chime(bus.sparkle, beat(end + 0.5 + i / 4), n + 24, { gain: 0.4, pan: i / 2 - 0.75 });
}

/** Each mood plays bars 0 .. bars-2 and leaves the last to `ending`, or to its own `close` when it has one. `lift` is the bar where it opens up. */
const MOODS = {
  mirrorball: {
    feel: 'bright', framesPerBeat: 15, duckDepth: 0.6, room: 1.5, loop: 'bright',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      const gap = bar === lift - 1;
      for (const x of gap ? [0, 1] : range(4)) { b.kick(bus.drums, at(x), { gain: 0.95 }); hits.push(at(x)); }
      for (const x of gap ? [1] : [1, 3]) b.clap(bus.drums, at(x), { gain: big ? 0.6 : 0.48 });
      for (const x of range(gap ? 2 : 4)) b.hat(bus.drums, at(x + 0.5), { gain: 0.32, decay: big ? 0.09 : 0.05 });
      for (const x of [0, 0.75, 1.5, 2.25, 3, 3.5]) if (!gap || x < 2) b.saws(bus.music, at(x), beat(0.32), chord, { gain: 0.9, open: big ? 6500 : 3000, shut: 500, sweep: 0.16 });
      for (const [x, up] of [[0, 0], [0.5, 12], [1.25, 0], [1.75, 12], [2.5, 0], [3, 7], [3.5, 12]]) if (!gap || x < 2) b.bass(bus.bass, at(x), beat(0.32), root + up, { gain: 0.8 });
      for (const [x, n] of tune(bar)) b.pluck(bus.sparkle, beat(x), n + 12, { gain: 0.55, pan: x % 1 ? 0.4 : -0.4, seconds: 1.2 });
      if (gap) b.riser(bus.fx, at(1.5), beat(2.5), { gain: 0.5 });
    },
  },
  'late-train': {
    feel: 'late and skipping', framesPerBeat: 14, duckDepth: 0.4, room: 1.2, loop: 'dark', lead: 'keys',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x + (Math.round(x * 4) % 2 ? 0.045 : 0));
      const gap = bar === lift - 1;
      for (const x of gap ? [0] : [0, 2.5]) { b.kick(bus.drums, at(x), { gain: 0.95, decay: 0.17, low: 50 }); hits.push(at(x)); }
      for (const x of gap ? [1] : [1, 3]) { b.snare(bus.drums, at(x), { gain: 0.6 }); b.clap(bus.drums, at(x), { gain: 0.25, tone: 1900, decay: 0.07 }); }
      for (const s of range(gap ? 8 : 16)) b.hat(bus.drums, at(s / 4), { gain: [0.1, 0.06, 0.3, 0.09][s % 4], decay: 0.025, pan: s % 2 ? 0.3 : -0.1 });
      for (const [x, len, up] of [[0, 0.5, 0], [0.75, 0.2, 12], [1.5, 0.4, 0], [2.25, 0.2, 7], [2.75, 0.4, 12], [3.5, 0.3, 10]]) if (!gap || x < 2) b.bass(bus.bass, at(x), beat(len), root + up, { gain: 0.85, cutoff: 700, grit: 0.28 });
      for (const [x, len] of bar === 0 || gap ? [[0, 1.6]] : [[0, 0.7], [1.5, 0.35], [2.75, 0.8]]) b.keys(bus.keys, at(x), beat(len), [...chord, chord[1] + 12], { gain: bar >= lift ? 1.2 : 0.85 });
      if (bar > 0) for (const [x, n] of tune(bar)) b.chime(bus.sparkle, beat(x), n + 12, { gain: 0.45, pan: 0.2, seconds: 1 });
      if (gap) b.riser(bus.fx, at(1.5), beat(2.5), { gain: 0.36 });
    },
  },
  lantern: {
    feel: 'dark, then open', framesPerBeat: 20, duckDepth: 0.35, room: 2.6, loop: 'dark',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      for (const x of range(8)) b.tick(bus.drums, at(x / 2), { gain: x % 2 ? 0.26 : 0.45, high: x % 2 === 1, pan: x % 2 ? 0.45 : -0.45 });
      b.kick(bus.drums, at(0), { gain: big ? 1 : 0.75 }); hits.push(at(0));
      if (big) { b.kick(bus.drums, at(2.5), { gain: 0.8 }); hits.push(at(2.5)); b.clap(bus.drums, at(2), { gain: 0.6, decay: 0.18 }); for (const s of range(16)) b.hat(bus.drums, at(s / 4), { gain: s % 4 === 2 ? 0.28 : 0.12, decay: 0.025 }); }
      else b.kick(bus.drums, at(0.3), { gain: 0.45, punch: 0.3, low: 40, decay: 0.12 });
      b.sub(bus.bass, at(0), beat(2.3), root, { gain: big ? 0.75 : 0.5 });
      if (big) b.saws(bus.music, at(0), beat(3.6), chord.map((n) => n + 12), { gain: 0.95, open: 5000, shut: 1300, sweep: 1, attack: 0.02, release: 0.1 });
      else b.pad(bus.music, at(0), beat(3.8), chord, { gain: 0.8, from: 250, to: 1100, attack: 0.05, release: 0.2 });
      for (const [x, n] of tune(bar)) b.piano(bus.keys, beat(x), n + (big ? 12 : 0), { gain: 0.95, soft: big ? 0.5 : 0.9 });
      if (bar === lift - 1) b.riser(bus.fx, at(2), beat(2), { gain: 0.5, to: 10_000 });
    },
  },
  'music-box': {
    feel: 'small and fond', framesPerBeat: 18, duckDepth: 0.25, room: 2.2, loop: 'tender', lead: 'keys',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      for (const s of range(8)) b.chime(bus.sparkle, at(s / 2), chord[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12, { gain: s % 2 ? 0.28 : 0.42, pan: s % 2 ? 0.5 : -0.5, seconds: 1.4 });
      b.keys(bus.keys, at(0), beat(3.6), chord, { gain: 0.95, strum: 0.03 });
      b.bass(bus.bass, at(0), beat(1.6), root + 12, { gain: 0.6, cutoff: 500, grit: 0.15 });
      b.bass(bus.bass, at(2), beat(1.4), root + 12, { gain: 0.5, cutoff: 500, grit: 0.15 });
      b.kick(bus.drums, at(0), { gain: big ? 0.85 : 0.55, punch: 0.5 }); hits.push(at(0));
      if (big) { b.kick(bus.drums, at(2.5), { gain: 0.6, punch: 0.5 }); for (const x of [1, 3]) b.clap(bus.drums, at(x), { gain: 0.4, tone: 1300 }); }
      else for (const x of [1, 3]) b.rim(bus.drums, at(x), { gain: 0.35 });
      for (const s of range(16)) b.shaker(bus.drums, at(s / 4), { gain: [0.2, 0.09, 0.15, 0.1][s % 4] * (big ? 1.2 : 0.8) });
      if (bar > 0) for (const [x, n] of tune(bar)) b.piano(bus.keys, beat(x), n + 12, { gain: 0.75, soft: 0.5 });
    },
  },
  'neon-drive': {
    feel: 'driving', framesPerBeat: 16, duckDepth: 0.5, room: 1.9, loop: 'dark',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      const gap = bar === lift - 1;
      for (const x of gap ? [0] : [0, 2]) { b.kick(bus.drums, at(x), { gain: 1 }); hits.push(at(x)); }
      for (const x of gap ? [] : [1, 3]) { b.snare(bus.drums, at(x), { gain: 0.7, pitch: 170, decay: 0.2 }); b.clap(bus.drums, at(x), { gain: 0.3, decay: 0.16 }); }
      for (const s of range(8)) { if (!gap || s < 4) b.bass(bus.bass, at(s / 2), beat(0.36), root + (s % 4 === 3 ? 12 : 0), { gain: 0.82, cutoff: 1100, grit: 0.45 }); b.hat(bus.drums, at(s / 2), { gain: s % 2 ? 0.26 : 0.14, decay: 0.03 }); }
      b.pad(bus.music, at(0), beat(3.9), chord, { gain: 1, from: big ? 1800 : 600, to: big ? 4200 : 1700, attack: 0.03, release: 0.12 });
      for (const [x, n] of tune(bar)) b.saws(bus.sparkle, beat(x), beat(0.3), [n + 12, n + 24], { gain: big ? 0.6 : 0.4, open: 5000, shut: 1200, width: 0.5 });
      if (gap) for (const s of range(8)) b.snare(bus.drums, at(2 + s / 4), { gain: 0.16 + s * 0.05 });
    },
  },
  porchlight: {
    feel: 'warm, plucked', framesPerBeat: 18, duckDepth: 0.2, room: 1.4, loop: 'tender', lead: 'keys',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      const pick = [0, 2, 3, 1, 2, 3, 1, 2];
      for (const s of range(8)) b.pluck(bus.sparkle, at(s / 2), chord[pick[s]], { gain: s % 4 === 0 ? 0.85 : 0.6, pan: s % 2 ? 0.35 : -0.35, seconds: 1.5, bright: 0.65 });
      for (const n of chord) b.pluck(bus.sparkle, at(big ? 2 : 0) + (n % 5) * 0.006, n + 12, { gain: 0.35, seconds: 1.5 });
      b.bass(bus.bass, at(0), beat(1.7), root + 12, { gain: 0.65, cutoff: 600, grit: 0.2 });
      b.bass(bus.bass, at(2), beat(1.4), root + 19, { gain: 0.5, cutoff: 600, grit: 0.2 });
      if (bar > 0) { b.kick(bus.drums, at(0), { gain: big ? 1 : 0.8, punch: 0.6 }); hits.push(at(0)); }
      if (big) b.pad(bus.music, at(0), beat(3.8), chord, { gain: 0.8, from: 900, to: 2600, attack: 0.1, release: 0.15 });
      if (bar > 0) { b.kick(bus.drums, at(2), { gain: 0.6, punch: 0.6 }); for (const x of [1, 3]) b.clap(bus.drums, at(x), { gain: big ? 0.55 : 0.35, tone: 1200, decay: 0.09 }); }
      for (const s of range(16)) b.shaker(bus.drums, at(s / 4), { gain: [0.18, 0.07, 0.14, 0.08][s % 4] });
      if (bar > 0) for (const [x, n] of tune(bar)) b.keys(bus.keys, beat(x), beat(0.6), [n + 12], { gain: 0.9 });
    },
  },
  'front-row': {
    feel: 'big and stomping', framesPerBeat: 12, duckDepth: 0.4, room: 1.7, loop: 'bright',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      const gap = bar === lift - 1;
      for (const x of gap ? [0] : [0, 1.5, 3.25]) { b.kick(bus.drums, at(x), { gain: 1 }); hits.push(at(x)); b.sub(bus.bass, at(x), beat(1), root, { gain: 0.7 }); }
      if (!gap) { b.snare(bus.drums, at(2), { gain: 0.8, decay: 0.16 }); b.clap(bus.drums, at(2), { gain: 0.6, decay: 0.14 }); }
      for (const s of range(gap ? 8 : 16)) b.hat(bus.drums, at(s / 4), { gain: s % 2 ? 0.1 : 0.24, decay: 0.022, pan: s % 4 ? 0.2 : -0.2 });
      for (const [x, len] of [[0, 1.2], [1.5, 1.2], [3, 0.8]]) b.saws(bus.music, at(x), beat(len), chord, { gain: big ? 1.05 : 0.75, open: big ? 6200 : 2400, shut: 700, sweep: 0.3 });
      for (const [x, n] of tune(bar)) (big ? b.pluck : b.chime)(bus.sparkle, beat(x), n + 12, { gain: 0.55, pan: x % 1 ? 0.4 : -0.4, seconds: 1 });
      if (gap) { b.riser(bus.fx, at(1), beat(3), { gain: 0.5 }); for (const s of range(6)) b.snare(bus.drums, at(2.5 + s / 4), { gain: 0.2 + s * 0.06 }); }
    },
  },
  daylight: {
    feel: 'light on its feet', framesPerBeat: 15, duckDepth: 0.55, room: 1.6, loop: 'bright', lead: 'keys',
    bar({ b, bus, beat, hits }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const big = bar >= lift;
      const gap = bar === lift - 1;
      for (const x of gap ? [0] : range(4)) { b.kick(bus.drums, at(x), { gain: 0.9 }); hits.push(at(x)); b.hat(bus.drums, at(x + 0.5), { gain: 0.34, decay: big ? 0.1 : 0.05 }); }
      if (!gap) for (const x of [1, 3]) b.clap(bus.drums, at(x), { gain: 0.5 });
      for (const x of [0, 0.75, 1.5, 2.5, 3.25]) for (const n of chord) b.piano(bus.keys, at(x), n + 12, { gain: 0.5, seconds: 0.9, soft: 0.3 });
      for (const [x, up] of [[0.5, 0], [1, 12], [1.5, 0], [2.5, 0], [3, 12], [3.5, 7]]) if (!gap) b.bass(bus.bass, at(x), beat(0.35), root + up, { gain: 0.8 });
      if (big) b.pad(bus.music, at(0), beat(3.9), chord, { gain: 0.7, from: 1200, to: 4000, attack: 0.1, release: 0.1 });
      for (const [x, n] of tune(bar)) b.chime(bus.sparkle, beat(x), n + 12, { gain: big ? 0.5 : 0.34, pan: x % 1 ? 0.5 : -0.5 });
      if (gap) b.riser(bus.fx, at(1), beat(3), { gain: 0.45 });
    },
  },
  // For reading along, in a quiet folk room: a picked guitar, a felt piano, a warm pad. No drums, nothing that ducks, trembles,
  // rises or drops, and a last chord that is the first one again, so it loops.
  'slow-morning': {
    feel: 'calm', framesPerBeat: 25, duckDepth: 0, room: 2.8, loop: 'still',
    bar({ b, bus, beat }, bar, { chord, root, lift, tune }) {
      const at = (x) => beat(bar * 4 + x);
      const open = bar >= lift;
      b.pad(bus.music, at(0), beat(3.8), chord, { gain: open ? 0.26 : 0.2, from: 500, to: open ? 1500 : 1000, attack: 0.9, release: 1 });
      b.keys(bus.keys, at(0), beat(3.4), chord, { gain: 0.16, bell: 0.3, tremolo: 0 });
      // Thumb and fingers: the low string on the beat, the chord picked between, the one steady thing to lean on.
      const picked = [root + 12, chord[1], chord[0], chord[2], root + 19, chord[3], chord[1], chord[2]];
      for (const [i, n] of picked.entries()) b.pluck(bus.keys, at(i / 2), n, { gain: i % 4 ? 0.3 : 0.4, bright: 0.35, decay: 0.997, seconds: 2.6, pan: i % 2 ? 0.35 : -0.25 });
      b.bass(bus.bass, at(0), beat(3.2), root + 12, { gain: 0.2, cutoff: 260, grit: 0.12 });
      // The tune speaks for a bar and then leaves one to its echo, but for its answer at the end.
      for (const [x, n] of tune(bar)) if (bar % 2 === 0 || x >= bar * 4 + 2) b.piano(bus.keys, beat(x), n + 12, { gain: open ? 0.62 : 0.5, soft: 0.7, pan: x % 1 ? 0.25 : -0.25 });
    },
    close({ b, bus, beat }, end, chord, root) {
      b.pad(bus.music, beat(end), beat(2.4), chord, { gain: 0.34, from: 1000, to: 450, attack: 0.9, release: 1.2 });
      b.keys(bus.keys, beat(end), beat(3.6), chord, { gain: 0.36, bell: 0.4, tremolo: 0 });
      b.bass(bus.bass, beat(end), beat(2.8), root + 12, { gain: 0.24, cutoff: 260, grit: 0.12 });
      // The hand runs up the chord once and lets it ring.
      for (const [i, n] of [root + 12, ...chord].entries()) b.pluck(bus.keys, beat(end + i / 2), n, { gain: 0.28, bright: 0.35, decay: 0.998, seconds: 3, pan: i / 4 - 0.4 });
      b.piano(bus.keys, beat(end + 1), chord[2] + 12, { gain: 0.34, soft: 0.8 });
    },
  },
};

export const MOOD_NAMES = Object.freeze(Object.keys(MOODS));
/** A piece of the bank is a mood of its own, `bank.<name>`, with nothing to choose but its length. */
const bankEntry = (mood) => BANK.find(({ name }) => mood === `bank.${name}`);
export const bankMoods = (kind) => BANK.filter(({ kinds }) => kinds.includes(kind)).map(({ name }) => `bank.${name}`);
export const moodFeel = (mood) => (bankEntry(mood) ?? MOODS[mood]).feel;
export const LOOP_COUNT = 3;
export const moodFrames = (mood) => (inBank(mood) ? bankFrames(bankEntry(mood)) : MOODS[mood].framesPerBeat);

const NAME = /^([a-z-]+)\.(-?\d+)\.(\d)\.(\d+)\.(\d+)$/;
/** A piece of the bank is as long as it is. */
export const mostBeats = (mood) => (inBank(mood) ? bankBeats(bankEntry(mood)) : 64);
export const trackName = ({ mood, key, loop, seed, beats }) => inBank(mood) ? `${mood}.${beats}` : `${mood}.${key}.${loop}.${seed}.${beats}`;

/** Makes the named track known to the studio and returns its `{ beats, framesPerBeat, marks }`. */
export function addTrack(name) {
  if (TRACKS[name]) return TRACKS[name];
  if (inBank(name)) return addBankTrack(name);
  const [, mood, key, loop, seed, beats] = NAME.exec(name) ?? [];
  const score = MOODS[mood];
  if (!score || !LOOPS[score.loop][loop] || beats % 4 || beats < 16 || Math.abs(key) > 6) throw new Error(`no such track: ${name}`);
  const bars = beats / 4;
  const lift = Math.max(1, Math.round((bars - 1) * 0.6));
  TRACKS[name] = {
    title: mood, mood: score.feel, framesPerBeat: score.framesPerBeat, beats: Number(beats), seed: Number(seed),
    duckDepth: score.duckDepth, room: score.room, marks: { hook: 0, lift: lift * 4, end: Number(beats) - 4 },
    score(stage) {
      const chords = LOOPS[score.loop][loop].map((chord) => voiced(Number(key), chord, 57));
      const roots = LOOPS[score.loop][loop].map((chord) => low(Number(key), chord));
      const tune = tuneFor(rng(Number(seed) * 7919 + 13), chords);
      if (!score.close) stage.b.impact(stage.bus.fx, 0, { gain: 0.45, seconds: 1.4 });
      for (const bar of range(bars - 1)) score.bar(stage, bar, { chord: chords[bar % 4], root: roots[bar % 4], lift, tune });
      if (score.close) return score.close(stage, Number(beats) - 4, chords[0], roots[0]);
      stage.b.impact(stage.bus.fx, stage.beat(lift * 4), { gain: 0.5 });
      ending(stage, Number(beats) - 4, [...chords[0], chords[0][0] + 12], roots[0], score);
    },
  };
  return TRACKS[name];
}
