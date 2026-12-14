/* global MutationObserver, document, scrollBy */
// "Blank Spaces" by its solo chapters alone. Only a reel made by hand may ask for it (studio/by-hand.mjs).
import { BARE, lensPath } from './kit.mjs';
import { settled } from '../loads.mjs';

const BAND = 'section[aria-label="Timeline visualization"]';
/** The bar runs over these years (LoveStoryThread.tsx). */
const [FIRST, LAST] = ['2006-01-01', '2026-12-31'].map(Date.parse);

/** Runs in the page: leaves the bar, the solo chapters and, in an open one, its own line and its songs. */
function onlySolo({ band, note }) {
  const hide = (el) => el?.setAttribute('data-studio-hide', '');
  const section = document.querySelector(band);
  hide(section.previousElementSibling);
  for (const el of section.querySelectorAll(':scope > div[aria-hidden="true"]'))
    el.style.visibility = 'hidden';
  for (let el = section.parentElement; el && el !== document.body; el = el.parentElement)
    for (let prev = el.previousElementSibling; prev; prev = prev.previousElementSibling)
      if (!prev.matches('[data-ll-topbar]') && !prev.querySelector('[data-ll-topbar]'))
        prev.style.visibility = 'hidden';
  const list = section.nextElementSibling;
  // The finger crosses the list on its way to the bar; the bar's caption should not name what it passes.
  list.style.pointerEvents = 'none';
  const sweep = () => {
    for (const row of list.children) {
      if (row.querySelector('button span')?.textContent.trim() !== 'Solo') hide(row);
      for (const part of row.querySelectorAll('.era-card section')) {
        const name = part.querySelector('h3')?.textContent.trim();
        if (name === 'Solo')
          for (const line of part.querySelectorAll('p'))
            if (line.textContent.trim() !== note) hide(line);
        if (name !== 'Solo' && name !== 'The Songs') hide(part);
      }
    }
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
    top = 330,
    down = 150,
  }) => {
    let place;
    return {
      path: lensPath('love-story'),
      scale,
      css: BARE,
      prepare: async (page) => {
        const { SINGLE_PERIODS } =
          await import('../../../../packages/experience/src/lenses.generated.ts');
        const { start, end, note } = SINGLE_PERIODS.find(({ id }) => id === chapter);
        place = {
          part: ((Date.parse(start) + Date.parse(end)) / 2 - FIRST) / (LAST - FIRST),
          years: `${start.slice(0, 4)} – ${end.slice(0, 4)}`,
        };
        await page.evaluate(onlySolo, { band: BAND, note });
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
        // The site stops on the chapter's heading; its songs are below it.
        await d.hold(0.5);
        await d.scroll(down, 0.6);
        // The words stand still while they are read; only the finger moves, and it points without pressing.
        await d.hold(0.6);
        const chip = await d.page
          .getByRole('button', { name: `Open song: ${song}`, exact: true })
          .boundingBox();
        await d.moveTo([chip.x + chip.width * 0.6, chip.y + chip.height + 14], 0.9);
        await d.hold(seconds);
        const open = d.page.locator('button[aria-expanded="true"]');
        const heading = (await open.innerText()).replace(/\s+/g, ' ');
        if (!heading.startsWith('Solo') || !heading.includes(place.years))
          throw new Error(`the bar opened "${heading}", wanted the solo chapter ${place.years}`);
        await d.spot('card', d.page.locator('.era-card section').filter({ hasText: 'The Songs' }));
      },
    };
  },
};
