/* global scrollBy */
// The Clue Web, its trails and The Decode.
import { lensPath, BARE, centreOf, buttonWith } from './kit.mjs';
import { settled } from '../loads.mjs';

export const CLUE_SCENES = {
  /** The Clue Web map: `taps` are clue names, pressed one after another. `trail` filters the map to one trail. */
  constellation: ({ trail, taps = [], gap = 0.7, seconds = 0.8, scale = 5, finger = 0.5 }) => ({
    path: lensPath('easter-eggs'),
    scale,
    css: `${BARE} .pointer-events-none.absolute.bottom-2.left-3 { display: none !important } #studio-finger { zoom: ${finger} }`,
    prepare: async (page) => {
      await page.getByRole('button', { name: /Explore the full constellation/ }).click();
      await page.waitForTimeout(900);
      const map = page.getByRole('group', { name: 'Clue web constellation' });
      await map.evaluate((svg) => {
        const spot = (g) =>
          g
            .getAttribute('transform')
            .match(/[\d.]+/g)
            .map(Number);
        const theories = [
          ...svg.querySelectorAll('g[role="button"] > circle[stroke-dasharray]'),
        ].map((ring) => ring.parentElement);
        const meets = (line, [x, y]) =>
          [1, 2].some(
            (n) =>
              Math.hypot(line.getAttribute(`x${n}`) - x, line.getAttribute(`y${n}`) - y) < 0.01,
          );
        for (const line of svg.querySelectorAll('line'))
          if (theories.some((g) => meets(line, spot(g)))) line.setAttribute('data-studio-hide', '');
        for (const g of theories) g.setAttribute('data-studio-hide', '');
      });
      if (trail) await page.getByRole('button', { name: trail, exact: true }).first().click();
      await centreOf(map);
      await page.evaluate(() => scrollBy({ top: 60, behavior: 'instant' }));
      await page.waitForTimeout(900);
    },
    play: async (d) => {
      await d.hold(0.5);
      for (const [i, label] of taps.entries()) {
        const node = d.page
          .getByRole('group', { name: 'Clue web constellation' })
          .getByRole('button', { name: label, exact: true });
        await d.tap(node, `tap${i + 1}`, 0.4);
        await d.hold(gap);
      }
      await d.lift(0.2);
      await d.hold(seconds);
    },
  }),

  /** Follows one clue trail from its first card to its last. */
  trail: ({ trail, distance = 1150, seconds = 3.2, scale }) => ({
    path: lensPath('easter-eggs'),
    scale,
    css: BARE,
    prepare: async (page) => {
      await buttonWith(page, trail).click();
      await page.waitForTimeout(900);
      await settled(page);
    },
    play: async (d) => {
      await d.hold(0.3);
      await d.scroll(distance, seconds, 'sine');
      await d.hold(0.8);
    },
  }),

  /** The trail list of the Clue Web going by; then `trail` is chosen, unless `tap` is false. */
  'trail-pick': ({ trail, seconds = 0.8, distance = 260, roll = 0.8, tap = true, lead = 260 }) => ({
    path: lensPath('easter-eggs'),
    css: BARE,
    prepare: async (page) => {
      await centreOf(buttonWith(page, trail));
      await page.evaluate((y) => scrollBy({ top: -y, behavior: 'instant' }), lead);
      await page.waitForTimeout(900);
    },
    play: async (d) => {
      await d.scroll(distance, roll, tap ? 'inOut' : 'sine');
      if (!tap) return;
      await d.tap(buttonWith(d.page, trail), 'pick', 0.3);
      await d.lift(0.12);
      await d.hold(seconds);
    },
  }),

  /** The Decode: one planted clue alone, `top` px down the screen, the button, the payoff opening. */
  decode: ({ clue, crossEra, seconds = 1.6, scale, top = 215 }) => ({
    path: lensPath('hidden-clues'),
    dateOnly: Boolean(crossEra),
    scale,
    css: `${BARE} [id^="decode-card-"]:not(#decode-card-${clue}) { visibility: hidden !important }`,
    prepare: async (page) => {
      const card = page.locator(`#decode-card-${clue}`);
      await centreOf(card);
      await page.waitForTimeout(700);
      await card.evaluate(
        (el, y) => scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' }),
        top,
      );
      await page.waitForTimeout(500);
    },
    play: async (d) => {
      await d.hold(0.7);
      await d.tap(
        d.page.locator(`#decode-card-${clue}`).getByRole('button', { name: /Decode the payoff/ }),
        'reveal',
        0.4,
      );
      await d.lift(0.15);
      await d.hold(seconds);
    },
  }),
};
