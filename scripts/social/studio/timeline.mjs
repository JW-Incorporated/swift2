// The editor's arithmetic, with no browser and no files: a reel (data) and the
// films' metadata in, what is on screen at any instant out.
//
// A reel counts in beats of its track. Shots:
//   { scene, at, len, in | sync:{mark,beat}, speed, cam:[{b,zoom,x,y,tilt,ease}], enter:{type,len,...}, kick, dim }
//   { tiles:[scene...], cols, ... } is a wall; { strips:[scene...] } is upright slices.
// Both arrive one by one with `reveal` beats between them, `lead` beats already gone at the cut.
// `in` is seconds into the film; `sync` lands a film's mark on a beat instead.
// `speed` is a number, or [[beat, speed], ...] for a ramp. Camera beats count from the shot's start.
import { EASE } from './film.mjs';
import { TRACKS, beatSeconds } from './music/tracks.mjs';

export const FRAME = Object.freeze({ width: 1080, height: 1920, fps: 30 });
/** Where text survives every app's own buttons and captions: px on a 1080x1920 frame. */
export const SAFE = Object.freeze({ left: 70, right: 950, top: 250, bottom: 1470 });
export const ENTERS = ['cut', 'punch', 'whip', 'iris', 'slash', 'flash', 'drop'];

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const ease = (name, u) => (EASE[name] ?? EASE.out)(clamp(u, 0, 1));
const lerp = (a, b, u) => a + (b - a) * u;
export const snappy = (u) => (u >= 1 ? 1 : 1 - 2 ** (-10 * clamp(u, 0, 1)));

/** Film seconds covered after `beats` of a shot: the area under its speed curve. */
export function travelled(speed, beats, perBeat) {
  if (typeof speed === 'number') return speed * beats * perBeat;
  let sum = 0;
  for (const [i, [from, v]] of speed.entries()) {
    const [to, w] = speed[i + 1] ?? [Infinity, v];
    if (beats <= from) break;
    const end = Math.min(beats, to);
    const exit = to === Infinity ? v : lerp(v, w, (end - from) / (to - from));
    sum += ((v + exit) / 2) * (end - from) * perBeat;
  }
  return sum;
}

/** The film second where a shot starts, from `in` or from its `sync` mark. */
export function shotStart(shot, film, perBeat) {
  if (!shot.sync) return shot.in ?? 0;
  const mark = film.marks[shot.sync.mark];
  if (mark === undefined)
    throw new Error(
      `scene "${shot.scene}" has no mark "${shot.sync.mark}"; it has ${Object.keys(film.marks).join(', ') || 'none'}`,
    );
  return mark - travelled(shot.speed ?? 1, shot.sync.beat - shot.at, perBeat);
}

export function cameraAt(cam, beat) {
  const keys = cam?.length ? cam : [{ b: 0 }];
  const full = (k) => ({ zoom: 1, x: 0.5, y: 0.5, tilt: 0, ...k });
  let i = keys.findIndex((k) => k.b > beat);
  if (i === 0) return full(keys[0]);
  if (i < 0) return full(keys.at(-1));
  const [a, b] = [full(keys[i - 1]), full(keys[i])];
  const u = ease(b.ease ?? 'inOut', (beat - a.b) / (b.b - a.b));
  return {
    zoom: Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom), u)),
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    tilt: lerp(a.tilt, b.tilt, u),
  };
}

/**
 * A camera key that names a film's spot becomes plain numbers. `fill: "cover"` fills the frame with it,
 * keeping its bottom left corner, where titles sit; `"width"` fits it across. `zoom` then multiplies.
 */
export function aimCamera(cam, film) {
  return (cam ?? []).map((key) => {
    if (!key.spot) return key;
    const spot = film?.spots?.[key.spot];
    if (!spot)
      throw new Error(
        `no spot "${key.spot}" in this film; it has ${Object.keys(film?.spots ?? {}).join(', ') || 'none'}`,
      );
    const zoom =
      (key.fill === 'width' ? 1 / spot.w : Math.max(1 / spot.w, 1 / spot.h)) * (key.zoom ?? 1);
    const seen = 1 / zoom;
    return {
      ...key,
      zoom,
      x: seen < spot.w ? spot.x + seen / 2 : spot.x + spot.w / 2,
      y: seen < spot.h ? spot.y + spot.h - seen / 2 : spot.y + spot.h / 2,
    };
  });
}

/** Camera as a transform. Zoomed in, the picture always covers the frame; zoomed out, it is a held phone and x, y say where in the free space it sits. */
export function cameraTransform({ zoom, x, y, tilt }) {
  const cover = (focus, size) =>
    zoom >= 1
      ? clamp(size / 2 - focus * size * zoom, size - size * zoom, 0)
      : (size - size * zoom) * focus;
  return { x: cover(x, FRAME.width), y: cover(y, FRAME.height), zoom, tilt };
}

