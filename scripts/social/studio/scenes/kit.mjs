/* global document, MutationObserver, scrollTo, scrollY */
// What the scenes share: addresses, what stays off camera, and getting a page
// ready before the film runs.
import { SHEET_CHROME_SELECTORS } from '../../lib/video-render.mjs';
import { ERAS, homeEra } from '../vocabulary.mjs';
import { settled } from '../loads.mjs';

/** The page a story's card is on: the era it is filed under, whatever era the reel tells it for. */
export const cardPath = (item, era) => eraPath(homeEra(item) ?? era);
export const eraPath = (era) => `/?era=${encodeURIComponent(era)}`;
export const itemPath = (item) => `/?item=${encodeURIComponent(item)}`;
export const lensPath = (lens) => `/?lens=${encodeURIComponent(lens)}`;
export const SHEET_BARE = `${SHEET_CHROME_SELECTORS.join(',')} { display: none !important }`;
export const BARE = 'body > * nav.fixed, nav.fixed { display: none !important }';

/** Walks the page once so lazy images are in, then returns to `top`. */
export async function warm(page, { distance = 3000, top = null } = {}) {
  const start = top ?? (await page.evaluate(() => scrollY));
  for (let y = start; y <= start + distance; y += 400) {
    await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), y);
    await page.waitForTimeout(140);
  }
  await settled(page);
  await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), start);
  await page.waitForTimeout(900);
}

/** Hides the lyric line of every era hero, now and when an era mounts later. */
export const hideLyrics = (page) =>
  page.evaluate(() => {
    const sweep = () => {
      for (const heading of document.querySelectorAll('[id^="ll-era-heading-"]'))
        heading.parentElement.querySelector('figure')?.setAttribute('data-studio-hide', '');
    };
    sweep();
    new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
  });

/** The era menu lists them newest first. */
export const eraTileIndex = (era) => ERAS.length - 1 - ERAS.indexOf(era);

export const slider = (page) => page.getByRole('slider').first();
export const centreOf = (locator) =>
  locator.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

/** A story's card on an era page. */
export const cardOf = (item) => `[data-ll-item="${item}"]`;

/** That card once it is on the page. The site shows only some of an era's stories as cards, so a missing one is named at once. */
export async function shownCard(page, item) {
  const card = page.locator(cardOf(item));
  await card.waitFor({ state: 'attached', timeout: 5000 }).catch((err) => {
    throw new Error(`${item} has no card on its era's page: show it with "story-page"`, {
      cause: err,
    });
  });
  return card;
}

/** A button whose name holds `words`, matched as plain text. */
export const buttonWith = (page, words) => page.getByRole('button', { name: words }).first();
