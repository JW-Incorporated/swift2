/* global MutationObserver, document, NodeFilter, scrollBy */
// "Blank Spaces" by one of its chapters alone. Only a reel made by hand may ask for it (studio/by-hand.mjs).
import { SAFE } from '../camera.mjs';
import { settled } from '../loads.mjs';
import { STAGE } from '../stage.mjs';
import { BARE, lensPath } from './kit.mjs';

const BAND = 'section[aria-label="Timeline visualization"]';
/** Where the card's words may stand when the camera shows the whole page: the reel's safe area, in page px. */
const BOX = Object.fromEntries(Object.entries(SAFE).map(([side, px]) => [side, px / STAGE.scale]));

/** Room between the bar and the card, in page px, so the bar is out of the picture wherever the card rests. */
const GAP = 460;
/** The songs of a short chapter may be this much larger than its name, and no more. */
const MOST_SONGS = 1.9;

/** Runs in the page: leaves the bar and, once it is open, one chapter with its years and its songs, as large as `zoom` makes them. */
export function onlyChapter({ band, nth, zoom, box, gap }) {
  const hide = (el) => el?.setAttribute('data-studio-hide', '');
  const section = document.querySelector(band);
  const thread = section.parentElement;
  thread.style.zoom = zoom;
  hide(section.previousElementSibling);
  // Only the bar itself: the small lines over and under it would be cut by the camera, and one has names.
  const bar = section.querySelector('[role="slider"]').parentElement;
  for (const el of section.children) if (el !== bar) hide(el);
  for (let el = thread; el && el !== document.body; el = el.parentElement)
    for (const other of el.parentElement.children)
      if (other !== el && !other.matches('#studio-finger, [data-ll-topbar]'))
        if (!other.querySelector('[data-ll-topbar]')) other.style.visibility = 'hidden';
  const list = section.nextElementSibling;
  // The finger crosses the list on its way to the bar; the bar's caption should not name what it passes.
  list.style.pointerEvents = 'none';
  // The card's own padding of 16 px, its line at the left included, ends at the safe area on both sides.
  const { left, right } = list.getBoundingClientRect();
  const [pad, line] = [17 * zoom, 3 * zoom];
  list.style.marginTop = `${gap / zoom}px`;
  list.style.marginLeft = `${(box.left - pad - line + 1 - left) / zoom}px`;
  list.style.marginRight = `${(right - box.right - pad + 1) / zoom}px`;
  const sweep = () => {
    for (const [i, row] of [...list.children].entries()) if (i !== nth) hide(row);
    const row = list.children[nth];
    // The open chapter says its name and years again, so its row in the list can go.
    hide(row.querySelector('button[aria-expanded]'));
    // Its head is the site's own words, which no claim of ours stands behind: his name and picture, the
    // length and what it is called ("months solo"), a line of what came after. Only the songs are shown.
    for (const el of row.querySelectorAll('.era-card [aria-label="Close"]')) hide(el.parentElement);
    for (const part of row.querySelectorAll('.era-card section'))
      if (part.querySelector('h3')?.textContent.trim() !== 'The Songs') hide(part);
    // What follows the songs: the stories filed in those years, and the eras.
    for (const el of row.querySelector('.era-card section')?.parentElement.children ?? [])
      if (el.tagName !== 'SECTION') hide(el);
  };
  sweep();
  new MutationObserver(sweep).observe(list, { childList: true, subtree: true });
}

/** Why the words an open card shows are more than its songs, or null. `text` is what it shows, as the page renders it. */
export function cardFault(text, songs) {
  const flat = (words) => ` ${words.replace(/\s+/g, ' ').trim().toLowerCase()} `;
  let rest = flat(text);
  for (const words of ['The Songs', ...songs]) rest = rest.replace(flat(words), ' ');
  rest = rest.trim();
  return rest ? `the card shows "${rest}", which only its songs may: no claim stands behind the site's own words` : null;
}