function enterStyle(enter, beat, incoming) {
  const len = enter?.len ?? 0.5;
  const u = beat / len;
  if (!enter || enter.type === 'cut' || u >= 1) return {};
  const go = snappy(u);
  const side = enter.from === 'left' || enter.from === 'top' ? -1 : 1;
  const axis = enter.from === 'top' || enter.from === 'bottom' ? 'shiftY' : 'shiftX';
  const span = axis === 'shiftY' ? FRAME.height : FRAME.width;
  if (enter.type === 'whip')
    return { [axis]: incoming ? side * span * (1 - go) : -side * span * go };
  if (!incoming) return enter.type === 'punch' ? { scale: 1 + go * 0.25 } : {};
  if (enter.type === 'punch') return { scale: 1 + (enter.amount ?? 0.35) * (1 - go) };
  if (enter.type === 'drop')
    return { scale: 1 - 0.12 * (1 - go), shiftY: -FRAME.height * (1 - go) };
  if (enter.type === 'iris')
    return {
      clip: `circle(${(ease('inOut', u) * 125).toFixed(3)}% at ${(enter.x ?? 0.5) * 100}% ${(enter.y ?? 0.5) * 100}%)`,
    };
  if (enter.type === 'slash') {
    const edge = lerp(-40, 140, ease('inOut', u));
    return { clip: `polygon(0 0, ${edge + 25}% 0, ${edge - 25}% 100%, 0 100%)` };
  }
  return {};
}

/** Frames of `film` a second `t` falls on, never past either end. */
const frameAt = (film, t) => clamp(Math.round(t * film.fps), 0, film.frames - 1);

/** Shots with their film start, speed and end worked out; throws on anything a planner got wrong. */
export function resolveReel(reel, films) {
  const track = TRACKS[reel.track];
  if (!track)
    throw new Error(`reel "${reel.id}" names unknown track ${JSON.stringify(reel.track)}`);
  const perBeat = beatSeconds(track, FRAME.fps);
  const filmOf = (id) =>
    films[id] ??
    (() => {
      throw new Error(`reel "${reel.id}" uses scene "${id}", which is not in its scenes`);
    })();
  const shots = reel.shots.map((shot, i) => {
    const ids = shot.tiles ?? shot.strips ?? [shot.scene];
    ids.forEach(filmOf);
    if (shot.enter && !ENTERS.includes(shot.enter.type))
      throw new Error(`shot ${i} enters by "${shot.enter.type}"; choose ${ENTERS.join(', ')}`);
    const start = shot.scene ? shotStart(shot, filmOf(shot.scene), perBeat) : (shot.in ?? 0);
    const end = start + travelled(shot.speed ?? 1, shot.len, perBeat);
    if (
      shot.scene &&
      (start < -0.02 || end > filmOf(shot.scene).frames / filmOf(shot.scene).fps + 0.25)
    ) {
      throw new Error(
        `shot ${i} ("${shot.scene}") runs from ${start.toFixed(2)} s to ${end.toFixed(2)} s of a ${(filmOf(shot.scene).frames / filmOf(shot.scene).fps).toFixed(2)} s film`,
      );
    }
    const crops = shot.crop ? ids.map((id) => films[id].spots?.[shot.crop] ?? null) : null;
    if (crops?.includes(null))
      throw new Error(`shot ${i} crops to "${shot.crop}", which one of its films does not have`);
    return {
      speed: 1,
      ...shot,
      cam: aimCamera(shot.cam, films[shot.scene]),
      crops,
      ids,
      start,
      filmEnd: end,
    };
  });
  const beats = reel.beats ?? track.beats;
  for (let at = 0, i = 0; i <= shots.length; i++) {
    const next = shots[i]?.at ?? beats;
    if (Math.abs(next - at) > 1e-6)
      throw new Error(
        `reel "${reel.id}" has a ${next > at ? 'gap' : 'overlap'} at beat ${Math.min(at, next)}`,
      );
    at = next + (shots[i]?.len ?? 0);
  }
  return {
    ...reel,
    shots,
    beats,
    perBeat,
    seconds: beats * perBeat,
    frames: Math.round(beats * perBeat * FRAME.fps),
  };
}

