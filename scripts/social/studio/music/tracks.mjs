// Three original tracks, written as scores in beats. Each tempo is a whole
// number of 30 fps frames per beat, so a cut on a beat is a cut on a frame.
// `marks` names the moments an editor should put something on.
import { band } from './instruments.mjs';
import { SR, duck, eachSide, echo, filter, loudness, master, mix, reverb, stereo } from './dsp.mjs';

const range = (n) => Array.from({ length: n }, (_, i) => i);

/**
 * Glasshouse. Bright and fast, a disco pulse under glassy plucks. The drums
 * fall away for four beats in the middle and come back twice the size.
 */
function glasshouse({ b, bus, beat, hits }) {
  const chords = [
    [55, 62, 66, 69, 74],
    [57, 61, 64, 69, 76],
    [54, 61, 64, 69, 73],
    [59, 62, 66, 69, 73],
  ];
  const roots = [31, 33, 30, 35];
  const quiet = (x) => x >= 18 && x < 24;
  const out = (x) => x >= 28;
  for (const x of range(28)) {
    if (quiet(x)) continue;
    b.kick(bus.drums, beat(x), { gain: 0.95 });
    hits.push(beat(x));
    if (x % 2 === 1) b.clap(bus.drums, beat(x), { gain: x >= 24 ? 0.62 : 0.5 });
    b.hat(bus.drums, beat(x + 0.5), { gain: 0.32, decay: x >= 24 ? 0.09 : 0.06 });
  }
  for (const s of range(112))
    if (!quiet(s / 4) && s >= 16)
      b.shaker(bus.drums, beat(s / 4), { gain: [0.16, 0.07, 0.12, 0.08][s % 4] });
  for (const bar of range(7)) {
    const c = chords[bar % 4];
    for (const [at, length] of [
      [0, 0.4],
      [0.75, 0.22],
      [1.5, 0.4],
      [2.25, 0.22],
      [3, 0.3],
      [3.5, 0.3],
    ]) {
      const x = bar * 4 + at;
      if (!quiet(x) && !out(x))
        b.saws(bus.music, beat(x), length * beat(1), c.slice(1), {
          gain: bar === 0 ? 0.75 : 0.95,
          open: x >= 24 ? 7000 : 2600 + bar * 600,
          shut: 500,
          sweep: 0.16,
        });
    }
    for (const [at, up] of [
      [0, 0],
      [0.5, 12],
      [1.25, 0],
      [1.75, 12],
      [2.5, 0],
      [3, 7],
      [3.5, 12],
    ]) {
      const x = bar * 4 + at;
      if (!quiet(x) && !out(x))
        b.bass(bus.bass, beat(x), beat(0.32), roots[bar % 4] + up, { gain: 0.8 });
    }
  }
  const figure = [4, 2, 3, 4, 1, 3, 2, 4];
  for (const s of range(56)) {
    const x = s / 2;
    const c = chords[Math.floor(x / 4) % 4];
    const high = x >= 24 && s % 2 === 0 ? 12 : 0;
    b.pluck(bus.sparkle, beat(x), c[figure[s % 8]] + 12 + high, {
      gain: quiet(x) ? 0.62 : 0.5,
      pan: s % 2 ? 0.45 : -0.45,
      seconds: 1.2,
    });
  }
  b.pad(bus.music, beat(18), beat(4), [55, 62, 66, 71], {
    gain: 0.9,
    from: 500,
    to: 1500,
    attack: 0.15,
  });
  b.pad(bus.music, beat(22), beat(2), [57, 64, 69, 73], {
    gain: 0.9,
    from: 900,
    to: 5200,
    attack: 0.05,
    release: 0.05,
  });
  for (const [at, note] of [
    [18, 78],
    [19, 76],
    [19.5, 74],
    [20.5, 73],
    [21, 74],
  ])
    b.chime(bus.sparkle, beat(at), note, { gain: 0.5 });
  b.riser(bus.fx, beat(22), beat(2), { gain: 0.5 });
  for (const s of range(6)) b.snare(bus.drums, beat(22.5 + s / 4), { gain: 0.16 + s * 0.06 });
  for (const [at, note] of [
    [24, 78],
    [24.75, 81],
    [25.5, 78],
    [26, 76],
    [26.75, 78],
    [27.25, 74],
  ])
    b.saws(bus.sparkle, beat(at), beat(0.4), [note, note + 12], {
      gain: 0.5,
      open: 6000,
      shut: 1800,
      width: 0.5,
    });
  b.impact(bus.fx, beat(0), { gain: 0.4, seconds: 1.2 });
  b.impact(bus.fx, beat(24), { gain: 0.6 });
  b.kick(bus.drums, beat(28), { gain: 1 });
  b.impact(bus.fx, beat(28), { gain: 0.55 });
  b.saws(bus.music, beat(28), beat(2.6), [50, 57, 62, 66, 69, 76], {
    gain: 1.15,
    open: 6500,
    shut: 600,
    sweep: 0.8,
    release: 0.6,
  });
  b.bass(bus.bass, beat(28), beat(2.4), 38, { gain: 0.8 });
  for (const [i, note] of [74, 78, 81, 86, 90].entries())
    b.pluck(bus.sparkle, beat(28.5 + i / 4), note, { gain: 0.5, pan: i / 2 - 1 });
}

