import { range } from '../vary.mjs';

/**
 * Shed. A clock, a heartbeat and one finger on a piano, in the dark. Then a
 * drop, and the same few notes turn major and the whole room opens.
 */
export function shed({ b, bus, beat, hits }) {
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
