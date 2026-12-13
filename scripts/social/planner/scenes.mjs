/* global document, window */
// Adds the planner's own pictures to the studio's scene book, as one scene called `drawn`.
// They are filmed on the site's own address, so photos load the way they do on the site.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { SCENES } from '../studio/scenes.mjs';
import { installDrawn } from './drawn.mjs';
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

SCENES.drawn = ({ seconds = 2, marks = {}, scale, ...options }) => ({
  path: '/robots.txt',
  scale,
  css: FONTS,
  prepare: async (page) => {
    await page.evaluate(installDrawn);
    await page.evaluate(installProps);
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