/**
 * Night Bus. Two-step garage: skipping drums, a rubbery organ bass, electric
 * piano in a minor key. All swing and forward motion.
 */
function nightBus({ b, bus, beat, hits }) {
  const swing = (x) => x + (Math.round(x * 4) % 2 ? 0.07 : 0);
  const at = (x) => beat(swing(x));
  const chords = [
    [58, 62, 63, 67],
    [56, 60, 63, 67],
    [56, 60, 63, 65],
    [57, 62, 65, 70],
  ];
  const roots = [36, 32, 29, 31];
  for (const bar of range(8)) {
    const base = bar * 4;
    const stop = bar === 7;
    const thin = bar === 4;
    for (const x of stop || thin ? [0] : [0, 2.5]) {
      b.kick(bus.drums, at(base + x), { gain: 0.95, decay: 0.17, low: 50 });
      hits.push(at(base + x));
    }
    if (stop) continue;
    const hush = (x) => thin && x >= 2;
    for (const x of thin ? [1] : [1, 3]) {
      b.snare(bus.drums, at(base + x), { gain: 0.62 });
      b.clap(bus.drums, at(base + x), { gain: 0.26, tone: 1900, decay: 0.07 });
    }
    for (const x of bar % 2 ? [1.75, 2.25, 3.75] : [1.75, 2.75])
      b.snare(bus.drums, at(base + x), { gain: 0.11, decay: 0.05 });
    for (const s of range(16))
      if (!hush(s / 4) && (!thin || s % 2 === 0))
        b.hat(bus.drums, at(base + s / 4), {
          gain: [0.1, 0.06, 0.3, 0.09][s % 4],
          decay: s % 8 === 6 ? 0.09 : 0.025,
          pan: s % 2 ? 0.3 : -0.1,
        });
    for (const x of [0.75, 2.25, 3.25])
      if (!hush(x)) b.rim(bus.drums, at(base + x), { gain: 0.24 });
    const root = roots[bar % 4];
    for (const [x, length, up] of [
      [0, 0.5, 0],
      [0.75, 0.2, 12],
      [1.5, 0.4, 0],
      [2.25, 0.2, 7],
      [2.75, 0.4, 12],
      [3.5, 0.3, 10],
    ]) {
      if (!hush(x))
        b.bass(bus.bass, at(base + x), beat(length), root + up, {
          gain: thin ? 0.5 : 0.85,
          cutoff: 700,
          grit: 0.28,
        });
    }
    const c = chords[bar % 4];
    for (const [x, length] of [
      [0, 0.7],
      [1.5, 0.35],
      [2.75, 0.8],
    ])
      b.keys(bus.keys, at(base + x), beat(length), [...c, c[1] + 12], { gain: 1.05 });
    for (const [x, n] of [
      [0.5, 3],
      [1.25, 2],
      [2.25, 3],
      [3.25, 1],
    ])
      if (bar >= 1)
        b.saws(bus.sparkle, at(base + x), beat(0.14), [c[n] + 12, c[n] + 24], {
          gain: 0.42,
          open: 3800,
          shut: 700,
          sweep: 0.06,
          width: 0.6,
        });
  }
  const tune = [
    [8, 75],
    [8.75, 74],
    [9.5, 70],
    [10.5, 72],
    [12, 72],
    [12.75, 70],
    [13.5, 67],
    [14.5, 70],
    [20, 72],
    [20.75, 74],
    [21.5, 75],
    [22.5, 77],
    [24, 79],
    [24.75, 77],
    [25.5, 75],
    [26.5, 74],
  ];
  for (const [x, note] of tune)
    b.chime(bus.sparkle, at(x), note + 12, { gain: 0.5, pan: 0.2, seconds: 1 });
  b.impact(bus.fx, 0, { gain: 0.45, seconds: 1.2 });
  b.riser(bus.fx, beat(17.5), beat(2.5), { gain: 0.36 });
  b.riser(bus.fx, beat(26), beat(2), { gain: 0.4 });
  b.impact(bus.fx, beat(20), { gain: 0.4 });
  b.impact(bus.fx, beat(28), { gain: 0.55 });
  b.keys(bus.keys, beat(28), beat(3), [48, 58, 62, 63, 67, 74], { gain: 1.7, strum: 0.02 });
  b.bass(bus.bass, beat(28), beat(1.6), 36, { gain: 0.9 });
}

