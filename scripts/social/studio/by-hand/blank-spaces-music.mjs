// The music of the reel "blank-spaces" and of nothing else: polished synth-pop with bright pads, gated drums
// and a warm four-chord loop. Our own notes and tune, played by the studio's synth; no recording is in it.
import { filter, play, rng } from '../music/dsp.mjs';
import { TRACKS } from '../music/tracks.mjs';

const BARS = 8;
/** The hook is held back, the tap sits in a hole, and the songs land where the band comes in. */
const LIFT = 4;

/** One bar each, low to high, with the bass under it. */
const LOOP = [
  { chord: [59, 64, 66, 68], root: 40 },
  { chord: [59, 63, 66, 68], root: 32 },
  { chord: [57, 61, 64, 68], root: 33 },
  { chord: [59, 64, 66, 71], root: 35 },
];
// prettier-ignore
/** The tune, as [beat in the bar, note]: a question over two bars and its answer over two. */
const TUNE = [
  [[0.5, 71], [1, 68], [2, 66], [2.5, 68]],
  [[0.5, 66], [1, 63], [2, 66], [3, 71]],
  [[0.5, 73], [1, 71], [2, 68], [2.5, 64]],
  [[0.5, 66], [1.5, 68], [2.5, 71]],
];

/** The gated tail of a snare: a room that stands at full height and is then shut off. */
function gate(bus, at, random, gain) {
  for (const pan of [-0.8, 0.8]) {
    const room = filter('band', 0.5);
    play(
      bus,
      at,
      0.24,
      (t) => room(random() * 2 - 1, 1400) * Math.min(1, t / 0.004, (0.24 - t) / 0.025),
      { gain, pan },
    );
  }
}

function score({ b, bus, beat, hits }) {
  const random = rng(1113);
  const kick = (x, gain = 0.95) => {
    b.kick(bus.drums, beat(x), { gain });
    hits.push(beat(x));
  };
  b.impact(bus.fx, 0, { gain: 0.4, seconds: 1.4 });
  for (let bar = 0; bar < BARS - 1; bar++) {
    const { chord, root } = LOOP[bar % 4];
    const at = (x) => bar * 4 + x;
    const big = bar >= LIFT;
    const hole = bar === LIFT - 1;
    for (const x of hole ? [0] : big ? [0, 1.5, 2] : [0, 2]) kick(at(x));
    if (bar > 0 && !hole)
      for (const x of [1, 3]) {
        b.snare(bus.drums, beat(at(x)), { gain: 0.65, pitch: 165, decay: 0.12 });
        gate(bus.drums, beat(at(x)), random, big ? 0.5 : 0.36);
      }
    for (let s = 0; s < (hole ? 4 : 8); s++) {
      b.hat(bus.drums, beat(at(s / 2)), { gain: s % 2 ? 0.26 : 0.12, decay: big ? 0.05 : 0.03 });
      b.bass(bus.bass, beat(at(s / 2)), beat(0.4), root + (big && s % 4 === 3 ? 12 : 0), {
        gain: 0.78,
        cutoff: 900,
        grit: 0.4,
      });
    }
    b.pad(bus.music, beat(at(0)), beat(3.9), chord, {
      gain: 1,
      from: big ? 2400 : 900,
      to: big ? 4800 : 2200,
      attack: 0.04,
      release: 0.15,
    });
    if (big)
      for (const x of [0, 1.5, 3])
        b.saws(
          bus.music,
          beat(at(x)),
          beat(0.9),
          chord.map((n) => n + 12),
          { gain: 0.6, open: 6000, shut: 1200, sweep: 0.3 },
        );
    for (const [x, n] of TUNE[bar % 4]) {
      if (hole && x > 2) continue;
      b.pluck(bus.sparkle, beat(at(x)), n + 12, {
        gain: 0.5,
        pan: x % 1 ? 0.35 : -0.35,
        seconds: 1.3,
        bright: 0.6,
      });
      b.keys(bus.keys, beat(at(x)), beat(0.5), big ? [n, n + 12] : [n], { gain: 0.8 });
    }
  }
  b.riser(bus.fx, beat(LIFT * 4 - 2.5), beat(2.5), { gain: 0.45 });
  b.impact(bus.fx, beat(LIFT * 4), { gain: 0.5 });
  // The last line stands under one long chord.
  const end = (BARS - 1) * 4;
  const home = [...LOOP[0].chord, 76];
  kick(end, 1);
  gate(bus.drums, beat(end), random, 0.4);
  b.impact(bus.fx, beat(end), { gain: 0.45 });
  b.saws(bus.music, beat(end), beat(2.6), home, {
    gain: 0.95,
    open: 5600,
    shut: 900,
    sweep: 0.9,
    release: 0.6,
  });
  b.bass(bus.bass, beat(end), beat(2.2), LOOP[0].root, { gain: 0.75 });
  for (const [i, n] of home.entries())
    b.chime(bus.sparkle, beat(end + 0.5 + i / 4), n + 12, { gain: 0.35, pan: i / 2 - 1 });
}

TRACKS['blank-spaces'] = {
  title: 'Blank Spaces',
  mood: 'bright, warm, polished',
  framesPerBeat: 16,
  beats: BARS * 4,
  seed: 1113,
  duckDepth: 0.45,
  room: 1.6,
  score,
  marks: { hook: 0, hole: 12, lift: LIFT * 4, end: (BARS - 1) * 4 },
};
