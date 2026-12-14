// What is seen while a line is said: the ways a piece can look at its story, its clue or an era. Each
// view is `(len, enter, options)` and puts one shot on the cutting bench (cut.mjs). A view moves from
// its first frame to its last, so nothing on screen stands still while words are read.
import { CROSS_ERA as CROSSING } from '../studio/stories.mjs';
import { HELD, RUN_UP } from './cut.mjs';
import { telling } from './headline.mjs';
import { labelOf } from './words-gate.mjs';
import { wrap } from './words.mjs';

const CROSS_ERA = 'The archive files this story under the era it happened in; the piece is about the album it belongs to.';
/** Under this width a photo is soft edge to edge, so it is shown as a print or barely enlarged. */
const SMALL = 600;
/** Seconds one look at a photo may last. */
const LONG = 2.2;
/** How much larger a photo of a calm piece gets in a second: felt more than seen. */
const DRIFT = 0.015;

/**
 * The views of one piece. `story` may be missing (a clue with no picture of its own), `clue` and
 * `thing` too (a story is no clue). `look` is the era the piece is told in.
 */
export function viewsFor(cut, { look, looksAt = {}, story = null, clue = null, thing = null }) {
  const room = { bg: look.bg, art: look.art, accent: look.accent };
  // An item of the feed has no id the studio knows.
  const shown = story?.id ? { item: story.id, era: story.eraId, ...(CROSSING[story.id] === story.eraId ? { crossEra: CROSS_ERA } : {}) } : {};
  const film = (options) => cut.scene(`view${Object.keys(cut.reel.scenes).length}`, options);
  const photoOf = (of = 0) => {
    const photo = story?.photos[of];
    if (!photo) throw new Error(`no photo ${of} to look at`);
    return { photo, seen: looksAt[photo.url] };
  };
  const drawn = (options) => film({ scene: 'drawn', ...room, ...options });
  /** The slow way in from `from`, in a piece that is calm. */
  const drifting = (from, len) => [from, Number((from * (1 + DRIFT * cut.seconds(len))).toFixed(3))];
  const standing = (len) => Number(cut.seconds(len).toFixed(2));

  const views = {
    /** A photo edge to edge, pulling out of a detail or closing in on it. */
    close(len, enter, { of = 0, at, from = 1.9, to = 1.2, burst = false } = {}) {
      const { photo, seen } = photoOf(of);
      const most = seen.width < SMALL ? 1.7 : 4;
      if (burst) cut.reel.butterflies = { at: cut.at, x: 0.5, y: 0.42, count: 44, seconds: Number(Math.min(4, cut.seconds(len) + 0.8).toFixed(1)) };
      const look1 = { kind: 'close', ...shown, photo: photo.url };
      const focus = at ?? seen.focus;
      if (cut.reel.calm) {
        const [near, nearer] = drifting(1.02, len);
        return void cut.shot(drawn({ ...look1, focus, from: near, to: nearer, calm: standing(len) }), len, { enter });
      }
      // A photo that stands for long is cut once: the second half comes in on her face, or lets go of it.
      const whole = cut.seconds(len) <= LONG;
      const first = whole ? len : Math.ceil(len / 2);
      cut.shot(drawn({ ...look1, focus, from: Math.min(from, most), to: Math.min(to, most) }), first, { enter, kick: 0.02 });
      if (whole) return;
      const back = to >= 1.5 ? 1.02 : Math.min(to + 0.55, most);
      cut.shot(drawn({ ...look1, focus: seen.focus, from: back, to: back + 0.14 }), len - first, { enter: { type: 'punch', len: 0.4, amount: 0.35, flash: 0.2 }, kick: 0.02 });
    },
    /** A photo as a print on the table, with its credit. */
    print(len, enter, { of = 0, at, tilt = -3 } = {}) {
      const { photo, seen } = photoOf(of);
      cut.shot(drawn({ kind: 'print', ...shown, photo: photo.url, credit: photo.credit, focus: at ?? seen.focus, ratio: seen.ratio, tilt, push: 0.12 }), len, { enter });
    },
    /** A story of the week in one look: its photo, who says so or its day, its whole headline with the telling words in colour. */
    card(len, enter, { of = 0 } = {}) {
      const { photo, seen } = photoOf(of);
      const [from, to] = drifting(photo.flat ? 1 : 1.02, len);
      cut.shot(drawn({ kind: 'card', ...shown, photo: photo.url, focus: seen.focus, from, to, ...wrap(story.title, { width: 346, height: 230, most: 42 }), label: labelOf(story), mark: telling(story.title), calm: standing(len) }), len, { enter });
    },
    /** The story's own page on the site: its picture, its date, its headline. */
    page(len, enter) {
      const cross = story.eraId === look.id ? {} : { crossEra: CROSS_ERA };
      cut.shot(film({ scene: 'story-page', era: look.id, item: story.id, ...cross, start: 0, distance: 90, seconds: cut.film(len), scale: 4 }), len, { in: 0.1, speed: 1, enter, cam: [{ b: 0, zoom: 1.12, x: 0.5, y: 0.1 }, { b: len, zoom: 1, x: 0.5, y: 0.14, ease: 'out' }] });
    },
    /** The art of an era, from near to whole. */
    tile(len, enter, { era = look.id, from = 1.9 } = {}) {
      if (cut.reel.calm) {
        const [near, nearer] = drifting(1.08, len);
        return void cut.shot(film({ scene: 'era-tile', era, label: false }), len, { speed: 0, grade: 1.5, enter, cam: [{ b: 0, spot: 'tile', fill: 'middle', zoom: near }, { b: len, spot: 'tile', fill: 'middle', zoom: nearer, ease: 'linear' }] });
      }
      cut.shot(film({ scene: 'era-tile', era, label: false }), len, { speed: 0, grade: 1.5, kick: 0.03, enter, cam: [{ b: 0, spot: 'tile', zoom: from }, { b: len, spot: 'tile', zoom: 1.1, ease: 'out' }] });
    },
    /** The clue itself, drawn: it makes its move. */
    thing(len, enter, { start = 0 } = {}) {
      cut.shot(drawn({ ...thing, seconds: Math.ceil((cut.seconds(len) + start + 0.5) * 10) / 10 }), len, { in: start, enter, kick: 0.03 });
    },
    /** The same thing a moment later, coming at you. */
    near(len, enter) {
      cut.shot(drawn({ ...thing, seconds: Math.ceil((cut.seconds(len) + 2) * 10) / 10 }), len, { in: 1.3, dim: { from: 0.1, to: 0.22 }, enter, cam: [{ b: 0, zoom: 1.25, x: 0.5, y: 0.34 }, { b: len, zoom: 1.9, x: 0.5, y: 0.34, ease: 'sine' }] });
    },
    /** The clue's card on the site, before its payoff is opened. */
    plant(len, enter) {
      cut.shot(film({ scene: 'decode', era: look.id, clue: clue.id, seconds: cut.film(len), scale: 4 }), len, { in: 0, speed: 0.5, enter, cam: [{ b: 0, zoom: 1.35, x: 0.4, y: 0.46 }, { b: len, zoom: 1.08, x: 0.5, y: 0.46, ease: 'out' }] });
    },
    /** The same card as the payoff is tapped open. */
    payoff(len, enter) {
      cut.shot(film({ scene: 'decode', era: look.id, clue: clue.id, seconds: cut.film(len), scale: 4 }), len, { sync: { mark: 'reveal', beat: cut.at + Math.min(len - 1, cut.after(RUN_UP.decode)) }, enter, cam: [{ b: 0, zoom: 1.04, y: 0.42 }, { b: len, zoom: 1.18, y: 0.46, ease: 'sine' }] });
    },
    /** The days from the clue to its payoff, counted. */
    gap(len, enter) {
      cut.shot(drawn({ kind: 'gap', start: clue.plant.dateLabel, end: clue.payoff.dateLabel, days: cut.days, count: Number(cut.seconds(len * 0.6).toFixed(2)) }), len, { enter });
    },
    /** The site held in the hand, for the last words. */
    held(len, enter) {
      const scene = story && !story.pageHold && !CROSSING[story.id] && story.eraId === look.id
        ? { scene: 'story-page', era: look.id, item: story.id, start: 0, distance: 240, seconds: cut.film(len), scale: 3 }
        : clue
          ? { scene: 'decode', era: look.id, clue: clue.id, seconds: cut.film(len), scale: 3 }
          : { scene: 'era-hero', era: look.id, seconds: cut.film(len), drift: 160 };
      cut.shot(film(scene), len, { in: 0, speed: 0.95, enter, cam: [{ b: 0, ...HELD }, { b: len, ...HELD, y: 1.62 }] });
    },
  };
  return (name, len, enter, options) => {
    if (!Object.hasOwn(views, name)) throw new Error(`no view "${name}"`);
    views[name](len, enter, options);
  };
}
