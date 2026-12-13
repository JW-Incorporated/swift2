/* global document, window */
// Adds the planner's own pictures to the studio's scene book, as one scene called `drawn`.
// They are filmed on the site's own address, so photos load the way they do on the site.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { OPTIONS } from '../studio/scene-options.mjs';
import { either, list, number, object, oneOf, text, tuple, whole } from '../studio/shape.mjs';
import { ERAS } from '../studio/vocabulary.mjs';
import { ITEM_ID_RE } from '../lib/video-render.mjs';
import { SCENES } from '../studio/scenes.mjs';
import { installDrawn } from './drawn.mjs';
import { EMBLEMS, installEmblems } from './emblems.mjs';
import { installProps } from './props.mjs';

const require = createRequire(import.meta.url);
const face = (family, weight, pkg, file) => {
  const dir = path.dirname(require.resolve(`${pkg}/package.json`));
  return `@font-face{font-family:'${family}';font-weight:${weight};src:url('data:font/woff2;base64,${readFileSync(path.join(dir, 'files', file)).toString('base64')}')}`;
};
const FONTS = [
  face('Display', 900, '@fontsource/playfair-display', 'playfair-display-latin-900-normal.woff2'),
  face('Plain', 800, '@fontsource/inter', 'inter-latin-800-normal.woff2'),
].join('');
/** A photo smaller than this is a stand-in some hosts send to strangers, or too coarse to show. */
export const MIN_PHOTO_WIDTH = 400;

// What a drawn picture may be asked for, on the same terms as the studio's own scenes: a field
// nobody named is refused.
const part = number(0, 1);
const hex = text(/^#[0-9a-fA-F]{6}$/, 'a colour');
const photo = text(/^https:\/\/[^\s<>"'\\]{8,600}$/, 'a photo address');
const words = text(/^[^<>{}\\]{1,64}$/u, 'up to 64 plain characters');
const day = whole(1, 31);
const weekday = oneOf(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']);
const spot = tuple(part, part);
const tilt = number(-12, 12);
const story = { era: oneOf(ERAS), item: text(ITEM_ID_RE, 'a story id') };
const KINDS = {
  years: [{ from: whole(2006, 2100), to: whole(1989, 2100), day: words, land: number(0.2, 4) }],
  print: [{ photo, focus: spot, ratio: number(0.2, 5) }, { credit: either((v) => (v === null ? () => [] : words)), label: words, tilt, push: part, ...story }],
  close: [{ photo, focus: spot, from: number(1, 4), to: number(1, 4) }, story],
  deal: [{ photos: list(photo, 2, 5), focus: list(spot, 2, 5), every: number(0.1, 1) }],
  leaf: [{ day, name: weekday }, { label: either((v) => (v === null ? () => [] : words)), tilt, ...story }],
  emblem: [{ name: oneOf(EMBLEMS) }, { label: words, ...story }],
  leaves: [{ days: list(object({ day, name: weekday }), 2, 5), every: number(0.2, 2) }],
  gap: [{ start: words, end: words, days: whole(1, 9999), count: number(0.3, 4) }],
  ...Object.fromEntries(['door', 'button', 'countdown', 'letters', 'neon', 'blackout', 'butterflies', 'palms', 'briefcase'].map((kind) => [kind, [{}, { label: text(/^[A-Z0-9a-z.:\n ]{1,24}$/, 'a short label'), count: whole(1, 13) }]])),
};
const ANY = { seconds: number(0.2, 12), marks: object({}, {}), scale: number(1, 4), bg: hex, art: photo, accent: hex, blur: number(0, 80), shade: part };
OPTIONS.drawn = [
  { kind: oneOf(Object.keys(KINDS)) },
  Object.fromEntries([...new Set([...Object.keys(ANY), ...Object.values(KINDS).flatMap((sets) => sets.flatMap(Object.keys))])].map((key) => [key, (value, where) => (ANY[key] ? ANY[key](value, where) : [])])),
];
/** Findings for one drawn picture: the studio checks that each field is known, this checks it belongs to its kind. */
export function drawnFindings(picture, where = picture.kind) {
  const { kind } = picture;
  const options = Object.fromEntries(Object.entries(picture).filter(([key]) => key !== 'scene' && key !== 'kind'));
  const [required, optional = {}] = KINDS[kind];
  return object(required, { ...optional, ...ANY })(options, where);
}

SCENES.drawn = ({ seconds = 2, marks = {}, scale, ...options }) => ({
  // The lightest page of the site that carries its name, which the stage asks of every page it films.
  path: '/terms',
  scale,
  // Light and shade lie over a picture without hiding it from the studio, which asks what is on top.
  css: `${FONTS} img{max-width:none!important} *{pointer-events:none!important} [data-ll-item],[data-ll-item] *{pointer-events:auto!important}`,
  prepare: async (page) => {
    await page.evaluate(installDrawn);
    await page.evaluate(installProps);
    await page.evaluate(installEmblems);
    await page.evaluate((o) => window.drawn.mount(o), options);
    await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())));
    await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 20_000 });
    const small = await page.evaluate((least) => [...document.images].find((img) => img.naturalWidth < least)?.src ?? null, MIN_PHOTO_WIDTH);
    if (small) throw new Error(`a photo did not load, or is under ${MIN_PHOTO_WIDTH}px wide: ${small}`);
  },
  play: async (d) => {
    const due = Object.entries(marks).sort((a, b) => a[1] - b[1]);
    await d.over(seconds, async (u) => {
      const t = u * seconds;
      while (due.length && due[0][1] <= t) d.mark(due.shift()[0]);
      await d.page.evaluate((at) => window.drawn.paint(at), t);
    });
  },
});
// A film is kept under its scene's own source (render-reel.mjs filmKey); for this one that is the drawing code.
const source = `${SCENES.drawn}${installDrawn}${installProps}${installEmblems}`;
SCENES.drawn.toString = () => source;
