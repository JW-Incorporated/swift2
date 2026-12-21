// The one film of the "Blank Spaces" series: from the data of a chapter (lib/blank-spaces-series.mjs) to a
// timeline. It places the words and adds none: by-hand.mjs holds every one of them to that file.
import { SERIES, SERIES_FOOT } from '../../lib/blank-spaces-series.mjs';
import { addBankTrack, inBank } from '../music/bank.mjs';
import { TRACKS, beatSeconds } from '../music/tracks.mjs';

/** The beats it cuts on, by the length of the track: the second thought, the bar, the tap, the turn, the crumb. */
const CUTS = {
  20: { second: 2, bar: 4, tap: 6, turn: 11, crumb: 15 },
  24: { second: 3, bar: 5, tap: 8, turn: 13, crumb: 18 },
  28: { second: 3, bar: 6, tap: 9, turn: 15, crumb: 21 },
  32: { second: 4, bar: 8, tap: 12, turn: 20, crumb: 26 },
};
/** The same for a piece of any other length. */
export const cutsFor = (beats) =>
  CUTS[beats] ??
  Object.fromEntries(
    Object.entries(CUTS[32]).map(([name, at]) => [name, Math.round((at / 32) * beats)]),
  );
/** How large the bar is shown before the tap, page and camera together: the same in every film, so that the stretches compare. */
const BAR = 5.2;
/** Seconds of the scene before the tap is marked: the finger on its way, and the press. */
const REACH = 1.13;
/** How much a hook photo may be enlarged before it looks soft on a phone. */
const MOST_ENLARGED = 1.4;
/** Where the open card may begin, in page px: under one line of words, or under two. */
const REST = { 1: 170, 2: 222 };

/** A picture of her that fills the frame and drifts a little. */
const picture = ({ era, item, crossEra, picture: other, whole }, seconds) => ({
  scene: 'story-card',
  era,
  item,
  crossEra,
  picture: other,
  whole,
  drift: 6,
  seconds,
  scale: 6,
  alone: true,
  middle: true,
});
const drift = ({ x, y, zoom = 1 }, len, [from, to]) =>
  [from, to].map((by, n) => ({
    b: n * len,
    spot: 'photo',
    fill: 'under',
    x,
    y,
    zoom: zoom * by,
    ...(n && { ease: 'linear' }),
  }));

/** The timeline of a series reel. Throws for one that is planned and not written yet. */
export function seriesReel(id) {
  if (!Object.hasOwn(SERIES, id)) throw new Error(`there is no reel "${id}" in the series yet`);
  const reel = SERIES[id];
  const { photos, accent, ink } = reel;
  const track = inBank(reel.track) ? addBankTrack(reel.track) : TRACKS[reel.track];
  const beat = beatSeconds(track);
  const cut = { ...cutsFor(track.beats), end: track.beats };
  const slices = [photos.turn].flat();
  const last = photos.crumb ?? photos.hook;

  const line = ({ lines, size = 112, claims }, at, end, more = {}) => ({
    at,
    len: end - at,
    lines,
    size,
    y: 250,
    scrim: 'up',
    ink,
    hard: true,
    still: true,
    accent,
    ...(claims && { claims }),
    ...more,
  });
  const foot = (words, y) =>
    line({ lines: [words], size: 66 }, cut.crumb, cut.end, {
      y,
      face: 'plain',
      color: '#e4e4ea',
      scrim: undefined,
      ink: undefined,
    });
  const hooks = reel.hook.length === 2 ? [0, cut.second, cut.bar] : [0, cut.bar];
  const long = (from, to) => (to - from) * beat + 0.4;

  const timeline = {
    id,
    title: reel.title,
    track: reel.track,
    seed: reel.seed,
    backdrop: '#000000',
    scenes: {
      hook: {
        ...picture(photos.hook, Math.max(long(0, cut.bar), long(cut.crumb, cut.end))),
        sharp: MOST_ENLARGED,
      },
      chapter: {
        scene: 'chapter',
        chapter: reel.chapter,
        song: reel.song,
        wait: (cut.tap - cut.bar) * beat - REACH + 0.1,
        seconds: (cut.turn - cut.tap) * beat - 0.9,
        scale: 6,
        zoom: reel.zoom,
        rest: REST[reel.card.lines.length],
      },
      ...Object.fromEntries(
        slices.map((photo, n) => [`turn${n}`, picture(photo, long(cut.turn, cut.crumb))]),
      ),
      ...(photos.crumb && { last: picture(photos.crumb, long(cut.crumb, cut.end)) }),
    },
    shots: [
      {
        scene: 'hook',
        at: 0,
        len: cut.second,
        in: 0,
        cam: drift(photos.hook, cut.second, [1, 1.05]),
      },
      {
        scene: 'hook',
        at: cut.second,
        len: cut.bar - cut.second,
        in: 0,
        cam: drift(photos.hook, cut.bar - cut.second, [1.25, 1.31]),
        enter: { type: 'punch', len: 0.5, amount: 0.2 },
      },
      {
        scene: 'chapter',
        at: cut.bar,
        len: cut.turn - cut.bar,
        sync: { mark: 'tap', beat: cut.tap },
        cam: [
          { b: 0, spot: 'tile', fill: 'none', zoom: 1.02 },
          { b: (cut.tap - cut.bar) * 0.6, spot: 'block', fill: 'none', zoom: BAR / reel.zoom },
          {
            b: cut.tap - cut.bar + 0.3,
            spot: 'block',
            fill: 'none',
            zoom: BAR / reel.zoom,
            ease: 'linear',
          },
          { b: cut.tap - cut.bar + 0.3 + 0.7 / beat, zoom: 1 },
        ],
        grade: reel.grade ?? 1.5,
      },
      // Several pictures go by one a beat, and the last one stays.
      ...slices.map((photo, n) => {
        const at = cut.turn + n;
        const len = n < slices.length - 1 ? 1 : cut.crumb - at;
        return { scene: `turn${n}`, at, len, in: 0, cam: drift(photo, len, [1, 1 + len * 0.015]) };
      }),
      {
        scene: photos.crumb ? 'last' : 'hook',
        at: cut.crumb,
        len: cut.end - cut.crumb,
        in: 0,
        cam: drift(last, cut.end - cut.crumb, [1.1, 1.02]),
      },
    ],
    text: [
      ...reel.hook.map((words, n) => line(words, hooks[n], hooks[n + 1])),
      line(reel.bar, cut.bar, cut.tap + 1),
      line(reel.card, cut.tap + 1, cut.turn),
      line(reel.turn, cut.turn, cut.crumb),
      line(reel.crumb, cut.crumb, cut.end),
      foot(SERIES_FOOT[0], 506),
      foot(SERIES_FOOT[1], 578),
    ],
    poster: { beat: 1, top: 100 },
  };
  return JSON.parse(JSON.stringify(timeline));
}
