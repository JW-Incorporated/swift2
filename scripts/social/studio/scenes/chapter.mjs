/* global MutationObserver, document, NodeFilter, scrollBy */
// "Blank Spaces" by one of its chapters alone. Only a reel made by hand may ask for it (studio/by-hand.mjs).
import { SAFE } from '../camera.mjs';
import { settled } from '../loads.mjs';
import { STAGE } from '../stage.mjs';
import { BARE, lensPath } from './kit.mjs';

const BAND = 'section[aria-label="Timeline visualization"]';
/** Where the card's words may stand when the camera shows the whole page: the reel's safe area, in page px. */
const BOX = Object.fromEntries(Object.entries(SAFE).map(([side, px]) => [side, px / STAGE.scale]));

/** Runs in the page: leaves the bar and, once it is open, one chapter with its years and its songs, as large as `zoom` makes them. */
function onlyChapter({ band, nth, zoom, box }) {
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
  list.style.marginLeft = `${(box.left - pad - line + 1 - left) / zoom}px`;
  list.style.marginRight = `${(right - box.right - pad + 1) / zoom}px`;
  const sweep = () => {
    for (const [i, row] of [...list.children].entries()) if (i !== nth) hide(row);
    const row = list.children[nth];
    // The open chapter says its name and years again, so its row in the list can go.
    hide(row.querySelector('button[aria-expanded]'));
    for (const el of row.querySelectorAll('.era-card [aria-label="Close"]')) {
      hide(el);
      hide(el.parentElement.querySelector('.lucide-star')?.parentElement);
      // The room the button needed.
      el.nextElementSibling.style.paddingRight = 0;
    }
    for (const part of row.querySelectorAll('.era-card section'))
      if (part.querySelector('h3')?.textContent.trim() !== 'The Songs') hide(part);
    // What follows the songs: the stories filed in those years, and the eras.
    for (const el of row.querySelector('.era-card section')?.parentElement.children ?? [])
      if (el.tagName !== 'SECTION') hide(el);
  };
  sweep();
  new MutationObserver(sweep).observe(list, { childList: true, subtree: true });
}

/** Runs in the page: how far the words of `card` reach. */
function reach(card) {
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

export const CHAPTER_SCENES = {
  /**
   * The bar of "Blank Spaces", a finger on one stretch of it, and that chapter opening with its songs and rising
   * to `rest`, high enough to take the bar out of the picture. Nobody but the one it opens is named. The camera
   * has to be back at the whole page by then: the words of the card are measured against the safe area. Spots: `tile` (the bar), `block` (the stretch).
   */
  chapter: ({
    chapter,
    song,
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
      css: `${BARE} body { padding-bottom: 900px !important } #studio-finger { width: 34px; height: 34px; margin: -17px 0 0 -17px }`,
      prepare: async (page) => {
        const { RELATIONSHIPS, SINGLE_PERIODS } =
          await import('../../../../packages/experience/src/lenses.generated.ts');
        const { mergedTimeline } =
          await import('../../../../packages/experience/src/love-story.ts');
        const timeline = mergedTimeline(RELATIONSHIPS, SINGLE_PERIODS);
        const nth = timeline.findIndex(({ id }) => id === chapter);
        const { name = 'Solo', start, end } = timeline[nth];
        const years = [start, end].map((day) => day?.slice(0, 4) ?? 'present').join(' – ');
        place = { nth, name, years };
        await page.evaluate(onlyChapter, { band: BAND, nth, zoom, box: BOX });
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
        await d.tap(block, 'tap', 0.6);
        await d.lift(0.15);
        const open = d.page.locator('button[aria-expanded="true"]');
        const heading = (await open.textContent()).replace(/\s+/g, ' ').trim();
        if (!heading.startsWith(place.name) || !heading.includes(place.years))
          throw new Error(`the bar opened "${heading}", wanted ${place.name} ${place.years}`);
        const card = d.page.locator('.era-card').filter({ hasText: 'The Songs' }).last();
        await d.scroll((await card.boundingBox()).y - rest, 0.6);
        await d.spot('card', card);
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
          return [Math.min(STAGE.width - 24, x + width + 26), y + height / 2];
        };
        await d.moveTo([STAGE.width - 24, BOX.bottom + 60], 0.1);
        // First past the name and the dates, then down to the song.
        await d.moveTo([STAGE.width - 40, (await card.boundingBox()).y + 50], seconds * 0.45, 'sine');
        await d.moveTo(await beside(card.getByText(song, { exact: true })), seconds * 0.55, 'sine');
        await d.hold(0.6);
      },
    };
  },
};
