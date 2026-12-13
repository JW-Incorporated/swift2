/* global document, MutationObserver, scrollBy, scrollTo, scrollY, window */
// The scene book: every move the studio can film on the site. A reel names a
// scene and its options; nothing here knows about cuts, music or text.
//
// A scene is { path, scale?, css?, prepare?(page), play(director) }. `prepare`
// runs off camera in normal time, `play` runs on film time only.
import { SHEET_CHROME_SELECTORS } from '../lib/video-render.mjs';
import { STAGE } from './stage.mjs';

const eraPath = (era) => `/?era=${encodeURIComponent(era)}`;
const lensPath = (lens) => `/?lens=${encodeURIComponent(lens)}`;
const SHEET_BARE = `${SHEET_CHROME_SELECTORS.join(',')} { display: none !important }`;
const BARE = 'body > * nav.fixed, nav.fixed { display: none !important }';

/** Walks the page once so lazy images are in, then returns to `top`. */
async function warm(page, { distance = 3000, top = null } = {}) {
  const start = top ?? (await page.evaluate(() => scrollY));
  for (let y = start; y <= start + distance; y += 400) {
    await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), y);
    await page.waitForTimeout(140);
  }
  await page.evaluate(() => window.studio.settle());
  await page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), start);
  await page.waitForTimeout(900);
}

/** Hides the lyric line of every era hero, now and when an era mounts later. */
const hideLyrics = (page) =>
  page.evaluate(() => {
    const sweep = () => {
      for (const heading of document.querySelectorAll('[id^="ll-era-heading-"]'))
        heading.parentElement.querySelector('figure')?.setAttribute('data-studio-hide', '');
    };
    sweep();
    new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
  });

const ERAS_NEWEST_FIRST = [
  'tloas',
  'ttpd',
  'midnights',
  'evermore',
  'folklore',
  'lover',
  'reputation',
  '1989',
  'red',
  'speak-now',
  'fearless',
  'debut',
];
const eraTileIndex = (era) => ERAS_NEWEST_FIRST.indexOf(era);

const slider = (page) => page.getByRole('slider').first();
const centreOf = (locator) =>
  locator.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

export const SCENES = {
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
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 400 });
    },
    play: async (d) => {
      const menu = d.page.getByRole('button', { name: /open the eras menu/ }).first();
      await d.hold(0.2);
      await d.tap(menu, 'menu', 0.35);
      await d.hold(0.5);
      const tile = d.page
        .getByRole('dialog')
        .getByRole('button', { name: new RegExp(to, 'i') })
        .first();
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
    css: `.era-tile > div:last-of-type { ${label ? 'bottom: 24% !important; transform: scale(1.3); transform-origin: 0 100%' : 'display: none !important'} } .era-tile > span { display: none !important }`,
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

  /** One story card alone in its era's colours, drifting up. Spots: `card`, `photo`. */
  'story-card': ({ era, item, drift = 46, seconds = 1.8, scale = 3 }) => ({
    path: eraPath(era),
    scale,
    css: `${BARE} [data-ll-topbar], .sticky { visibility: hidden !important } [data-ll-item]:not([data-ll-item="${item}"]) { visibility: hidden !important }`,
    prepare: async (page) => {
      await hideLyrics(page);
      const card = page.locator(`[data-ll-item="${item}"]`);
      for (let pass = 0; pass < 3; pass++) {
        await centreOf(card);
        await page.waitForTimeout(600);
      }
      await page.evaluate((y) => scrollBy({ top: -y / 2, behavior: 'instant' }), drift);
      await page.waitForTimeout(300);
    },
    play: async (d) => {
      await d.scroll(drift / 2, seconds / 2, 'linear');
      const card = d.page.locator(`[data-ll-item="${item}"]`);
      await d.spot('card', card);
      await d.spot('photo', card.locator('img').first());
      await d.scroll(drift / 2, seconds / 2, 'linear');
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

  /** A story card is tapped and opens into its own page. */
  'story-open': ({ era, item, seconds = 1.4, read = 260 }) => ({
    path: eraPath(era),
    css: `${BARE} ${SHEET_BARE}`,
    prepare: async (page) => {
      await hideLyrics(page);
      await warm(page, { distance: 4500, top: 0 });
      await centreOf(page.locator(`[data-ll-item="${item}"]`));
      await page.waitForTimeout(700);
    },
    play: async (d) => {
      await d.hold(0.25);
      await d.tap(d.page.locator(`[data-ll-item="${item}"]`), 'open', 0.3);
      await d.lift(0.12);
      await d.hold(0.6);
      const sheet = d.page.getByRole('dialog').first();
      await d.scroll(read, seconds, 'inOut', sheet);
    },
  }),

  /** One story's own page, sliding from `start`. Its round buttons stay off camera. */
  'story-page': ({ item, start = 0, distance = 120, seconds = 2.4, ease = 'sine', scale }) => ({
    path: `/?item=${encodeURIComponent(item)}`,
    scale,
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
      await page
        .getByRole('button', { name: new RegExp(trail) })
        .first()
        .click();
      await page.waitForTimeout(900);
      await page.evaluate(() => window.studio.settle());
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
      await centreOf(page.getByRole('button', { name: new RegExp(trail) }).first());
      await page.evaluate((y) => scrollBy({ top: -y, behavior: 'instant' }), lead);
      await page.waitForTimeout(900);
    },
    play: async (d) => {
      await d.scroll(distance, roll, tap ? 'inOut' : 'sine');
      if (!tap) return;
      await d.tap(d.page.getByRole('button', { name: new RegExp(trail) }).first(), 'pick', 0.3);
      await d.lift(0.12);
      await d.hold(seconds);
    },
  }),

  /** The Decode: one planted clue alone, `top` px down the screen, the button, the payoff opening. */
  decode: ({ clue, seconds = 1.6, scale, top = 215 }) => ({
    path: lensPath('hidden-clues'),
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

  /** Any page, scrolled: a thread, the gallery, the track guide. */
  glide: ({
    path: sitePath,
    tab,
    button,
    start = 0,
    distance = 900,
    seconds = 2.2,
    ease = 'inOut',
    css = BARE,
  }) => ({
    path: sitePath,
    css,
    prepare: async (page) => {
      await hideLyrics(page);
      if (tab) await page.getByRole('button', { name: tab }).first().click();
      if (button)
        await page
          .getByRole('button', { name: new RegExp(button, 'i') })
          .first()
          .click();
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

/** The scene a reel asked for, or an error that names the choices. */
export function sceneFor({ scene, ...options }) {
  const make = SCENES[scene];
  if (!make)
    throw new Error(
      `unknown scene ${JSON.stringify(scene)}; the scene book has ${Object.keys(SCENES).join(', ')}`,
    );
  return make(options);
}
