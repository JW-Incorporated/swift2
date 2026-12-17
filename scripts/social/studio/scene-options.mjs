// What each scene of the scene book may be asked for. The scene book trusts
// these limits: ids go into selectors and addresses, names into role lookups.
import { ITEM_ID_RE } from '../lib/video-render.mjs';
import { either, flag, list, number, object, oneOf, text } from './shape.mjs';
import { ERAS, LENSES, sitePathFindings } from './vocabulary.mjs';

const era = oneOf(ERAS);
const lens = oneOf(LENSES);
const id = text(ITEM_ID_RE, 'an id of a-z, 0-9 and "-"');
const label = text(
  /^[\p{L}\p{N}][\p{L}\p{N} .,:'’“”&()!-]{0,59}$/u,
  'a name as the site prints it',
);
const reason = text(/^[^<>{}\\]{20,240}$/, 'a reason in 20 to 240 characters');
const seconds = number(0.1, 12);
const distance = number(0, 20_000);
const scale = number(1, 6);
const ease = oneOf(['linear', 'in', 'out', 'inOut', 'sine']);
const part = number(0, 1);
const px = number(-2000, 20_000);

/** Required and optional fields of each scene. The planner adds its drawn pictures here (planner/scenes.mjs). */
export const OPTIONS = {
  'era-hero': [{ era }, { seconds, drift: px, scale }],
  'era-ride': [{ era }, { start: px, distance, seconds, ease }],
  'era-switch': [{ from: era, to: era }, { seconds }],
  'era-wall': [{}, { era, seconds }],
  'era-tile': [{ era }, { scale, label: flag }],
  'story-card': [
    { era, item: id },
    { crossEra: reason, drift: px, seconds, scale, alone: flag, middle: flag, picture: id, whole: flag, sharp: number(1, 3) },
  ],
  'story-open': [
    { era, item: id },
    { crossEra: reason, seconds, read: distance, pause: seconds },
  ],
  'story-page': [
    { era, item: id },
    { crossEra: reason, start: distance, distance, seconds, ease, scale },
  ],
  constellation: [
    {},
    { trail: label, taps: list(label, 0, 6), gap: seconds, seconds, scale, finger: part },
  ],
  trail: [{ trail: label }, { distance, seconds, scale }],
  'trail-pick': [
    { trail: label },
    { seconds, distance, roll: seconds, tap: flag, lead: px, scale },
  ],
  decode: [
    { era, clue: id },
    { crossEra: reason, seconds, scale, top: px },
  ],
  chapter: [
    { chapter: id, song: text(/^[\w'’(), ]{2,60}$/, 'a song title') },
    {
      first: id,
      pause: seconds,
      seconds,
      wait: seconds,
      scale,
      top: px,
      rest: px,
      zoom: number(1, 2.5),
    },
  ],
  'chapter-rows': [{ from: id }, { seconds, scale, top: px, zoom: number(0.5, 2) }],
  search: [
    { query: text(/^[A-Za-z0-9 '-]{2,30}$/, 'a short search') },
    { era, seconds, perKey: number(0.02, 0.5) },
  ],
  glide: [
    { path: sitePathFindings },
    { tab: label, button: label, start: px, distance, seconds, ease },
  ],
};

const railDrag = (value) =>
  object(
    { scene: oneOf(['rail-drag']), ...(value?.lens === undefined ? { era } : { lens }) },
    {
      from: part,
      to: part,
      seconds,
      ease,
    },
  );

export const SCENE_NAMES = Object.freeze([...Object.keys(OPTIONS), 'rail-drag']);

/** Findings for one entry of a timeline's `scenes`. */
export const sceneOptions = either((value) => {
  if (value?.scene === 'rail-drag') return railDrag(value);
  if (!Object.hasOwn(OPTIONS, value?.scene ?? ''))
    return (v, where) => [
      `${where} names an unknown scene ${JSON.stringify(v?.scene)}; there are ${SCENE_NAMES.join(', ')}`,
    ];
  const [required, optional] = OPTIONS[value.scene];
  return object({ scene: oneOf([value.scene]), ...required }, optional);
});
