// The studio's band. Each player adds one note or hit to a bus; `band(seed)`
// gives every instrument the same seeded noise so a track is repeatable.
import { SR, filter, held, hz, play, rng, saw, struck } from './dsp.mjs';

const TAU = Math.PI * 2;

export function band(seed) {
  const random = rng(seed);
  const noise = () => random() * 2 - 1;

  return {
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

    /** Round low bass with a touch of grit so it survives a phone speaker. */
    bass(bus, at, length, midi, { gain = 1, cutoff = 900, grit = 0.35 } = {}) {
      const f = hz(midi);
      const low = filter('low', 1.1);
      let phase = 0;
      play(
        bus,
        at,
        length + 0.06,
        (t) => {
          phase = (phase + f / SR) % 1;
          const raw = saw(phase, f / SR) * grit + Math.sin(TAU * phase) * 0.85;
          return (
            Math.tanh(low(raw, 160 + cutoff * Math.exp(-t / 0.13)) * 1.5) *
            held(t, length, 0.004, 0.05) *
            0.8
          );
        },
        { gain },
      );
    },

    /** Long sub that can slide from one note to another. */
    sub(bus, at, length, midi, { gain = 1, from = midi, slide = 0.12, decay = 1.4 } = {}) {
      let phase = 0;
      play(
        bus,
        at,
        length + 0.1,
        (t) => {
          phase += hz(midi + (from - midi) * Math.exp(-t / slide)) / SR;
          const s = Math.sin(TAU * phase);
          return Math.tanh(s * 2.1) * 0.62 * held(t, length, 0.004, 0.1) * Math.exp(-t / decay);
        },
        { gain },
      );
    },

    /** Wide detuned saws through a filter that opens and closes: stabs and swells. */
    saws(
      bus,
      at,
      length,
      notes,
      {
        gain = 1,
        open = 5200,
        shut = 900,
        sweep = 0.25,
        attack = 0.006,
        release = 0.12,
        width = 0.8,
        detune = 0.11,
      } = {},
    ) {
      for (const midi of notes) {
        for (let v = 0; v < 5; v++) {
          const spread = (v - 2) / 2;
          const step = hz(midi + spread * detune) / SR;
          const low = filter('low', 0.9);
          let phase = random();
          play(
            bus,
            at,
            length + release,
            (t) => {
              phase = (phase + step) % 1;
              return (
                low(saw(phase, step), shut + (open - shut) * Math.exp(-t / sweep)) *
                held(t, length, attack, release)
              );
            },
            { gain: (gain * 0.2) / Math.sqrt(notes.length), pan: spread * width },
          );
        }
      }
    },

    /** A slow pad: the same saws, opening over the note. */
    pad(
      bus,
      at,
      length,
      notes,
      { gain = 1, from = 400, to = 2400, attack = 0.4, release = 0.6 } = {},
    ) {
      for (const [n, midi] of notes.entries()) {
        for (const side of [-1, 1]) {
          const low = filter('low', 0.75);
          const step = hz(midi + side * 0.06) / SR;
          let phase = random();
          play(
            bus,
            at,
            length + release,
            (t) => {
              phase = (phase + step * (1 + 0.0012 * Math.sin(TAU * 0.6 * t + n))) % 1;
              return (
                low(saw(phase, step), from + (to - from) * Math.min(1, t / length)) *
                held(t, length, attack, release)
              );
            },
            { gain: (gain * 0.3) / Math.sqrt(notes.length), pan: side * 0.85 },
          );
        }
      }
    },

    /** Plucked string (Karplus-Strong), bright at the start and warm after. */
    pluck(bus, at, midi, { gain = 1, pan = 0, decay = 0.996, bright = 0.5, seconds = 1.6 } = {}) {
      const period = SR / hz(midi) - 0.5;
      const size = Math.floor(period);
      const frac = period - size;
      const line = new Float64Array(size + 1);
      let last = 0;
      for (let i = 0; i <= size; i++) line[i] = last = last * (1 - bright) + noise() * bright;
      let i = 0;
      let prev = 0;
      play(
        bus,
        at,
        seconds,
        () => {
          const a = line[i % (size + 1)];
          const b = line[(i + 1) % (size + 1)];
          const out = a * frac + b * (1 - frac);
          line[i % (size + 1)] = (out + prev) * 0.5 * decay;
          prev = out;
          i += 1;
          return out * Math.min(1, (seconds - i / SR) * 20);
        },
        { gain: gain * 1.5, pan },
      );
    },

    /** Electric piano: two-operator FM with a bell that fades before the tone. */
    keys(bus, at, length, notes, { gain = 1, bell = 1, strum = 0.008 } = {}) {
      for (const [n, midi] of notes.entries()) {
        const f = hz(midi);
        play(
          bus,
          at + n * strum,
          length + 0.3,
          (t) => {
            const wobble = 1 + 0.12 * Math.sin(TAU * 4.6 * t);
            const tone = Math.sin(TAU * f * t + Math.sin(TAU * f * t) * 1.5 * Math.exp(-t / 0.5));
            const ping = Math.sin(
              TAU * f * t + Math.sin(TAU * f * 14 * t) * 0.35 * bell * Math.exp(-t / 0.08),
            );
            return (
              (tone * 0.6 + ping * 0.4) *
              struck(t, 0.003, 0.9) *
              held(t, length, 0.003, 0.25) *
              wobble
            );
          },
          {
            gain: (gain * 0.42) / Math.sqrt(notes.length),
            pan: (n / Math.max(1, notes.length - 1) - 0.5) * 0.7,
          },
        );
      }
    },

    /** Felt piano: slightly stretched partials, each dying at its own rate, under a soft hammer. */
    piano(bus, at, midi, { gain = 1, seconds = 3, pan = 0, soft = 1 } = {}) {
      const f = hz(midi);
      const thud = filter('low');
      play(
        bus,
        at,
        seconds,
        (t) => {
          let v = 0;
          for (let k = 1; k <= 8; k++) {
            const partial = f * k * Math.sqrt(1 + 0.0004 * k * k);
            if (partial > 9000) break;
            const beat = 1 + 0.0007 * (k % 2 ? 1 : -1);
            v +=
              ((Math.sin(TAU * partial * t) + Math.sin(TAU * partial * beat * t)) *
                0.5 *
                Math.exp(-t * (0.8 + k * 0.75 * soft))) /
              k ** (1.1 + 0.5 * soft);
          }
          return (
            (v + thud(noise(), 420) * Math.exp(-t / 0.02) * 0.4) *
            Math.min(1, t / 0.003) *
            Math.min(1, (seconds - t) * 8)
          );
        },
        { gain: gain * 0.6, pan },
      );
    },

    /** Glass chime. */
    chime(bus, at, midi, { gain = 1, pan = 0, seconds = 1.6 } = {}) {
      const f = hz(midi);
      play(
        bus,
        at,
        seconds,
        (t) =>
          [
            [1, 1, 0.6],
            [2.76, 0.4, 0.3],
            [5.4, 0.2, 0.12],
          ].reduce((sum, [r, a, d]) => sum + a * Math.sin(TAU * f * r * t) * Math.exp(-t / d), 0) *
          Math.min(1, t / 0.001),
        { gain: gain * 0.35, pan },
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
  };
}