/**
 * Shed. A clock, a heartbeat and one finger on a piano, in the dark. Then a
 * drop, and the same few notes turn major and the whole room opens.
 */
function shed({ b, bus, beat, hits }) {
  for (const x of range(32))
    if (x / 2 < 15.5)
      b.tick(bus.drums, beat(x / 2), {
        gain: x % 2 ? 0.28 : 0.5,
        high: x % 2 === 1,
        pan: x % 2 ? 0.45 : -0.45,
      });
  for (const x of [0, 2, 4, 6]) {
    b.kick(bus.drums, beat(x), { gain: 0.75, punch: 0.4, low: 42, decay: 0.13 });
    b.kick(bus.drums, beat(x + 0.3), { gain: 0.45, punch: 0.3, low: 40, decay: 0.12 });
  }
  b.pad(bus.music, 0, beat(8), [33, 45, 52], { gain: 0.85, from: 180, to: 700, attack: 0.05 });
  const motif = [
    [0, 69],
    [0.75, 72],
    [1.5, 71],
    [2.5, 64],
    [4, 69],
    [4.75, 72],
    [5.5, 76],
    [6.5, 75],
  ];
  for (const [x, note] of motif) b.piano(bus.keys, beat(x), note, { gain: 0.95, pan: -0.1 });
  b.piano(bus.keys, 0, 45, { gain: 1 });
  b.piano(bus.keys, beat(4), 41, { gain: 1 });
  b.impact(bus.fx, 0, { gain: 0.5 });
  b.riser(bus.fx, beat(6.5), beat(1.5), { gain: 0.35, to: 5000 });
  for (const [bar, root, notes] of [
    [2, 33, [57, 60, 64]],
    [3, 29, [57, 60, 65]],
  ]) {
    const x = bar * 4;
    b.kick(bus.drums, beat(x), { gain: 1 });
    hits.push(beat(x));
    b.kick(bus.drums, beat(x + 2.5), { gain: 0.8 });
    hits.push(beat(x + 2.5));
    b.clap(bus.drums, beat(x + 2), { gain: 0.6, decay: 0.16 });
    b.sub(bus.bass, beat(x), beat(2.2), root, { gain: 0.8, from: root + 5, slide: 0.03 });
    b.sub(bus.bass, beat(x + 2.5), beat(1.2), root + (bar === 3 ? 2 : 0), { gain: 0.7 });
    for (const s of range(bar === 3 ? 12 : 16))
      b.hat(bus.drums, beat(x + s / 4), { gain: s % 4 === 2 ? 0.26 : 0.12, decay: 0.022 });
    b.pad(bus.music, beat(x), beat(3.6), notes, {
      gain: 0.95,
      from: 700,
      to: 1700,
      attack: 0.03,
      release: 0.1,
    });
    for (const [at, note] of motif.slice(bar === 3 ? 4 : 0, bar === 3 ? 7 : 4))
      b.piano(bus.keys, beat(x + (at % 4)), note + 12, { gain: 0.6, soft: 0.6 });
  }
  b.impact(bus.fx, beat(8), { gain: 0.6 });
  b.riser(bus.fx, beat(14), beat(2), { gain: 0.6, to: 11_000 });
  for (const [bar, root, notes] of [
    [4, 29, [60, 65, 69, 72, 76]],
    [5, 36, [60, 64, 67, 72, 79]],
  ]) {
    const x = bar * 4;
    b.kick(bus.drums, beat(x), { gain: 1 });
    hits.push(beat(x));
    if (bar === 4) {
      b.clap(bus.drums, beat(x + 2), { gain: 0.6, decay: 0.2 });
      b.kick(bus.drums, beat(x + 2.5), { gain: 0.8 });
      hits.push(beat(x + 2.5));
      for (const s of range(16))
        b.hat(bus.drums, beat(x + s / 4), { gain: s % 4 === 2 ? 0.3 : 0.13, decay: 0.03 });
    }
    b.sub(bus.bass, beat(x), beat(bar === 4 ? 2.3 : 3), root, { gain: 0.72 });
    if (bar === 4) b.sub(bus.bass, beat(x + 2.5), beat(1.4), 31, { gain: 0.66 });
    b.saws(bus.music, beat(x), beat(bar === 4 ? 3.8 : 2.6), notes, {
      gain: 1.05,
      open: 5200,
      shut: 1500,
      sweep: 1.1,
      attack: 0.02,
      release: bar === 4 ? 0.1 : 1,
    });
  }
  const bloom = [81, 84, 83, 76, 88, 84, 79, 81, 84, 88, 91, 88];
  for (const [i, note] of bloom.entries())
    b.chime(bus.sparkle, beat(16 + i / 3), note, { gain: 0.6, pan: Math.sin(i * 2.1) * 0.8 });
  for (const [x, note] of [
    [16, 81],
    [16.75, 84],
    [17.5, 83],
    [18.5, 79],
    [20, 76],
  ])
    b.piano(bus.keys, beat(x), note, { gain: 0.9, soft: 0.5 });
  for (const [i, note] of [72, 76, 79, 84, 88].entries())
    b.chime(bus.sparkle, beat(20 + i / 2), note, { gain: 0.45, pan: i / 2 - 1 });
  b.impact(bus.fx, beat(16), { gain: 0.8 });
}

