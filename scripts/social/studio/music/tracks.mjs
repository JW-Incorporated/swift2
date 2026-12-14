// The studio's own music: three moods, each a written track plus a composer
// that a seed turns into new pieces. Each tempo is a whole number of 30 fps
// frames per beat, so a cut on a beat is a cut on a frame. `marks` names the
// moments an editor should put something on.
import { band } from './instruments.mjs';
import {
  SR,
  duck,
  eachSide,
  echo,
  filter,
  loudness,
  master,
  mix,
  reverb,
  rng,
  stereo,
} from './dsp.mjs';
import { composeGlasshouse, planGlasshouse } from './composers/glasshouse.mjs';
import { composeNightBus, planNightBus } from './composers/night-bus.mjs';
import { composeShed, planShed } from './composers/shed.mjs';
import { glasshouse } from './scores/glasshouse.mjs';
import { nightBus } from './scores/night-bus.mjs';
import { shed } from './scores/shed.mjs';
import { transposed } from './vary.mjs';

/** Open on purpose: the planner adds its own tracks (planner/music.mjs). */
export const TRACKS = {
  glasshouse: {
    title: 'Glasshouse',
    mood: 'bright, fast, joyful',
    framesPerBeat: 15,
    beats: 32,
    seed: 1201,
    score: glasshouse,
    plan: planGlasshouse,
    compose: composeGlasshouse,
    duckDepth: 0.62,
    room: 1.5,
    marks: { hook: 0, breakdown: 18, build: 22, drop: 24, end: 28 },
  },
  'night-bus': {
    title: 'Night Bus',
    mood: 'late, skipping, confident',
    framesPerBeat: 14,
    beats: 32,
    seed: 2302,
    score: nightBus,
    plan: planNightBus,
    compose: composeNightBus,
    duckDepth: 0.4,
    room: 1.2,
    marks: { hook: 0, groove: 4, thin: 16, drop: 20, end: 28 },
  },
  shed: {
    title: 'Shed',
    mood: 'dark and patient, then wide open',
    framesPerBeat: 20,
    beats: 24,
    seed: 3403,
    score: shed,
    plan: planShed,
    compose: composeShed,
    duckDepth: 0.35,
    room: 2.8,
    marks: { hook: 0, drop: 8, build: 14, bloom: 16, end: 20 },
  },
};

/** Seconds per beat at a given video rate. */
export const beatSeconds = (track, fps = 30) => track.framesPerBeat / fps;

/** Sample peak a seeded piece may reach: 1 dB of room for the codec. */
const PEAK = 0.88;

const trackNamed = (name) => {
  if (!Object.hasOwn(TRACKS, name))
    throw new Error(
      `unknown track ${JSON.stringify(name)}; there are ${Object.keys(TRACKS).join(', ')}`,
    );
  return TRACKS[name];
};

/** Plays a track's score on `players`: the written one, or with a seed a new piece in the same mood. Returns its marks. */
export function playScore(name, seed, players, stage) {
  const track = trackNamed(name);
  if (seed === undefined) {
    track.score({ b: players, ...stage });
    return track.marks;
  }
  const random = rng(track.seed * 1_000_003 + seed);
  const plan = track.plan(random);
  track.compose({ b: transposed(players, plan.key), ...stage, plan, random });
  return plan.marks;
}

/** The beats worth cutting on, without rendering a note. */
export const trackMarks = (name, seed) =>
  seed === undefined
    ? trackNamed(name).marks
    : trackNamed(name).plan(rng(trackNamed(name).seed * 1_000_003 + seed)).marks;

/**
 * Renders a track to `{ bus, seconds, beat, marks, lufs }`, mastered to -14 LUFS. The same name and seed
 * give the same samples every time; length and tempo belong to the track, whatever the seed.
 */
export function renderTrack(name, seed) {
  const track = trackNamed(name);
  const per = beatSeconds(track);
  const seconds = per * track.beats;
  const bus = Object.fromEntries(
    ['drums', 'bass', 'music', 'keys', 'sparkle', 'fx'].map((key) => [key, stereo(seconds)]),
  );
  const hits = [];
  const players = band(track.seed + (seed ?? 0));
  const marks = playScore(name, seed, players, { bus, beat: (x) => x * per, hits });
  for (const key of ['bass', 'music']) duck(bus[key], hits, { depth: track.duckDepth });
  duck(bus.keys, hits, { depth: track.duckDepth * 0.5 });
  const wet = mix(mix(mix(stereo(seconds), bus.sparkle, 0.5), bus.keys, 0.4), bus.music, 0.22);
  mix(mix(wet, bus.fx, 0.35), bus.drums, 0.05);
  const out = stereo(seconds);
  for (const [key, gain] of [
    ['drums', 0.8],
    ['bass', 0.5],
    ['music', 1.05],
    ['keys', 1.1],
    ['sparkle', 0.8],
    ['fx', 0.6],
  ])
    mix(out, bus[key], gain);
  mix(out, echo(bus.sparkle, per * 0.75), 0.3);
  mix(out, reverb(wet, { seconds: track.room }), 0.55);
  eachSide(out, () => {
    const tilt = filter('low');
    return (x) => {
      const low = tilt(x, 2500);
      return low + (x - low) * 1.35;
    };
  });
  for (let i = 0; i < out.l.length; i++) {
    const [mid, side] = [(out.l[i] + out.r[i]) / 2, ((out.l[i] - out.r[i]) / 2) * 1.5];
    out.l[i] = mid + side;
    out.r[i] = mid - side;
  }
  master(out);
  if (seed !== undefined) {
    let peak = 0;
    eachSide(out, () => (x) => {
      peak = Math.max(peak, Math.abs(x));
      return x;
    });
    eachSide(out, () => (x) => x * Math.min(1, PEAK / peak));
  }
  const fade = Math.round(0.35 * SR);
  eachSide(out, () => (x, i) => x * Math.min(1, (out.l.length - i) / fade));
  return { bus: out, seconds, beat: per, marks, lufs: loudness(out) };
}
