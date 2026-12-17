/* global scrollBy, Image */
// One story: its card, the card opening, its own page.
import {
  itemPath,
  cardPath,
  SHEET_BARE,
  BARE,
  warm,
  hideLyrics,
  centreOf,
  cardOf,
  shownCard,
} from './kit.mjs';
import { FRAME, UNDER_WORDS } from '../camera.mjs';
import { readFileSync } from 'node:fs';
import { originalImageUrl } from '../page-check.mjs';

/** Where the site serves a photo of our own library, by its id; it throws for one the library does not hold. */
export function libraryPhoto(id, library = JSON.parse(readFileSync(new URL('../../../../social/photo-library.json', import.meta.url), 'utf8'))) {
  const entry = library.photos.find((photo) => photo.id === id);
  if (!entry) throw new Error(`the photo library holds no photo "${id}"`);
  return entry;
}

/** How much a photo of this size is enlarged to fill the frame under two lines of words. */
export const enlarged = (width, height) =>
  Math.max(FRAME.width / width, (FRAME.height * (1 - UNDER_WORDS)) / height);

/** Black behind the photo, and nothing of the card over or under it. */
const photoAlone = (item) =>
  ` html, body, body *:not(img) { background: #000 !important; border-color: transparent !important; box-shadow: none !important } ${cardOf(item)} *:not(img):not(:has(img)) { visibility: hidden !important }`;

/** The addresses of one photo, largest first. The site often links a small copy of a Wikimedia file that is large itself; no larger copy is made than the file, so each is only tried. */
export function photoSizes(url) {
  const small = /^(https:\/\/upload\.wikimedia\.org\/.+\/thumb\/.+\/)(\d+)(px-[^/]+)$/.exec(url);
  if (!small) return [url];
  const [, start, width, end] = small;
  const larger = [1920, 1280].filter((size) => size > Number(width));
  return [...larger.map((size) => `${start}${size}${end}`), url];
}

/** The card carries a small copy of its photo; a photo that fills the frame is shown at its own size. Runs in the page. */
async function ownSize(img, sizes) {
  const whole = new Image();
  whole.referrerPolicy = 'no-referrer';
  const tries = [...sizes];
  // A photo of another site sometimes fails to load once.
  for (let left = 2; ; ) {
    whole.src = tries[0];
    try {
      await whole.decode();
      break;
    } catch (error) {
      if (tries.length > 1) tries.shift();
      else if (!left--) throw error;
      else await new Promise((done) => setTimeout(done, 1500));
      whole.removeAttribute('src');
    }
  }
  const src = tries[0];
  if (whole.naturalWidth <= img.naturalWidth) return;
  img.referrerPolicy = 'no-referrer';
  img.removeAttribute('srcset');
  img.src = src;
  await img.decode();
}

/** The card shows another of the story's photos, whatever its size. Runs in the page. */
async function shownAs(img, [src]) {
  img.removeAttribute('srcset');
  img.src = src;
  await img.decode();
}

/** The photo and every box around it take its own shape, so nothing of it is cut away. Runs in the page. */
function uncut(img) {
  for (let el = img; el && !el.matches('[data-ll-item]'); el = el.parentElement)
    Object.assign(el.style, { height: 'auto', maxHeight: 'none', aspectRatio: 'auto', overflow: 'visible' });
  Object.assign(img.style, { objectFit: 'fill', width: '100%' });
}

export const STORY_SCENES = {
  /** One story card alone in its era's colours, drifting up; with `alone` only its photo, on black, and with `middle` that photo in the middle of the page, however long its card is. `picture`: in place of the card's own photo, another photo of the same story, by its id in our photo library. `whole`: the photo is shown uncut, where the card crops it to its own shape. `sharp` is the most a photo under two lines of words may be enlarged. Spots: `card`, `photo`. */
  'story-card': ({ era, item, crossEra, drift = 46, seconds = 1.8, scale = 3, alone = false, middle = false, picture, whole = false, sharp }) => ({
    path: cardPath(item, era),
    dateOnly: Boolean(crossEra),
    scale,
    photo: `${cardOf(item)} img`,
    css: `${BARE} [data-ll-topbar], .sticky { visibility: hidden !important } [data-ll-item]:not([data-ll-item="${item}"]) { visibility: hidden !important }${alone ? photoAlone(item) : ''}`,
    prepare: async (page) => {
      await hideLyrics(page);
      const card = await shownCard(page, item);
      for (let pass = 0; pass < 3; pass++) {
        await centreOf(middle ? card.locator('img').first() : card);
        await page.waitForTimeout(600);
      }
      if (alone) {
        const img = card.locator('img').first();
        const sizes = picture
          ? [libraryPhoto(picture).mediaPath]
          : photoSizes(originalImageUrl(await img.evaluate((el) => el.currentSrc)));
        await img.evaluate(picture ? shownAs : ownSize, sizes);
        if (whole) await img.evaluate(uncut);
        const size = await img.evaluate((el) => [el.naturalWidth, el.naturalHeight]);
        if (sharp && enlarged(...size) > sharp)
          throw new Error(
            `the photo of ${item} is ${size.join('x')}: at full screen it is enlarged ${enlarged(...size).toFixed(2)} times, ${sharp} at most`,
          );
      }
      await page.evaluate((y) => scrollBy({ top: -y / 2, behavior: 'instant' }), drift);
      await page.waitForTimeout(300);
    },
    play: async (d) => {
      await d.scroll(drift / 2, seconds / 2, 'linear');
      const card = d.page.locator(cardOf(item));
      await d.spot('card', card);
      await d.spot('photo', card.locator('img').first());
      await d.scroll(drift / 2, seconds / 2, 'linear');
    },
  }),

  /** A story card is tapped and opens into its own page. */
  'story-open': ({ era, item, crossEra, seconds = 1.2, read = 110, pause = 0.25 }) => ({
    path: cardPath(item, era),
    ends: { item },
    dateOnly: Boolean(crossEra),
    photo: `${cardOf(item)} img`,
    css: `${BARE} ${SHEET_BARE} ${crossEra ? '[data-ll-topbar] { visibility: hidden !important }' : ''}`,
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 4500, top: 0 });
      await centreOf(await shownCard(page, item));
      await page.waitForTimeout(700);
    },
    play: async (d) => {
      await d.hold(0.25);
      await d.tap(d.page.locator(cardOf(item)), 'open', 0.3);
      await d.lift(0.12);
      await d.hold(pause);
      const sheet = d.page.getByRole('dialog').first();
      await d.scroll(read, seconds, 'out', sheet);
    },
  }),

  /** One story's own page, sliding from `start`. Its round buttons stay off camera. */
  'story-page': ({
    item,
    crossEra,
    start = 0,
    distance = 120,
    seconds = 2.4,
    ease = 'sine',
    scale,
  }) => ({
    path: itemPath(item),
    dateOnly: Boolean(crossEra),
    ends: { item },
    scale,
    photo: '[role="dialog"] img',
    css: SHEET_BARE,
    prepare: async (page) => {
      const sheet = page.getByRole('dialog').first();
      for (const top of [start / 2, start + distance, start]) {
        await sheet.evaluate((el, y) => el.scrollTo({ top: y, behavior: 'instant' }), top);
        await page.waitForTimeout(500);
      }
    },
    play: (d) => d.scroll(distance, seconds, ease, d.page.getByRole('dialog').first()),
  }),
};