/** Runs in the page: how far the words of `card` reach. With `fit` the songs first grow until they fill `fit.width` by `fit.height`. */
function reach(card, fit) {
  if (fit) {
    const songs = [...card.querySelectorAll('section')].find(
      (part) => part.querySelector('h3')?.textContent.trim() === 'The Songs',
    );
    const { left, top } = card.getBoundingClientRect();
    for (let size = fit.most; size >= 1; size -= 0.05) {
      songs.style.zoom = size;
      const at = reach(card);
      if (at.right - left <= fit.width && at.bottom - top <= fit.height) break;
    }
  }
  const range = document.createRange();
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  const boxes = [];
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    boxes.push(...[...range.getClientRects()].filter(({ width }) => width > 0));
  }
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    right: Math.max(...boxes.map((box) => box.right)),
    top: Math.min(...boxes.map((box) => box.top)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
}

/** Runs in the page: where the last word between two heights ends. */
function lineEnd(card, { top, bottom }) {
  const range = document.createRange();
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  let right = 0;
  while (walker.nextNode()) {
    range.selectNodeContents(walker.currentNode);
    for (const box of range.getClientRects())
      if (box.width > 0 && box.top < bottom && box.bottom > top) right = Math.max(right, box.right);
  }
  return right;
}

/** Runs in the page: leaves the site's own list of chapters, from row `nth` to the last. */
function onlyRows({ band, nth, zoom, left, right }) {
  const hide = (el) => el?.setAttribute('data-studio-hide', '');
  const section = document.querySelector(band);
  const list = section.nextElementSibling;
  const thread = section.parentElement;
  for (const el of thread.children) if (el !== list) hide(el);
  for (let el = thread; el && el !== document.body; el = el.parentElement)
    for (const other of el.parentElement.children)
      if (other !== el && !other.matches('#studio-finger, [data-ll-topbar]'))
        if (!other.querySelector('[data-ll-topbar]')) other.style.visibility = 'hidden';
  for (const [i, row] of [...list.children].entries()) if (i < nth) hide(row);
  list.style.zoom = zoom;
  const at = list.getBoundingClientRect();
  list.style.marginLeft = `${(left - at.left) / zoom}px`;
  list.style.marginRight = `${(at.right - right) / zoom}px`;
  return list.children.length - nth;
}

const mergedBar = async () => {
  const { RELATIONSHIPS, SINGLE_PERIODS } =
    await import('../../../../packages/experience/src/lenses.generated.ts');
  const { mergedTimeline } = await import('../../../../packages/experience/src/love-story.ts');
  return mergedTimeline(RELATIONSHIPS, SINGLE_PERIODS);
};

