// The band's drums and effects: everything without a pitch to play in tune.
import { SR, filter, play, struck } from './dsp.mjs';

const TAU = Math.PI * 2;

/** `noise` is the band's one seeded source, shared so that a track is repeatable. */
export const drumKit = (noise) => ({
  kick(bus, at, { gain = 1, punch = 1, low = 47, decay = 0.2 } = {}) {
    let phase = 0;
    play(
      bus,
      at,
      0.55,
      (t) => {
        phase += (low + 190 * punch * Math.exp(-t / 0.022) + 36 * Math.exp(-t / 0.07)) / SR;
        const body = Math.sin(TAU * phase) * struck(t, 0.001, decay);
        const click = t < 0.006 ? noise() * 0.35 * (1 - t / 0.006) : 0;
        return Math.tanh((body + click) * 1.7) * 0.75;
      },
      { gain },
    );
  },

  clap(bus, at, { gain = 1, tone = 1500, decay = 0.1, pan = 0 } = {}) {
    const band1 = filter('band', 1.1);
    const top = filter('high');
    play(
      bus,
      at,
      0.5,
      (t) => {
        const flam = [0, 0.011, 0.022].reduce(
          (sum, d) => sum + (t >= d ? Math.exp(-(t - d) / 0.006) : 0),
          0,
        );
        const tail = t >= 0.022 ? Math.exp(-(t - 0.022) / decay) : 0;
        const n = noise();
        return (band1(n, tone) * 1.5 + top(n, 5000) * 0.25) * (flam * 0.5 + tail * 0.7);
      },
      { gain, pan },
    );
  },

  snare(bus, at, { gain = 1, pitch = 190, decay = 0.11 } = {}) {
    const bright = filter('high');
    let phase = 0;
    play(
      bus,
      at,
      0.4,
      (t) => {
        phase += (pitch + 90 * Math.exp(-t / 0.012)) / SR;
        return (
          Math.sin(TAU * phase) * struck(t, 0.001, 0.055) * 0.8 +
          bright(noise(), 1700) * struck(t, 0.001, decay) * 0.55
        );
      },
      { gain },
    );
  },

  hat(bus, at, { gain = 1, decay = 0.03, pan = 0.15 } = {}) {
    const top = filter('high', 0.9);
    const ratios = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
    play(
      bus,
      at,
      decay * 7,
      (t) => {
        const metal =
          ratios.reduce((sum, r) => sum + Math.sign(Math.sin(TAU * 3170 * r * t)), 0) / 6;
        return top(metal * 0.5 + noise() * 0.6, 8200) * struck(t, 0.0008, decay);
      },
      { gain, pan },
    );
  },

  shaker(bus, at, { gain = 1, pan = -0.35 } = {}) {
    const air = filter('band', 0.8);
    play(
      bus,
      at,
      0.1,
      (t) => air(noise(), 6800) * Math.sin(Math.PI * Math.min(1, t / 0.075)) ** 2,
      { gain, pan },
    );
  },

  rim(bus, at, { gain = 1, pan = 0.25 } = {}) {
    play(
      bus,
      at,
      0.1,
      (t) =>
        (Math.sin(TAU * 1720 * t) * 0.6 + Math.sin(TAU * 2890 * t) * 0.3 + noise() * 0.15) *
        struck(t, 0.0005, 0.013),
      { gain, pan },
    );
  },

  /** A clock: two dry wooden clicks of slightly different pitch. */
  tick(bus, at, { gain = 1, high = false, pan = 0.3 } = {}) {
    const body = filter('band', 6);
    play(
      bus,
      at,
      0.08,
      (t) => body(t < 0.0015 ? noise() * 3 : 0, high ? 3900 : 2900) * Math.exp(-t / 0.02),
      { gain: gain * 2.2, pan },
    );
  },

  /** Noise swept upwards into a beat. */
  riser(bus, at, length, { gain = 1, from = 400, to = 9000 } = {}) {
    for (const pan of [-0.7, 0.7]) {
      const sweep = filter('band', 1.6);
      play(
        bus,
        at,
        length,
        (t) => {
          const u = t / length;
          return sweep(noise(), from * (to / from) ** u) * u ** 2.2;
        },
        { gain, pan },
      );
    }
  },

  /** Low boom and a wash of air: the floor under a big cut. */
  impact(bus, at, { gain = 1, seconds = 2.2 } = {}) {
    let phase = 0;
    play(
      bus,
      at,
      seconds,
      (t) => {
        phase += (34 + 50 * Math.exp(-t / 0.09)) / SR;
        return Math.tanh(Math.sin(TAU * phase) * 2) * Math.exp(-t / 0.5);
      },
      { gain: gain * 0.7 },
    );
    for (const pan of [-0.8, 0.8]) {
      const air = filter('high');
      play(bus, at, seconds, (t) => air(noise(), 3800) * struck(t, 0.002, 0.42), {
        gain: gain * 0.24,
        pan,
      });
    }
  },
});
