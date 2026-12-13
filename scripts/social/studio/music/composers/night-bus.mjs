// New pieces in Night Bus's mood: swung two-step drums, rubbery bass, electric
// piano in a minor key, one bar that thins out before the groove returns.
import { melody, pick, range } from '../vary.mjs';

const CHORDS = {
  Cm: { root: 36, notes: [58, 62, 63, 67] },
  Ab: { root: 32, notes: [56, 60, 63, 67] },
  Fm: { root: 29, notes: [56, 60, 63, 65] },
  Gm: { root: 31, notes: [58, 62, 65, 67] },
  Eb: { root: 27, notes: [58, 62, 63, 67] },
  Bb: { root: 34, notes: [56, 60, 62, 65] },
};
const SCALE = [60, 62, 63, 65, 67, 68, 70];
const PROGRESSIONS = [
  ['Ab', 'Bb', 'Cm', 'Gm'],
  ['Fm', 'Gm', 'Cm', 'Eb'],
  ['Cm', 'Eb', 'Ab', 'Bb'],
  ['Ab', 'Gm', 'Fm', 'Bb'],
  ['Cm', 'Fm', 'Ab', 'Gm'],
  ['Fm', 'Ab', 'Eb', 'Bb'],
];
const KICKS = [
  [0, 2.5],
  [0, 1.5, 2.5],
  [0, 2.25],
  [0, 1.75, 2.5],
  [0, 2.75, 3.5],
];
const GHOSTS = [
  [1.75, 2.75],
  [0.75, 2.25, 3.75],
  [1.75, 2.25, 3.75],
  [2.75, 3.5],
  [0.5, 1.75],
];
const RIMS = [[0.75, 2.25, 3.25], [1.5, 3.5], [0.25, 1.75, 2.75], []];
const HATS = [
  [0.1, 0.06, 0.3, 0.09],
  [0.22, 0, 0.3, 0],
  [0.05, 0.16, 0.28, 0.16],
];
const BASS = [
  [
    [0, 0.9, 0],
    [1.5, 0.4, 12],
    [2.25, 0.9, 0],
    [3.5, 0.3, 7],
  ],
  [
    [0, 0.3, 0],
    [0.75, 0.3, 0],
    [1.75, 0.5, 12],
    [2.5, 0.3, 0],
    [3.25, 0.5, 10],
  ],
  [
    [0.5, 0.4, 0],
    [1.25, 0.2, 12],
    [2, 0.6, 0],
    [3, 0.2, 7],
    [3.5, 0.3, 12],
  ],
  [
    [0, 1.4, 0],
    [2, 0.4, 7],
    [2.75, 0.8, 0],
  ],
];
const KEYS = [
  [
    [0, 0.7],
    [1.5, 0.35],
    [2.75, 0.8],
  ],
  [
    [0.5, 0.4],
    [1.25, 0.8],
    [3, 0.5],
  ],
  [
    [0, 1.8],
    [2.25, 0.3],
    [3, 0.3],
  ],
  [
    [0.75, 0.3],
    [1.5, 0.3],
    [2.25, 0.3],
    [3.5, 0.4],
  ],
];
const CHOPS = [
  [0.5, 1.25, 2.25, 3.25],
  [0.75, 1.5, 3.5],
  [0.25, 0.75, 2.75],
  [1, 1.25, 2.75, 3],
];
const PHRASES = [
  [0, 0.75, 1.5, 2.5],
  [0, 1, 1.5, 3, 3.5],
  [0.5, 1, 2.25, 3],
  [0, 0.5, 1.75, 2.5, 3.25],
];

export function planNightBus(random) {
  const thin = pick(random, [3, 4, 5]);
  return {
    key: pick(random, [-2, -1, 0, 1, 2, 3, 4, 5]),
    chords: pick(random, PROGRESSIONS).map((name) => CHORDS[name]),
    kick: pick(random, KICKS),
    ghosts: pick(random, GHOSTS),
    rims: pick(random, RIMS),
    hats: pick(random, HATS),
    bass: pick(random, BASS),
    keys: pick(random, KEYS),
    chops: pick(random, CHOPS),
    phrases: [pick(random, PHRASES), pick(random, PHRASES)],
    lead: pick(random, ['chime', 'pluck', 'piano']),
    swing: pick(random, [0.03, 0.04, 0.05]),
    marks: { hook: 0, groove: 4, thin: thin * 4, drop: thin * 4 + 4, end: 28 },
  };
}

