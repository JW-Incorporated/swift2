// What the composers share: seeded choices, and a melody that moves the way a
// sung line does, mostly by step and at home on the chord.
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const pick = (random, list) => list[Math.floor(random() * list.length)];

/** `count` different entries of `list`, in seeded order. */
export function draw(random, list, count = list.length) {
  const left = [...list];
  return range(count).map(() => left.splice(Math.floor(random() * left.length), 1)[0]);
}

const NOTE_LISTS = ['saws', 'pad', 'keys'];
const NOTES = ['pluck', 'piano', 'chime'];

/** The same players, every pitch moved by `shift` semitones. */
export function transposed(players, shift) {
  const out = { ...players };
  for (const name of NOTE_LISTS)
    out[name] = (bus, at, length, notes, options) =>
      players[name](
        bus,
        at,
        length,
        notes.map((note) => note + shift),
        options,
      );
  for (const name of NOTES)
    out[name] = (bus, at, note, options) => players[name](bus, at, note + shift, options);
  for (const name of ['bass', 'sub'])
    out[name] = (bus, at, length, note, options = {}) =>
      players[name](bus, at, length, note + shift, {
        ...options,
        ...(options.from === undefined ? {} : { from: options.from + shift }),
      });
  return out;
}

/**
 * A line of notes for `onsets` (beats): chord tones on the beat, steps of `scale` between, staying within
 * `low` to `high`. `chordAt(beat)` gives the chord's notes. Returns [[beat, midi], ...].
 */
export function melody(random, onsets, { chordAt, scale, low, high, start }) {
  const pitchClass = (note) => ((note % 12) + 12) % 12;
  const pool = (allowed) =>
    range(high - low + 1)
      .map((n) => low + n)
      .filter((note) => allowed.some((a) => pitchClass(a) === pitchClass(note)));
  let last = start ?? Math.round((low + high) / 2);
  return onsets.map((beat) => {
    const strong = Number.isInteger(beat);
    const near = pool(strong ? chordAt(beat) : scale)
      .filter((note) => note !== last || random() < 0.15)
      .sort((a, b) => Math.abs(a - last) - Math.abs(b - last));
    const reach = strong ? 4 : 2;
    last = near[Math.floor(random() ** 1.3 * Math.min(reach, near.length))];
    return [beat, last];
  });
}
