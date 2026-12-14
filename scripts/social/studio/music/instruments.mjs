// The studio's band. Each player adds one note or hit to a bus; `band(seed)`
// gives every instrument the same seeded noise so a track is repeatable.
import { SR, filter, held, hz, play, rng, saw, struck } from './dsp.mjs';
import { drumKit } from './drums.mjs';

const TAU = Math.PI * 2;

export function band(seed) {
  const random = rng(seed);
  const noise = () => random() * 2 - 1;

  return {
    ...drumKit(noise),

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
    keys(bus, at, length, notes, { gain = 1, bell = 1, strum = 0.008, tremolo = 0.12 } = {}) {
      for (const [n, midi] of notes.entries()) {
        const f = hz(midi);
        play(
          bus,
          at + n * strum,
          length + 0.3,
          (t) => {
            const wobble = 1 + tremolo * Math.sin(TAU * 4.6 * t);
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
  };
}
