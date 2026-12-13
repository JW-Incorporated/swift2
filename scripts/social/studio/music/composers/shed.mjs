// New pieces in Shed's mood: a clock and a few piano notes in the dark, a
// drop, then the same room in a major key with the lights on.
import { melody, pick, range } from '../vary.mjs';

const DARK = {
  Am: { root: 33, notes: [57, 60, 64] },
  F: { root: 29, notes: [57, 60, 65] },
  Dm: { root: 38, notes: [57, 62, 65] },
  Em: { root: 28, notes: [55, 59, 64] },
};
const BRIGHT = {
  F: { root: 29, notes: [60, 65, 69, 72, 76] },
  G: { root: 31, notes: [59, 62, 67, 74, 79] },
  Am: { root: 33, notes: [60, 64, 69, 72, 76] },
  C: { root: 36, notes: [60, 64, 67, 72, 79] },
};
const SCALE = [57, 59, 60, 62, 64, 65, 67];
const DARKS = [
  ['Am', 'F', 'Em'],
  ['Dm', 'Am', 'F'],
  ['Am', 'Dm', 'Em'],
  ['F', 'Am', 'Em'],
  ['Am', 'Em', 'F'],
];
const BRIGHTS = [
  ['F', 'G'],
  ['C', 'F'],
  ['Am', 'F'],
  ['F', 'C'],
  ['G', 'F'],
];
/** Bars of clock, of dark groove and of open room before the last chord. */
const SHAPES = [
  [2, 2, 1],
  [1, 2, 2],
  [2, 1, 2],
  [1, 3, 1],
];
const MOTIFS = [
  [0, 0.75, 1.5, 2.5],
  [0, 1, 1.5, 3],
  [0.5, 1, 2, 2.5, 3.5],
  [0, 0.5, 1, 2.5],
  [0, 1.5, 3],
];
const KICKS = [
  [0, 2.5],
  [0, 1.5, 2.5],
  [0, 2.75],
  [0, 0.75, 2.5],
];
const HATS = [
  (s) => (s % 4 === 2 ? 0.26 : 0.12),
  (s) => (s % 2 ? 0 : 0.2),
  (s) => [0.2, 0, 0.1, 0.16][s % 4],
];

export function planShed(random) {
  const [clock, dark, open] = pick(random, SHAPES);
  return {
    key: pick(random, [-3, -2, -1, 0, 1, 2, 3, 4]),
    dark: pick(random, DARKS)
      .slice(0, dark)
      .map((name) => DARK[name]),
    bright: pick(random, BRIGHTS)
      .slice(0, open)
      .map((name) => BRIGHT[name]),
    motif: [pick(random, MOTIFS), pick(random, MOTIFS)],
    kick: pick(random, KICKS),
    hats: pick(random, HATS),
    clock: pick(random, [0.5, 1 / 3, 1]),
    bells: pick(random, [1 / 3, 0.5, 0.25]),
    marks: {
      hook: 0,
      drop: clock * 4,
      build: (clock + dark) * 4 - 2,
      bloom: (clock + dark) * 4,
      end: 20,
    },
  };
}

