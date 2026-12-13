// New pieces in Glasshouse's mood: bright, fast, a four-on-the-floor pulse
// that falls away once and comes back bigger.
import { draw, melody, pick, range } from '../vary.mjs';

const CHORDS = {
  G: { root: 31, notes: [55, 62, 66, 69, 74] },
  A: { root: 33, notes: [57, 61, 64, 69, 76] },
  Fsm: { root: 30, notes: [54, 61, 64, 69, 73] },
  Bm: { root: 35, notes: [59, 62, 66, 69, 73] },
  D: { root: 38, notes: [57, 62, 66, 69, 74] },
  Em: { root: 28, notes: [55, 59, 62, 66, 71] },
};
const SCALE = [62, 64, 66, 67, 69, 71, 73];
const PROGRESSIONS = [
  ['Bm', 'G', 'D', 'A'],
  ['G', 'D', 'A', 'Bm'],
  ['D', 'Fsm', 'G', 'A'],
  ['Em', 'G', 'Bm', 'A'],
  ['G', 'A', 'Bm', 'D'],
  ['Bm', 'A', 'G', 'Fsm'],
  ['D', 'A', 'Em', 'G'],
];
const KICKS = [
  [0, 1, 2, 3],
  [0, 1, 2, 3, 3.5],
  [0, 1.5, 2, 3],
  [0, 0.75, 2, 2.75],
];
const STABS = [
  [
    [0.5, 0.3],
    [1.5, 0.3],
    [2.5, 0.3],
    [3.5, 0.3],
  ],
  [
    [0, 0.7],
    [1.5, 0.7],
    [3, 0.5],
  ],
  [
    [0, 0.2],
    [0.5, 0.2],
    [1.25, 0.2],
    [2, 0.5],
    [3.25, 0.4],
  ],
  [
    [0.25, 0.3],
    [1, 0.3],
    [1.75, 0.5],
    [3, 0.2],
    [3.5, 0.2],
  ],
  [
    [0, 1.6],
    [2, 1.6],
  ],
];
const BASS = [
  [
    [0.5, 0],
    [1.5, 0],
    [2.5, 0],
    [3.5, 12],
  ],
  [
    [0, 0],
    [0.75, 0],
    [1.5, 12],
    [2, 0],
    [2.75, 7],
    [3.5, 12],
  ],
  [
    [0, 0],
    [1, 12],
    [1.5, 0],
    [2.5, 0],
    [3.25, 7],
  ],
  range(8).map((n) => [n / 2, n % 2 ? 12 : 0]),
];
const HOOKS = [
  [0, 0.75, 1.5, 2, 2.75, 3.25],
  [0, 0.5, 1, 2.5, 3],
  [0.5, 1, 1.75, 2.5, 3, 3.5],
  [0, 1, 1.5, 2, 3.5],
];

export function planGlasshouse(random) {
  const breakdown = pick(random, [10, 14, 18]);
  return {
    key: pick(random, [-2, -1, 0, 1, 2, 3, 4, 5]),
    chords: pick(random, PROGRESSIONS).map((name) => CHORDS[name]),
    kick: pick(random, KICKS),
    stabs: pick(random, STABS),
    bass: pick(random, BASS),
    hook: pick(random, HOOKS),
    figure: range(8).map(() => 1 + Math.floor(random() * 4)),
    glass: pick(random, ['pluck', 'chime']),
    hats: pick(random, ['off', 'running', 'open']),
    marks: { hook: 0, breakdown, build: breakdown + 4, drop: breakdown + 6, end: 28 },
  };
}

