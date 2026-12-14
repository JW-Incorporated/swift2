/* global MutationObserver, document, scrollBy */
// "Blank Spaces" by its solo chapters alone. Only a reel made by hand may ask for it (studio/by-hand.mjs).
import { BARE, lensPath } from './kit.mjs';
import { settled } from '../loads.mjs';

const BAND = 'section[aria-label="Timeline visualization"]';
/** The bar runs over these years (LoveStoryThread.tsx). */
const [FIRST, LAST] = ['2006-01-01', '2026-12-31'].map(Date.parse);

/** Runs in the page: leaves the bar and, once it is open, one solo chapter with its years and its songs, as large as `zoom` makes them. */
function onlySolo({ band, nth, zoom }) {
  const hide = (el) => el?.setAttribute('data-studio-hide', '');
  const section = document.querySelector(band);
  const thread = section.parentElement;
  thread.style.zoom = zoom;
  hide(section.previousElementSibling);
  // Only the bar itself: the small lines over and under it would be cut by the camera.
  const bar = section.querySelector('[role="slider"]').parentElement;
  for (const el of section.children) if (el !== bar) hide(el);
  for (let el = thread; el && el !== document.body; el = el.parentElement)
    for (const other of el.parentElement.children)
      if (other !== el && !other.matches('#studio-finger, [data-ll-topbar]'))
        if (!other.querySelector('[data-ll-topbar]')) other.style.visibility = 'hidden';
  const list = section.nextElementSibling;
  // The finger crosses the list on its way to the bar; the bar's caption should not name what it passes.
  list.style.pointerEvents = 'none';
  const sweep = () => {
    const solo = [...list.children].filter(
      (row) => row.querySelector('button span')?.textContent.trim() === 'Solo',
    );
    for (const row of list.children) if (row !== solo[nth]) hide(row);
    // The open chapter says its name and years again, so its row in the list can go.
    hide(solo[nth]?.querySelector('button[aria-expanded]'));
    for (const el of solo[nth]?.querySelectorAll('.era-card [aria-label="Close"]') ?? []) {
      hide(el);
      hide(el.parentElement.querySelector('.lucide-star')?.parentElement);
    }
    for (const part of solo[nth]?.querySelectorAll('.era-card section') ?? [])
      if (part.querySelector('h3')?.textContent.trim() !== 'The Songs') hide(part);
  };
  sweep();
  new MutationObserver(sweep).observe(list, { childList: true, subtree: true });
}

export const SOLO_SCENES = {
  /** The bar of "Blank Spaces", a finger on one blank stretch, and that chapter opening with its songs. No name is on the page. */
  'solo-chapter': ({
    chapter,
    song,
    seconds = 2.4,
    wait = 2,
    scale = 4,
    top = 240,
    zoom = 1.6,
  }) => {
    let place;
    return {
      path: lensPath('love-story'),
      scale,
      css: `${BARE} body { padding-bottom: 900px !important }`,
      prepare: async (page) => {
        const { SINGLE_PERIODS } =
          await import('../../../../packages/experience/src/lenses.generated.ts');
        const nth = SINGLE_PERIODS.findIndex(({ id }) => id === chapter);
        const { start, end } = SINGLE_PERIODS[nth];
        place = {
          part: ((Date.parse(start) + Date.parse(end)) / 2 - FIRST) / (LAST - FIRST),
          years: `${start.slice(0, 4)} – ${end.slice(0, 4)}`,
        };
        await page.evaluate(onlySolo, { band: BAND, nth, zoom });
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
        await d.spot('tile', slider);
        await d.hold(wait);
        const box = await slider.boundingBox();
        await d.tap([box.x + box.width * place.part, box.y + box.height / 2], 'tap', 0.6);
        await d.lift(0.15);
        // The words stand still while they are read; only the finger moves, and it points without pressing.
        await d.hold(1.3);
        const chip = await d.page
          .getByRole('button', { name: `Open song: ${song}`, exact: true })
          .boundingBox();
        await d.moveTo([chip.x + chip.width * 0.6, chip.y + chip.height + 14], 0.9);
        await d.hold(seconds);
        const open = d.page.locator('button[aria-expanded="true"]');
        const heading = (await open.textContent()).replace(/\s+/g, ' ');
        if (!heading.trim().startsWith('Solo') || !heading.includes(place.years))
          throw new Error(`the bar opened "${heading}", wanted the solo chapter ${place.years}`);
        await d.spot('card', d.page.locator('.era-card section').filter({ hasText: 'The Songs' }));
      },
    };
  },
};