export function composeShed({ b, bus, beat, hits, plan, random }) {
  const { drop, build, bloom, end } = plan.marks;
  for (const n of range(Math.floor((end + 3.5) / plan.clock)))
    b.tick(bus.drums, beat(n * plan.clock), {
      gain: n % 2 ? 0.28 : 0.5,
      high: n % 2 === 1,
      pan: n % 2 ? 0.45 : -0.45,
    });
  for (const x of range(drop / 2).map((n) => n * 2)) {
    b.kick(bus.drums, beat(x), { gain: 0.75, punch: 0.4, low: 42, decay: 0.13 });
    b.kick(bus.drums, beat(x + 0.3), { gain: 0.45, punch: 0.3, low: 40, decay: 0.12 });
  }
  const [home] = plan.dark;
  const chordAt = (x) =>
    (x < drop
      ? home
      : x < bloom
        ? plan.dark[Math.floor((x - drop) / 4)]
        : (plan.bright[Math.floor((x - bloom) / 4)] ?? BRIGHT.C)
    ).notes;
  const phrase = (bars, from) =>
    range(bars).flatMap((bar) => plan.motif[bar % 2].map((x) => from + bar * 4 + x));
  b.pad(bus.music, 0, beat(drop), [home.root, home.root + 12, home.notes[2] - 12], {
    gain: 0.85,
    from: 180,
    to: 700,
    attack: 0.05,
  });
  const line = { chordAt, scale: SCALE, low: 64, high: 77 };
  for (const [x, note] of melody(random, phrase(drop / 4, 0), line))
    b.piano(bus.keys, beat(x), note, { gain: 0.95, pan: -0.1 });
  for (const bar of range(drop / 4)) b.piano(bus.keys, beat(bar * 4), home.root + 12, { gain: 1 });
  b.impact(bus.fx, 0, { gain: 0.5 });
  b.riser(bus.fx, beat(drop - 1.5), beat(1.5), { gain: 0.35, to: 5000 });

  const groove = (base, { root }, { gain, hats }) => {
    for (const x of plan.kick) {
      b.kick(bus.drums, beat(base + x), { gain: x ? 0.8 : 1 });
      hits.push(beat(base + x));
    }
    b.clap(bus.drums, beat(base + 2), { gain: 0.6, decay: 0.18 });
    b.sub(bus.bass, beat(base), beat(2.2), root, { gain, from: root + 5, slide: 0.03 });
    b.sub(bus.bass, beat(base + 2.5), beat(1.2), root, { gain: gain * 0.88 });
    for (const s of range(hats).filter((n) => plan.hats(n)))
      b.hat(bus.drums, beat(base + s / 4), { gain: plan.hats(s), decay: 0.025 });
  };
  for (const [bar, chord] of plan.dark.entries()) {
    const base = drop + bar * 4;
    groove(base, chord, { gain: 0.8, hats: base + 4 === bloom ? 12 : 16 });
    b.pad(bus.music, beat(base), beat(3.6), chord.notes, {
      gain: 0.95,
      from: 700,
      to: 1700,
      attack: 0.03,
      release: 0.1,
    });
  }
  for (const [x, note] of melody(random, phrase(plan.dark.length, drop), {
    ...line,
    low: 72,
    high: 86,
  }))
    if (x < bloom - 1) b.piano(bus.keys, beat(x), note, { gain: 0.6, soft: 0.6 });
  b.impact(bus.fx, beat(drop), { gain: 0.6 });
  b.riser(bus.fx, beat(build), beat(2), { gain: 0.6, to: 11_000 });

  for (const [bar, chord] of plan.bright.entries()) {
    groove(bloom + bar * 4, chord, { gain: 0.72, hats: 16 });
    b.saws(bus.music, beat(bloom + bar * 4), beat(3.8), chord.notes, {
      gain: 1.05,
      open: 5200,
      shut: 1500,
      sweep: 1.1,
      attack: 0.02,
      release: 0.1,
    });
  }
  const bells = range(Math.round((end - bloom) / plan.bells)).map((n) => bloom + n * plan.bells);
  for (const [i, [x, note]] of melody(random, bells, { ...line, low: 76, high: 91 }).entries())
    b.chime(bus.sparkle, beat(x), note, {
      gain: plan.bells < 0.3 ? 0.45 : 0.6,
      pan: Math.sin(i * 2.1) * 0.8,
    });
  for (const [x, note] of melody(random, phrase(plan.bright.length, bloom), {
    ...line,
    low: 72,
    high: 84,
  }))
    b.piano(bus.keys, beat(x), note, { gain: 0.9, soft: 0.5 });
  b.kick(bus.drums, beat(end), { gain: 1 });
  hits.push(beat(end));
  b.impact(bus.fx, beat(bloom), { gain: 0.8 });
  b.sub(bus.bass, beat(end), beat(3), 36, { gain: 0.72 });
  b.saws(bus.music, beat(end), beat(2.6), BRIGHT.C.notes, {
    gain: 1.05,
    open: 5200,
    shut: 1500,
    sweep: 1.1,
    attack: 0.02,
    release: 1,
  });
  b.piano(bus.keys, beat(end), 76, { gain: 0.9, soft: 0.5 });
  for (const [i, note] of [72, 76, 79, 84, 88].entries())
    b.chime(bus.sparkle, beat(end + i / 2), note, { gain: 0.45, pan: i / 2 - 1 });
}