export function composeGlasshouse({ b, bus, beat, hits, plan, random }) {
  const { breakdown, build, drop, end } = plan.marks;
  const quiet = (x) => x >= breakdown && x < drop;
  const on = (x) => x < end && !quiet(x);
  const chordAt = (x) => plan.chords[Math.floor(x / 4) % 4].notes;
  for (const bar of range(7)) {
    const base = bar * 4;
    const big = base >= drop;
    const { root, notes } = plan.chords[bar % 4];
    for (const at of plan.kick.filter((k) => on(base + k))) {
      b.kick(bus.drums, beat(base + at), { gain: 0.95 });
      hits.push(beat(base + at));
    }
    for (const at of [1, 3].filter((k) => on(base + k)))
      b.clap(bus.drums, beat(base + at), { gain: big ? 0.62 : 0.5 });
    for (const s of range(16).filter((k) => on(base + k / 4))) {
      const off = s % 4 === 2;
      if (off || plan.hats === 'running')
        b.hat(bus.drums, beat(base + s / 4), {
          gain: off ? 0.32 : 0.1,
          decay: plan.hats === 'open' || big ? 0.09 : 0.045,
        });
      if (bar > 0)
        b.shaker(bus.drums, beat(base + s / 4), { gain: [0.16, 0.07, 0.12, 0.08][s % 4] });
    }
    for (const [at, length] of plan.stabs.filter(([k]) => on(base + k)))
      b.saws(bus.music, beat(base + at), beat(length), notes.slice(1), {
        gain: bar === 0 ? 0.5 : 0.95,
        open: big ? 7000 : 2600 + bar * 600,
        shut: 500,
        sweep: 0.16,
      });
    for (const [at, up] of plan.bass.filter(([k]) => on(base + k)))
      b.bass(bus.bass, beat(base + at), beat(0.32), root + up, {
        gain: bar === 0 ? 0.55 : 0.8,
      });
  }
  for (const s of range(end * 2)) {
    const x = s / 2;
    const note = chordAt(x)[plan.figure[s % 8]] + 12 + (x >= drop && s % 2 === 0 ? 12 : 0);
    const gain = quiet(x) ? 0.5 : plan.glass === 'chime' ? 0.36 : 0.5;
    b[plan.glass](bus.sparkle, beat(x), note, { gain, pan: s % 2 ? 0.45 : -0.45, seconds: 1.2 });
  }
  b.pad(bus.music, beat(breakdown), beat(4), chordAt(breakdown).slice(0, 4), {
    gain: 0.55,
    from: 500,
    to: 1500,
    attack: 0.15,
  });
  b.pad(bus.music, beat(build), beat(2), chordAt(build).slice(0, 4), {
    gain: 0.55,
    from: 900,
    to: 5200,
    attack: 0.05,
    release: 0.05,
  });
  const line = { chordAt, scale: SCALE, low: 71, high: 83 };
  const calm = melody(
    random,
    draw(random, [0, 1, 1.5, 2, 2.5, 3], 4)
      .sort((x, y) => x - y)
      .map((x) => breakdown + x),
    line,
  );
  for (const [at, note] of calm) b.chime(bus.sparkle, beat(at), note, { gain: 0.5 });
  const tune = melody(
    random,
    range((end - drop) / 4).flatMap((bar) => plan.hook.map((x) => drop + bar * 4 + x)),
    line,
  );
  for (const [at, note] of tune)
    b.saws(bus.sparkle, beat(at), beat(0.4), [note, note + 12], {
      gain: 0.5,
      open: 6000,
      shut: 1800,
      width: 0.5,
    });
  b.riser(bus.fx, beat(build), beat(2), { gain: 0.5 });
  for (const s of range(6))
    b.snare(bus.drums, beat(build + 0.5 + s / 4), { gain: 0.16 + s * 0.06 });
  b.impact(bus.fx, 0, { gain: 0.4, seconds: 1.2 });
  b.impact(bus.fx, beat(drop), { gain: 0.6 });
  b.kick(bus.drums, beat(end), { gain: 1 });
  b.impact(bus.fx, beat(end), { gain: 0.55 });
  b.saws(bus.music, beat(end), beat(2.6), [50, 57, 62, 66, 69, 76], {
    gain: 1.15,
    open: 6500,
    shut: 600,
    sweep: 0.8,
    release: 0.6,
  });
  b.bass(bus.bass, beat(end), beat(2.4), 38, { gain: 0.8 });
  for (const [i, note] of draw(random, [74, 78, 81, 86, 90]).entries())
    b.pluck(bus.sparkle, beat(end + 0.5 + i / 4), note, { gain: 0.5, pan: i / 2 - 1 });
}