export const CHAPTER_SCENES = {
  /**
   * The bar of "Blank Spaces", a finger on one stretch of it, and that chapter opening with its songs, as large
   * as the safe area under `rest` allows, and rising to the middle of it. Nobody but the one it opens is named. The camera
   * has to be back at the whole page by then: the words of the card are measured against the safe area. With `first` the
   * finger rests under that stretch for `pause` seconds before it goes on. Spots: `tile` (the bar), `block` (the stretch), `first`.
   */
  chapter: ({
    chapter,
    song,
    first,
    pause = 1.2,
    seconds = 2.4,
    wait = 2,
    scale = 4,
    top = 240,
    rest = 190,
    zoom = 1.6,
  }) => {
    let place;
    return {
      path: lensPath('love-story'),
      scale,
      css: `${BARE} body { padding-bottom: 900px !important } #studio-finger { width: 34px; height: 34px; margin: -17px 0 0 -17px; background: rgba(20,20,32,.5) }`,
      prepare: async (page) => {
        const timeline = await mergedBar();
        const nth = timeline.findIndex(({ id }) => id === chapter);
        const { name = 'Solo', start, end } = timeline[nth];
        const years = [start, end].map((day) => day?.slice(0, 4) ?? 'present').join(' – ');
        place = { nth, name, years, first: timeline.findIndex(({ id }) => id === first) };
        await page.evaluate(onlyChapter, { band: BAND, nth, zoom, box: BOX, gap: GAP });
        const slider = page.locator(BAND).getByRole('slider');
        await slider.evaluate(
          (el, y) => scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }),
          top,
        );
        await page.waitForTimeout(700);
        await settled(page);
      },
      play: async (d) => {
        const slider = d.page.locator(BAND).getByRole('slider');
        const block = slider.locator('xpath=..').locator('> div').nth(place.nth);
        await d.spot('tile', slider);
        await d.spot('block', block);
        await d.hold(wait);
        if (first) {
          const stop = slider.locator('xpath=..').locator('> div').nth(place.first);
          await d.spot('first', stop);
          // Just under it: a short stretch is thinner than the finger.
          const { x, y, width, height } = await stop.boundingBox();
          await d.moveTo([x + width / 2, y + height + 20], 0.5);
          await d.hold(pause);
        }
        // It lands on the stretch, rests there long enough to be seen, and presses.
        await d.moveTo(block, 0.5);
        await d.hold(0.45);
        await d.tap(block, 'tap', 0.05);
        await d.lift(0.15);
        const open = d.page.locator('button[aria-expanded="true"]');
        const heading = (await open.textContent()).replace(/\s+/g, ' ').trim();
        if (!heading.startsWith(place.name) || !heading.includes(place.years))
          throw new Error(`the bar opened "${heading}", wanted ${place.name} ${place.years}`);
        const card = d.page.locator('.era-card').filter({ hasText: 'The Songs' }).last();
        const opened = await card.boundingBox();
        // A fifth of a line is left under the last song.
        const fit = {
          most: MOST_SONGS,
          width: BOX.right - opened.x,
          height: BOX.bottom - rest - 4,
        };
        const full = await card.evaluate(reach, fit);
        const spare = BOX.bottom - rest - (full.bottom - opened.y);
        await d.scroll(opened.y - rest - Math.max(0, spare / 2), 0.6);
        await d.spot('card', card);
        const shows = cardFault(await card.evaluate((el) => el.innerText), await card.locator('.era-chip').allInnerTexts());
        if (shows) throw new Error(shows);
        const at = await card.evaluate(reach);
        const out = ['left', 'top'].filter((side) => at[side] < BOX[side] - 1);
        out.push(...['right', 'bottom'].filter((side) => at[side] > BOX[side] + 1));
        if (out.length)
          throw new Error(
            `the card's words leave the safe area at the ${out.map((side) => `${side} (${Math.round(at[side])}, not ${BOX[side]})`).join(' and ')}: change "zoom" or "rest"`,
          );
        // The words stand still while they are read; only the finger moves, beside them, and it never presses.
        const beside = async (words) => {
          const { x, y, width, height } = await words.boundingBox();
          const right = await card.evaluate(lineEnd, { top: y, bottom: y + height });
          // Never on the song next to it.
          return [Math.min(STAGE.width - 24, Math.max(x + width, right) + 26), y + height / 2];
        };
        await d.moveTo([STAGE.width - 24, BOX.bottom + 60], 0.1);
        // First past the name and the dates, then down to the song.
        await d.moveTo(
          [STAGE.width - 40, (await card.boundingBox()).y + 50],
          seconds * 0.45,
          'sine',
        );
        await d.moveTo(await beside(card.getByText(song, { exact: true })), seconds * 0.55, 'sine');
        await d.hold(0.6);
      },
    };
  },

  /** The site's own list of chapters, from `from` to the last: who, when and how long, with a finger going down it. Spot: `card` (the list). */
  'chapter-rows': ({ from, seconds = 2.4, scale = 4, top = 245, zoom = 1 }) => ({
    path: lensPath('love-story'),
    scale,
    css: `${BARE} body { padding-bottom: 900px !important } #studio-finger { width: 34px; height: 34px; margin: -17px 0 0 -17px; background: rgba(20,20,32,.5) }`,
    prepare: async (page) => {
      const nth = (await mergedBar()).findIndex(({ id }) => id === from);
      await page.evaluate(onlyRows, {
        band: BAND,
        nth,
        zoom,
        left: BOX.left - 12,
        right: BOX.right,
      });
      const list = page.locator(`${BAND} + div`);
      await list.evaluate(
        (el, y) => scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }),
        top,
      );
      await page.waitForTimeout(500);
      await settled(page);
      const { y, height } = await list.boundingBox();
      if (Math.abs(y - top) > 2 || y + height > BOX.bottom + 1)
        throw new Error(
          `the rows reach from ${Math.round(y)} to ${Math.round(y + height)}, not ${top} to ${BOX.bottom}`,
        );
    },
    play: async (d) => {
      const list = d.page.locator(`${BAND} + div`);
      await d.spot('card', list);
      const { y, height } = await list.boundingBox();
      const x = BOX.right - 60;
      await d.moveTo([x, y + 24], 0.2);
      await d.moveTo([x, y + height - 24], seconds, 'sine');
      await d.hold(1);
    },
  }),
};
