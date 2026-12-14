// The frame a reel fills and the camera that moves over a film: keys in, a
// transform out.
import { EASE } from './film.mjs';

export const FRAME = Object.freeze({ width: 1080, height: 1920, fps: 30 });
/** Where text survives every app's own buttons and captions: px on a 1080x1920 frame. */
export const SAFE = Object.freeze({ left: 70, right: 950, top: 250, bottom: 1470 });

export const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
export const ease = (name, u) => (EASE[name] ?? EASE.out)(clamp(u, 0, 1));
export const lerp = (a, b, u) => a + (b - a) * u;
export const snappy = (u) => (u >= 1 ? 1 : 1 - 2 ** (-10 * clamp(u, 0, 1)));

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

/** Where a picture begins under two lines of words on a scrim, and where the eye rests in it: parts of the frame. */
export const UNDER_WORDS = 0.28;
const EYE = 0.6;

function coverUnder({ x = 0.5, y = 0.4, ...key }, spot) {
  const zoom = Math.max(1 / spot.w, (1 - UNDER_WORDS) / spot.h) * (key.zoom ?? 1);
  const inside = (at, low, high) => clamp(at, low, Math.max(low, high));
  return {
    ...key,
    zoom,
    x: inside(spot.x + x * spot.w, spot.x + 0.5 / zoom, spot.x + spot.w - 0.5 / zoom),
    y: inside(
      spot.y + y * spot.h - (EYE - 0.5) / zoom,
      spot.y + (0.5 - UNDER_WORDS) / zoom,
      spot.y + spot.h - 0.5 / zoom,
    ),
  };
}

/**
 * A camera key that names a film's spot becomes plain numbers. `fill: "cover"` fills the frame with it,
 * keeping its bottom left corner, where titles sit; `"middle"` fills it too and keeps
 * its middle; `"width"` fits it across. `zoom` then multiplies.
 * `"none"` only centres it, and `zoom` is the camera's own. `"under"` covers the frame under two lines of words
 * with it: `x`, `y` are the place in the picture to look at, 0 to 1, and as much of it as fits stays in view.
 */
export function aimCamera(cam, film) {
  return (cam ?? []).map((key) => {
    if (!key.spot) return key;
    const spot = film?.spots?.[key.spot];
    if (!spot)
      throw new Error(
        `no spot "${key.spot}" in this film; it has ${Object.keys(film?.spots ?? {}).join(', ') || 'none'}`,
      );
    if (key.fill === 'none')
      return { ...key, zoom: key.zoom ?? 1, x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 };
    if (key.fill === 'under') return coverUnder(key, spot);
    const zoom =
      (key.fill === 'width' ? 1 / spot.w : Math.max(1 / spot.w, 1 / spot.h)) * (key.zoom ?? 1);
    const seen = 1 / zoom;
    if (key.fill === 'middle')
      return { ...key, zoom, x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 };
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