function layerAt(reel, films, shot, index, { beat, filmBeat }, incoming, enter, enterBeat) {
  const local = beat - shot.at;
  const t = shot.start + travelled(shot.speed, Math.max(0, filmBeat - shot.at), reel.perBeat);
  const move = cameraTransform(cameraAt(shot.cam, local));
  const entry = enterStyle(enter, enterBeat, incoming);
  const kick = (shot.kick ?? 0) * Math.exp(-((beat % 1) * reel.perBeat) / 0.09);
  return {
    id: index,
    kind: shot.tiles ? 'wall' : shot.strips ? 'strips' : 'full',
    cols: shot.cols ?? 3,
    framed: move.zoom < 0.999,
    cells: shot.ids.map((id, n) => ({
      scene: id,
      frame: frameAt(films[id], shot.scene ? t : t + (shot.stagger ?? 0) * n),
      crop: shot.crops?.[n],
      focus: shot.focus?.[n] ?? 0.5,
      show: shot.reveal ? snappy((local + (shot.lead ?? 0) - n * shot.reveal) / 0.5) : 1,
    })),
    grade: shot.grade ?? 1,
    x: move.x,
    y: move.y,
    zoom: move.zoom,
    tilt: move.tilt,
    shiftX: entry.shiftX ?? 0,
    shiftY: entry.shiftY ?? 0,
    scale: (entry.scale ?? 1) * (1 + kick),
    clip: entry.clip ?? 'none',
    dim:
      typeof shot.dim === 'object'
        ? lerp(shot.dim.from, shot.dim.to, ease('inOut', local / shot.len))
        : (shot.dim ?? 0),
  };
}

/** Beats a scrim has to itself, so words never land on a page still showing through. */
const GROUND_LEAD = 0.3;

function textAt(item, i, beat) {
  const local = beat - item.at;
  if (local < 0 || local >= item.len) return null;
  const out = clamp((item.len - local) / (item.fade ?? 0.2), 0, 1);
  const words = item.lines.join('\n').split(/\s+/).length;
  const spoken = local - (item.scrim && !item.hard ? GROUND_LEAD : 0);
  return {
    id: i,
    opacity: item.hard ? 1 : out,
    scrim: item.hard ? 1 : clamp(local / GROUND_LEAD, 0, 1),
    parts: Array.from({ length: words }, (_, n) =>
      item.hard ? 1 : snappy((spoken - n * (item.step ?? 0)) / 0.45),
    ),
    drift: 1 + 0.02 * local,
  };
}

/**
 * Everything on screen at `seconds`: layers bottom to top, words, colour flash, butterflies. `filmSeconds` holds
 * the films still while the camera moves inside one shutter: two frames of scrolling text averaged is a ghost, not a blur.
 */
export function stateAt(reel, films, seconds, filmSeconds = seconds) {
  const beat = seconds / reel.perBeat;
  const when = { beat, filmBeat: filmSeconds / reel.perBeat };
  let i = reel.shots.findIndex((s) => beat < s.at + s.len);
  if (i < 0) i = reel.shots.length - 1;
  const shot = reel.shots[i];
  const layers = [];
  const since = beat - shot.at;
  const moving =
    shot.enter && !['cut', 'flash'].includes(shot.enter.type) && since < (shot.enter.len ?? 0.5);
  if (moving && i > 0)
    layers.push(layerAt(reel, films, reel.shots[i - 1], i - 1, when, false, shot.enter, since));
  layers.push(layerAt(reel, films, shot, i, when, true, shot.enter, since));
  const flash = shot.enter?.flash ?? (shot.enter?.type === 'flash' ? 0.85 : 0);
  return {
    layers,
    texts: (reel.text ?? []).map((item, n) => textAt(item, n, beat)).filter(Boolean),
    flash: {
      color: shot.enter?.color ?? '#fff',
      opacity: flash * Math.exp(-(since * reel.perBeat) / 0.07),
    },
    swarm: reel.butterflies ? Math.max(0, (beat - reel.butterflies.at) * reel.perBeat) : 0,
  };
}

/** Most pixels any edge of the picture moves between two states: how much motion blur a frame needs. */
export function movement(a, b) {
  let most = 0;
  for (const layer of b.layers) {
    const old = a.layers.find((l) => l.id === layer.id);
    if (!old) continue;
    for (const [w, h] of [
      [0, 0],
      [1, 1],
    ]) {
      const at = (l) => [
        l.x + l.shiftX + w * FRAME.width * l.zoom * l.scale - (FRAME.width / 2) * (l.scale - 1),
        l.y + l.shiftY + h * FRAME.height * l.zoom * l.scale - (FRAME.height / 2) * (l.scale - 1),
      ];
      const [p, q] = [at(old), at(layer)];
      most = Math.max(most, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    if (layer.kind === 'strips')
      most = Math.max(
        most,
        ...layer.cells.map((cell, n) => Math.abs(cell.show - old.cells[n].show) * FRAME.height),
      );
  }
  return most;
}

/** What each film contributes: `{ scene: [[fromSecond, toSecond], ...] }`, for the content audit. */
export function usedFilm(reel, films) {
  const used = {};
  for (const shot of reel.shots) {
    for (const [n, id] of shot.ids.entries()) {
      const lag = shot.scene ? 0 : (shot.stagger ?? 0) * n;
      const spill = travelled(shot.speed, shot.len + 0.6, reel.perBeat);
      (used[id] ??= []).push([
        shot.start + lag,
        Math.min(shot.start + lag + spill, films[id].frames / films[id].fps),
      ]);
    }
  }
  return used;
}
