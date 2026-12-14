// The cutting bench: a format says what comes next and for how many beats, and gets back a studio
// timeline. It keeps the beat count, sets the type, and writes down where every word on screen came
// from, so the gate can check the words against their source without trusting the format.
import { beatSeconds } from '../studio/music/tracks.mjs';
import { addTrack } from './music.mjs';
import { claimsFor } from './claims.mjs';
import { line } from './lines.mjs';
import { loud, readingTime, setType } from './words.mjs';

/** Where words go: under a picture, above a held phone, or alone in the middle. Pixels on 1080x1920. */
export const ZONES = { low: { y: 1130, height: 340 }, high: { y: 262, height: 300 }, middle: { y: 700, height: 460 } };
/** Seconds of film before the moment each scene is synced on (studio/scenes.mjs). */
export const RUN_UP = { decode: 1.15, open: 0.6, tap1: 0.95, enter: 2.3, enterNear: 1.4 };
/** The site as a phone in the hand, lower half of the frame. */
export const HELD = { zoom: 0.8, x: 0.5, y: 1.55 };

/** A backdrop colour as the dark ground behind words, so a scrim keeps the era's tint and is not plain black. */
const inkOf = (hex) => [1, 3, 5].map((i) => Math.round(Number.parseInt(hex.slice(i, i + 2), 16) * 0.7)).join(',');

export function startCut({ id, title, track, look, backdrop = '#07070b', facts, calm = false }) {
  const { beats, framesPerBeat } = addTrack(track);
  const perBeat = beatSeconds({ framesPerBeat });
  const reel = { id, title, track, backdrop, ...(calm ? { calm } : {}), scenes: {}, shots: [], text: [], poster: { beat: 1, top: 180 } };
  const said = [];
  const cut = {
    reel, said, beats, perBeat, look,
    at: 0,
    left: () => beats - cut.at,
    seconds: (n) => n * perBeat,
    /** Film long enough for `n` beats at `speed`, with a little over. */
    film: (n, speed = 1) => Math.ceil((n * perBeat * speed + 0.5) * 10) / 10,
    /** Where the moment a film calls `mark` falls: as late as its run-up allows, on a half beat. */
    after: (runUp) => Math.max(0.5, Math.floor((runUp / perBeat) * 2) / 2),
    scene(name, options) {
      reel.scenes[name] = options;
      return name;
    },
    /** Puts a film on screen for `len` beats. A drawn film is made exactly long enough. */
    shot(scene, len, options = {}) {
      const film = reel.scenes[scene];
      if (film?.scene === 'drawn') film.seconds = Math.max(film.seconds ?? 0, Math.ceil((len * perBeat + 0.45) * 10) / 10);
      const picture = Array.isArray(scene) ? {} : { scene };
      reel.shots.push({ ...picture, at: cut.at, len, ...(film?.scene === 'drawn' ? { in: 0, speed: 1 } : {}), ...options });
      cut.at += len;
      return cut;
    },
    /** A line on screen. `from` is `{ story, field }` for words of a story, `{ frame, slots }` for ours, `{ written, line }` for a script's. */
    say(piece, from, { at, len, zone = 'low', face = 'serif', most = 190, least, stacked, hard = false, ...style }) {
      const { y, height } = typeof zone === 'string' ? ZONES[zone] : zone;
      const { lines, size } = setType(loud(piece), { face, height, most, least, stacked });
      const top = zone === 'middle' ? y + Math.round((height - lines.length * size) / 2) : y;
      reel.text.push({ at, len, lines, size, y: top, accent: look.accent, ...(face === 'serif' ? {} : { face }), ...(hard ? { hard: true } : { step: 0.08, fade: 0.12 }), ...(style.scrim ? { ink: inkOf(look.bg) } : {}), ...style });
      const plain = piece.replaceAll('*', '');
      const claims = claimsFor(plain, from, facts);
      if (claims.length) reel.text.at(-1).claims = claims;
      said.push({ text: plain, ...from });
      return cut;
    },
    /** The end card: the address, and under it that fans made this. `middle` is for a screen without a phone in it; in a calm piece it stands on a dark ground of its own, below the picture. */
    address({ at, len, middle = false }) {
      const y = calm ? 1130 : middle ? 820 : 290;
      cut.say(...line('site'), { at, len, zone: { y, height: 130 }, face: 'plain', most: 116, hard: true, ...(calm ? { scrim: 'down' } : {}) });
      return cut.say(...line('fan-made'), { at, len, zone: { y: y + 138, height: 80 }, face: 'plain', most: 64, least: 64, hard: true });
    },
    /** Several pieces one after another inside `len` beats, each with time for its words. */
    tell(pieces, from, { at, len, ...style }) {
      const need = pieces.map(readingTime);
      const total = need.reduce((sum, n) => sum + n, 0);
      if (total > len * perBeat + 0.35) throw new Error(`${pieces.length} lines need ${total.toFixed(1)} s and have ${(len * perBeat).toFixed(1)} s`);
      let from0 = at;
      pieces.forEach((piece, i) => {
        // A piece starts on a half beat, so words change with the music.
        const until = i === pieces.length - 1 ? at + len : Math.max(from0 + 1, Math.round((from0 + (need[i] / total) * len) * 2) / 2);
        cut.say(piece, from, { at: from0, len: until - from0, ...style });
        from0 = until;
      });
      return cut;
    },
    done(poster) {
      if (Math.abs(cut.at - beats) > 1e-6) throw new Error(`"${id}" fills ${cut.at} of ${beats} beats`);
      reel.poster = { ...reel.poster, ...poster };
      return { reel, said };
    },
  };
  return cut;
}

/** Beats the pieces need to be read, rounded up to `step`: even numbers end a shot on a strong beat. */
export const beatsFor = (pieces, perBeat, least = 2, step = 2) => Math.max(least, Math.ceil((pieces.reduce((sum, p) => sum + readingTime(p), 0) / perBeat) / step) * step);

/** Runs segments `{ least, grow?, go(len) }` so that together they fill what is left of the track. */
export function fillCut(cut, segments) {
  let spare = cut.left() - segments.reduce((sum, { least }) => sum + least, 0);
  if (spare < 0) throw new Error(`the cut needs ${-spare} more beats`);
  const lengths = segments.map(({ least }) => least);
  const growing = segments.flatMap(({ grow }, i) => (grow ? [i] : []));
  for (let i = 0; spare > 0; i++, spare--) lengths[growing[i % growing.length]] += 1;
  segments.forEach(({ go }, i) => go(lengths[i]));
}

/** The way one shot becomes the next, cycled from a start so neighbours differ. */
const ENTRANCES = [
  { type: 'whip', len: 0.5, from: 'right' }, { type: 'punch', len: 0.5, amount: 0.5, flash: 0.35 }, { type: 'slash', len: 0.5 },
  { type: 'whip', len: 0.5, from: 'bottom' }, { type: 'iris', len: 0.7, y: 0.36 }, { type: 'whip', len: 0.5, from: 'left' },
];
/** The only way in a calm piece. */
export const FADE = Object.freeze({ type: 'fade', len: 0.6 });
export const entrance = (n) => ENTRANCES[((n % ENTRANCES.length) + ENTRANCES.length) % ENTRANCES.length];