export function composeNightBus({ b, bus, beat, hits, plan, random }) {
  const { thin, drop, end } = plan.marks;
  const at = (x) => beat(x + (Math.round(x * 4) % 2 ? plan.swing : 0));
  const on = (x) => x < end && !(x >= thin + 2 && x < drop);
  const chordAt = (x) => plan.chords[Math.floor(x / 4) % 4].notes;
  for (const bar of range(7)) {
    const base = bar * 4;
    const sparse = base === thin;
    const { root, notes } = plan.chords[bar % 4];
    for (const x of sparse ? [0] : plan.kick) {
      b.kick(bus.drums, at(base + x), { gain: 0.95, decay: 0.17, low: 50 });
      hits.push(at(base + x));
    }
    for (const x of sparse ? [1] : [1, 3]) {
      b.snare(bus.drums, at(base + x), { gain: 0.62 });
      b.clap(bus.drums, at(base + x), { gain: 0.26, tone: 1900, decay: 0.07 });
    }
    if (!sparse)
      for (const x of plan.ghosts) b.snare(bus.drums, at(base + x), { gain: 0.11, decay: 0.05 });
    for (const s of range(16))
      if (on(base + s / 4) && plan.hats[s % 4] && (!sparse || s % 2 === 0))
        b.hat(bus.drums, at(base + s / 4), {
          gain: plan.hats[s % 4],
          decay: s % 8 === 6 ? 0.09 : 0.025,
          pan: s % 2 ? 0.3 : -0.1,
        });
    for (const x of plan.rims.filter((k) => on(base + k)))
      b.rim(bus.drums, at(base + x), { gain: 0.24 });
    for (const [x, length, up] of plan.bass.filter(([k]) => on(base + k)))
      b.bass(bus.bass, at(base + x), beat(length), root + up, {
        gain: sparse ? 0.5 : 0.85,
        cutoff: 700,
        grit: 0.28,
      });
    for (const [x, length] of plan.keys)
      b.keys(bus.keys, at(base + x), beat(length), [...notes, notes[1] + 12], { gain: 1.05 });
    if (bar >= 1)
      for (const [i, x] of plan.chops.entries()) {
        const note = notes[(i * 3 + bar) % 4] + 12;
        b.saws(bus.sparkle, at(base + x), beat(0.14), [note, note + 12], {
          gain: 0.42,
          open: 3800,
          shut: 700,
          sweep: 0.06,
          width: 0.6,
        });
      }
  }
  const bars = range(7).filter((bar) => bar >= 2 && bar * 4 !== thin);
  const onsets = bars.flatMap((bar, i) => plan.phrases[i % 2].map((x) => bar * 4 + x));
  const tune = melody(random, onsets, { chordAt, scale: SCALE, low: 79, high: 92 });
  for (const [x, note] of tune)
    b[plan.lead](bus.sparkle, at(x), note, {
      gain: { chime: 0.5, pluck: 0.6, piano: 0.8 }[plan.lead],
      pan: 0.2,
      seconds: 1,
    });
  b.impact(bus.fx, 0, { gain: 0.45, seconds: 1.2 });
  b.riser(bus.fx, beat(drop - 2.5), beat(2.5), { gain: 0.36 });
  b.impact(bus.fx, beat(drop), { gain: 0.4 });
  b.riser(bus.fx, beat(end - 2), beat(2), { gain: 0.4 });
  b.kick(bus.drums, beat(end), { gain: 0.95, decay: 0.17, low: 50 });
  hits.push(beat(end));
  b.impact(bus.fx, beat(end), { gain: 0.55 });
  b.keys(bus.keys, beat(end), beat(3), [48, 58, 62, 63, 67, 74], { gain: 1.7, strum: 0.02 });
  b.bass(bus.bass, beat(end), beat(1.6), 36, { gain: 0.9 });
}
