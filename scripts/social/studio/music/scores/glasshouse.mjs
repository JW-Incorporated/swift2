import { range } from '../vary.mjs';

/**
 * Glasshouse. Bright and fast, a disco pulse under glassy plucks. The drums
 * fall away for four beats in the middle and come back twice the size.
 */
export function glasshouse({ b, bus, beat, hits }) {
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
