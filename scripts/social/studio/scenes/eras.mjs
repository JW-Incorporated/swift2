/* global scrollY, window */
// The eras, their menu and the tools beside them.
import { STAGE } from '../stage.mjs';
import {
  eraPath,
  lensPath,
  BARE,
  warm,
  hideLyrics,
  eraTileIndex,
  slider,
  centreOf,
  buttonWith,
} from './kit.mjs';

export const ERA_SCENES = {
  /** One era's opening screen, drifting. */
  'era-hero': ({ era, seconds = 2.4, drift = 70, scale }) => ({
    path: eraPath(era),
    scale,
    css: BARE,
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 800 });
    },
    play: (d) => d.scroll(drift, seconds, 'sine'),
  }),

  /** Down through an era's photo cards. `start` skips the hero. */
  'era-ride': ({ era, start = 700, distance = 2400, seconds = 3, ease = 'sine' }) => ({
    path: eraPath(era),
    css: BARE,
    prepare: async (page) => {
      await hideLyrics(page);
      const top = await page.evaluate((y) => scrollY + y, start);
      await warm(page, { distance: distance + 800, top });
    },
    play: (d) => d.scroll(distance, seconds, ease),
  }),

  /** Opens the era menu and steps into another era: the whole site changes colour. */
  'era-switch': ({ from, to, seconds = 1.6 }) => ({
    path: eraPath(from),
    ends: { era: to },
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 400 });
    },
    play: async (d) => {
      const menu = d.page.getByRole('button', { name: /open the eras menu/ }).first();
      await d.hold(0.2);
      await d.tap(menu, 'menu', 0.35);
      await d.hold(0.5);
      const tile = d.page.locator('.era-tile').nth(eraTileIndex(to));
      const box = await tile.boundingBox();
      const scroller = d.page.getByRole('dialog');
      const need = box.y + box.height / 2 - 430;
      if (need > 0) await d.scroll(need, 0.8, 'inOut', scroller);
      await d.tap(tile, 'enter', 0.35);
      await d.lift(0.15);
      await d.hold(seconds);
    },
  }),

  /** The twelve era tiles going by. */
  'era-wall': ({ era = 'tloas', seconds = 2.2 }) => ({
    path: eraPath(era),
    prepare: async (page) => {
      await page
        .getByRole('button', { name: /open the eras menu/ })
        .first()
        .click();
      await page.waitForTimeout(900);
      const dialog = page.getByRole('dialog');
      await dialog.evaluate((el) => {
        el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
      });
      await page.waitForTimeout(700);
      await page.evaluate(() => window.studio.settle());
      await dialog.evaluate((el) => {
        el.scrollTo({ top: 0, behavior: 'instant' });
      });
    },
    play: async (d) => {
      const dialog = d.page.getByRole('dialog');
      const distance = await dialog.evaluate((el) => el.scrollHeight - el.clientHeight);
      await d.scroll(distance, seconds, 'inOut', dialog);
      await d.hold(0.2);
    },
  }),

  /** One tile of the era menu, held still, its label raised clear of the apps' captions. Spot: `tile`. */
  'era-tile': ({ era, scale = 5, label = true }) => ({
    path: eraPath('tloas'),
    scale,
    photo: '.era-tile img',
    css: `.era-tile > div:last-of-type { ${label ? 'bottom: 24% !important; transform: scale(1.3); transform-origin: 0 100%' : 'display: none !important'} } .era-tile > span { display: none !important }${label ? '' : ' .era-tile, .era-tile > * { border-radius: 0 !important }'}`,
    prepare: async (page) => {
      await page
        .getByRole('button', { name: /open the eras menu/ })
        .first()
        .click();
      await page.waitForTimeout(900);
      await centreOf(page.locator('.era-tile').nth(eraTileIndex(era)));
      await page.waitForTimeout(700);
    },
    play: async (d) => {
      await d.hold(0.1);
      await d.spot('tile', d.page.locator('.era-tile').nth(eraTileIndex(era)));
    },
  }),

  /** A finger drags the time rail of an era, or of a whole-career thread. */
  'rail-drag': ({ era, lens, from = 0.04, to = 0.9, seconds = 2.6, ease = 'inOut' }) => ({
    path: era ? eraPath(era) : lensPath(lens),
    css: BARE,
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: era ? 5000 : 14000, top: 0 });
    },
    play: async (d) => {
      const rail = slider(d.page);
      const box = await rail.boundingBox();
      const at = (k) => [box.x + box.width - 16, box.y + box.height * k];
      await d.moveTo(at(from), 0.25);
      await d.press(true);
      d.mark('grab');
      const start = at(from);
      const end = at(to);
      await d.moveTo(start, 1 / STAGE.fps, 'linear');
      await d.moveTo(end, seconds, ease);
      d.mark('release');
      await d.press(false);
      await d.lift(0.2);
      await d.hold(0.5);
    },
  }),

  /** Types into search and watches the archive answer. */
  search: ({ era = '1989', query, seconds = 0.8, perKey = 0.07 }) => ({
    path: eraPath(era),
    css: '#ll-search-results [role="group"]:is([aria-label="News"], [aria-label^="Theories"]) { display: none !important }',
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 300 });
    },
    play: async (d) => {
      await d.tap(d.page.getByRole('button', { name: /Search the archive/ }).first(), 'open', 0.3);
      await d.lift(0.12);
      await d.hold(0.35);
      d.mark('type');
      await d.type(query, perKey);
      d.mark('results');
      await d.hold(seconds);
    },
  }),

  /** Any page, scrolled: a thread, the gallery, the track guide. */
  glide: ({
    path: sitePath,
    tab,
    button,
    start = 0,
    distance = 900,
    seconds = 2.2,
    ease = 'inOut',
  }) => ({
    path: sitePath,
    css: BARE,
    prepare: async (page) => {
      await hideLyrics(page);
      if (tab) await page.getByRole('button', { name: tab }).first().click();
      if (button) await buttonWith(page, button).click();
      await page.waitForTimeout(900);
      if (!button) await warm(page, { distance: distance + 800, top: start });
      await page.evaluate(() => window.studio.settle());
    },
    play: async (d) => {
      const scroller = button ? d.page.getByRole('dialog').first() : null;
      await d.scroll(distance, seconds, ease, scroller);
    },
  }),
};