/** Open on purpose: the planner adds its own tracks (planner/music.mjs). */
export const TRACKS = {
  glasshouse: {
    title: 'Glasshouse',
    mood: 'bright, fast, joyful',
    framesPerBeat: 15,
    beats: 32,
    seed: 1201,
    score: glasshouse,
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
    duckDepth: 0.35,
    room: 2.8,
    marks: { hook: 0, drop: 8, build: 14, bloom: 16, end: 20 },
  },
};

/** Seconds per beat at a given video rate. */
export const beatSeconds = (track, fps = 30) => track.framesPerBeat / fps;

/** Renders a track to `{ bus, seconds, beat, marks, lufs }`, mastered to -14 LUFS. */
export function renderTrack(name) {
  const track = TRACKS[name];
  if (!track)
    throw new Error(
      `unknown track ${JSON.stringify(name)}; there are ${Object.keys(TRACKS).join(', ')}`,
    );
  const per = beatSeconds(track);
  const seconds = per * track.beats;
  const bus = Object.fromEntries(
    ['drums', 'bass', 'music', 'keys', 'sparkle', 'fx'].map((key) => [key, stereo(seconds)]),
  );
  const hits = [];
  track.score({ b: band(track.seed), bus, beat: (x) => x * per, hits });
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
  const fade = Math.round(0.35 * SR);
  eachSide(out, () => (x, i) => x * Math.min(1, (out.l.length - i) / fade));
  return { bus: out, seconds, beat: per, marks: track.marks, lufs: loudness(out) };
}
