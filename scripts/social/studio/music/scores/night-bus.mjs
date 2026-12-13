import { range } from '../vary.mjs';

/**
 * Night Bus. Two-step garage: skipping drums, a rubbery organ bass, electric
 * piano in a minor key. All swing and forward motion.
 */
export function nightBus({ b, bus, beat, hits }) {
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
