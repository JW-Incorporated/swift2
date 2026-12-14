// The contract of a reel timeline, checked before anything is filmed. Pure: no
// browser, no files. A planner calls timelineFindings() on what it wrote; what
// the stories in it say is checked apart, by stories.mjs.
import { ITEM_ID_RE } from '../lib/video-render.mjs';
import { VIDEO_ID_RE } from '../lib/video-item.mjs';
import { TRACKS, beatSeconds } from './music/tracks.mjs';
import { sceneOptions } from './scene-options.mjs';
import { either, flag, list, map, number, object, oneOf, text, tuple, whole } from './shape.mjs';
import { ENTERS } from './vocabulary.mjs';

/** How long a reel runs, in seconds. */
export const REEL_SECONDS = Object.freeze({ min: 12, max: 20 });
export const MAX_SEED = 999_999;

const id = text(VIDEO_ID_RE, 'a name of letters, digits, "-" and "_"');
const story = text(ITEM_ID_RE, 'an id of a-z, 0-9 and "-"');
const hex = text(/^#[0-9a-fA-F]{6}$/, 'a colour such as #ffd166');
const ink = text(/^\d{1,3},\d{1,3},\d{1,3}$/, 'three numbers such as 12,24,34');
const beat = number(0, 64);
const beats = number(0.05, 64);
const ease = oneOf(['linear', 'in', 'out', 'inOut', 'sine']);
const spot = oneOf(['card', 'photo', 'tile', 'block']);
const part = number(0, 1);

const cameraKey = object(
  { b: beat },
  {
    zoom: number(0.2, 40),
    x: number(-3, 3),
    y: number(-3, 3),
    tilt: number(-45, 45),
    ease,
    spot,
    fill: oneOf(['cover', 'width', 'middle', 'none', 'under']),
  },
);
const enter = object(
  { type: oneOf(ENTERS) },
  {
    len: beats,
    from: oneOf(['left', 'right', 'top', 'bottom']),
    amount: number(0, 3),
    flash: part,
    color: hex,
    x: part,
    y: part,
  },
);
const dim = either((value) =>
  typeof value === 'object' ? object({ from: part, to: part }) : number(0, 1),
);
const speed = either((value) =>
  Array.isArray(value) ? list(tuple(beat, number(0, 8)), 1, 12) : number(0, 8),
);
const motion = {
  speed,
  cam: list(cameraKey, 1, 24),
  enter,
  kick: number(0, 0.2),
  dim,
  grade: number(0.5, 2),
};
const many = {
  ...motion,
  in: number(0, 60),
  crop: spot,
  focus: list(part, 1, 24),
  stagger: number(0, 2),
  reveal: number(0.01, 4),
  lead: number(0, 8),
};
const shot = either((value) => {
  const at = { at: beat, len: beats };
  const ids = (low, high) => list(id, low, high);
  if (value?.tiles !== undefined)
    return object({ tiles: ids(2, 24), ...at }, { ...many, cols: whole(1, 6) });
  if (value?.strips !== undefined) return object({ strips: ids(2, 8), ...at }, many);
  return object(
    { scene: id, ...at },
    { ...motion, in: number(0, 60), sync: object({ mark: text(/^[a-z]+\d?$/, 'a mark'), beat }) },
  );
});

const calendarDay = text(/^\d{4}-\d{2}-\d{2}$/, 'a day such as 2026-12-22');

/** Where a date, number or distance in the words comes from. */
const claim = either((value) => {
  const says = text(/^[^<>*]{1,40}$/, 'the words it stands behind');
  if (value?.count !== undefined) return object({ says, count: oneOf(['eras', 'solo']) });
  if (value?.song !== undefined)
    return object({ says, chapter: story, song: text(/^[^<>*]{1,60}$/, 'a song') });
  if (value?.clue !== undefined)
    return object({ says, clue: story, at: oneOf(['plant', 'payoff', 'words', 'gap']) });
  if (value?.weekTo !== undefined) return object({ says, weekTo: calendarDay });
  if (value?.on !== undefined) return object({ says, story, on: calendarDay });
  if (value?.fact !== undefined)
    return object({
      says,
      chapter: story,
      fact: oneOf(['months', 'years', 'songs', 'albums', 'itself']),
    });
  if (value?.chapter !== undefined) return object({ says, story, chapter: story });
  if (value?.from !== undefined)
    return object({
      says,
      from: story,
      to: story,
      unit: oneOf(['days', 'weeks', 'months', 'years']),
    });
  return object({ says, story, field: oneOf(['date', 'title', 'summary', 'body']) });
});

const words = object(
  {
    at: beat,
    len: beats,
    lines: list(
      text(/^(?=.*[\p{L}\p{N}])[^<>{}\\\p{C}]{1,28}$/u, '1 to 28 plain characters'),
      1,
      4,
    ),
  },
  {
    size: number(64, 300),
    y: number(0, 1920),
    align: oneOf(['left', 'center']),
    face: oneOf(['serif', 'italic', 'plain']),
    color: hex,
    accent: hex,
    ink,
    scrim: oneOf(['up', 'down']),
    step: number(0, 1),
    fade: number(0.01, 2),
    hard: flag,
    still: flag,
    plate: flag,
    claims: list(claim, 1, 4),
  },
);

const timeline = object(
  {
    id,
    title: text(/^[^<>{}\\\p{C}]{3,80}$/u, '3 to 80 plain characters'),
    track: (value, where) => oneOf(Object.keys(TRACKS))(value, where),
    scenes: map(VIDEO_ID_RE, sceneOptions, 1, 80),
    shots: list(shot, 2, 60),
    text: list(words, 1, 30),
    poster: object({ beat }, { top: number(0, 570) }),
  },
  {
    seed: whole(1, MAX_SEED),
    beats: whole(4, 64),
    backdrop: hex,
    calm: flag,
    butterflies: object(
      { at: beat },
      { x: part, y: part, count: whole(1, 80), seconds: number(0.5, 8) },
    ),
  },
);

const near = (a, b) => Math.abs(a - b) < 1e-6;

/** How much larger a picture of a calm reel may get in a second. */
const CALM_PUSH = 0.02;
/** A camera of a calm reel may push in slowly on one spot, at one speed, and do nothing else. */
const drifts = (cam, perBeat) =>
  cam.every((key, i) => {
    if (key.x !== undefined || key.y !== undefined || key.tilt) return false;
    if (i === 0) return true;
    const before = cam[i - 1];
    const grows = (key.zoom ?? 1) / (before.zoom ?? 1) - 1;
    const same = key.spot === before.spot && key.fill === before.fill && key.ease === 'linear';
    return same && grows >= 0 && grows <= CALM_PUSH * (key.b - before.b) * perBeat;
  });

/** Checks that need the whole timeline: names that meet, beats that fit. */
function wholeFindings(reel) {
  const found = [];
  const track = TRACKS[reel.track];
  const last = reel.beats ?? track.beats;
  if (last > track.beats) found.push(`beats is ${last}, but ${reel.track} has ${track.beats}`);
  const seconds = last * beatSeconds(track);
  if (seconds < REEL_SECONDS.min || seconds > REEL_SECONDS.max)
    found.push(
      `the reel runs ${seconds.toFixed(1)} s, must be ${REEL_SECONDS.min} to ${REEL_SECONDS.max} s`,
    );

  if (reel.calm)
    for (const [i, { kick, enter, cam = [] }] of reel.shots.entries()) {
      if (kick || enter?.flash || (enter && !['cut', 'fade'].includes(enter.type)))
        found.push(`shots[${i}] kicks, flashes or enters by more than a fade in a calm reel`);
      if (!drifts(cam, beatSeconds(track)))
        found.push(`shots[${i}] moves its camera by more than a slow push in a calm reel`);
    }

  const used = new Set();
  let at = 0;
  for (const [i, s] of reel.shots.entries()) {
    const ids = s.tiles ?? s.strips ?? [s.scene];
    for (const name of ids) {
      used.add(name);
      if (!Object.hasOwn(reel.scenes, name))
        found.push(`shots[${i}] uses scene "${name}", which is not in scenes`);
    }
    if (!near(s.at, at)) found.push(`shots[${i}] starts at beat ${s.at}, must start at ${at}`);
    at = s.at + s.len;
    if (s.focus && s.focus.length !== ids.length)
      found.push(`shots[${i}].focus must name every tile`);
    if (s.sync && (s.sync.beat < s.at || s.sync.beat > at))
      found.push(`shots[${i}].sync.beat is outside the shot`);
    if (s.in !== undefined && s.sync) found.push(`shots[${i}] has both in and sync`);
    for (const [name, keys] of [
      ['cam', s.cam?.map((key) => key.b)],
      ['speed', Array.isArray(s.speed) ? s.speed.map(([b]) => b) : undefined],
    ])
      if (keys?.some((b, n) => n > 0 && b <= keys[n - 1]))
        found.push(`shots[${i}].${name} beats must rise`);
  }
  if (!near(at, last)) found.push(`the shots end at beat ${at}, must end at ${last}`);
  for (const name of Object.keys(reel.scenes))
    if (!used.has(name)) found.push(`scene "${name}" is never used`);
  for (const [i, t] of reel.text.entries())
    if (t.at + t.len > last + 1e-6) found.push(`text[${i}] runs past beat ${last}`);
  if (reel.poster.beat > last) found.push(`poster.beat is past beat ${last}`);
  if (reel.butterflies && reel.butterflies.at > last)
    found.push(`butterflies.at is past beat ${last}`);
  return found;
}

/** Everything wrong with a timeline as data; `[]` when it may be filmed. */
export function timelineFindings(reel) {
  const found = timeline(reel, 'reel');
  return found.length ? found : wholeFindings(reel);
}

/** The timeline, or an error that lists everything wrong with it. */
export function parseTimeline(json) {
  let reel;
  try {
    reel = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (err) {
    throw new Error(`the timeline is not JSON: ${err.message}`, { cause: err });
  }
  const found = timelineFindings(reel);
  if (found.length) throw new Error(`the timeline is refused:\n  ${found.join('\n  ')}`);
  return reel;
}
