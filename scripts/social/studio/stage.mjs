/* global document, Element, MutationObserver, innerHeight, innerWidth, MessageChannel, NodeFilter, performance, requestAnimationFrame, window */
// The stage a scene is filmed on: the real site at phone size, with time under
// our control. The page's clock, its CSS animations and its smooth scrolls only
// move when step() is called, so a frame can take as long as it needs to paint
// and the film still runs at an exact rate with nothing half loaded.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LIMITS } from './limits.mjs';
import { fitCards, unfitTitles } from './standing.mjs';
import { expectedTitle, pageFault } from './page-check.mjs';

const TITLE_WAIT_MS = 12_000;

/** 432x768 CSS px: the `reel` viewport of capture-targets.mjs. Scale 2.5 is 1080x1920; detail scenes ask for more. */
export const STAGE = Object.freeze({ width: 432, height: 768, scale: 2.5, fps: 60 });

/** Off camera: floating widgets, the era heroes' lyric line (no lyrics in social, guardrail 2) and theory marks. */
export const STAGE_CSS = `
[data-social-hide], nextjs-portal { display: none !important }
html { scroll-behavior: auto !important; scrollbar-width: none }
::-webkit-scrollbar { display: none }
* { caret-color: transparent }
*:focus, *:focus-visible { outline: none !important }
[data-studio-hide] { display: none !important }
#studio-finger { position: fixed; left: 0; top: 0; z-index: 2147483647; width: 46px; height: 46px; margin: -23px 0 0 -23px;
  border-radius: 50%; pointer-events: none; opacity: 0; background: rgba(255,255,255,.38);
  border: 2px solid rgba(255,255,255,.95); box-shadow: 0 4px 22px rgba(0,0,0,.45) }`;

/** Runs in the page before any site script. */
function installPageKit() {
  const seen = new WeakSet();
  const nativeScrollTo = Element.prototype.scrollTo;
  const root = () => document.scrollingElement;
  const glide = (el, top) => {
    const from = el.scrollTop;
    const start = performance.now();
    const ms = Math.min(700, 260 + Math.abs(top - from) * 0.25);
    const tick = () => {
      const u = Math.min(1, (performance.now() - start) / ms);
      nativeScrollTo.call(el, {
        top: from + (top - from) * (1 - (1 - u) ** 3),
        behavior: 'instant',
      });
      if (u < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const patch = (owner, name, toElement) => {
    const native = owner[name];
    owner[name] = function patched(...args) {
      if (args[0]?.behavior !== 'smooth') return native.apply(this, args);
      const el = toElement(this);
      if (name === 'scrollIntoView') {
        const before = root().scrollTop;
        native.call(this, { ...args[0], behavior: 'instant' });
        const target = root().scrollTop;
        nativeScrollTo.call(root(), { top: before, behavior: 'instant' });
        return glide(root(), target);
      }
      return glide(
        el,
        name === 'scrollBy' ? el.scrollTop + (args[0].top ?? 0) : (args[0].top ?? el.scrollTop),
      );
    };
  };
  patch(Element.prototype, 'scrollTo', (el) => el);
  patch(Element.prototype, 'scrollBy', (el) => el);
  patch(Element.prototype, 'scrollIntoView', (el) => el);
  patch(window, 'scrollTo', root);
  patch(window, 'scrollBy', root);

  /** A card's id; a look in The Runway carries none, so it goes by its name. */
  const cardId = (el) =>
    el.dataset.llItem?.replace(/^true$/, '') ||
    `look:${el.querySelector('h3')?.textContent.trim()}`;

  window.studio = {
    /** Takes every card off the page that is not in `ids`, and every link or search row that names one of `titles`, now and when one mounts later. The rail skips a card with no date. */
    only({ ids, titles }) {
      const fit = new Set(ids);
      const unfit = new Set(titles);
      const flat = (text) => text.replace(/\s+/g, ' ').trim();
      const sweep = () => {
        for (const card of document.querySelectorAll('[data-ll-item]:not([data-studio-hide])')) {
          const id = cardId(card);
          if (fit.has(id) || id.startsWith('era-thread-') || id.endsWith('__end')) continue;
          card.setAttribute('data-studio-hide', '');
          card.removeAttribute('data-ll-date');
        }
        const rows = 'button:not([data-studio-hide]), a:not([data-studio-hide]), [role="option"]';
        for (const row of document.querySelectorAll(rows))
          if ([row, ...row.querySelectorAll('*')].some((el) => unfit.has(flat(el.textContent))))
            (row.closest('li') ?? row).setAttribute('data-studio-hide', '');
      };
      sweep();
      new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
    },
    /** Ends whatever was moving off camera, so the first frame is a settled page. */
    rest() {
      for (const animation of document.getAnimations()) {
        seen.add(animation);
        if (Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)))
          animation.finish();
        else animation.pause();
      }
    },
    /** Moves every CSS animation and transition on by `dt` ms. One seen for the first time starts at zero. */
    animate(dt) {
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) {
          seen.add(animation);
          animation.pause();
          animation.currentTime = 0;
          continue;
        }
        if (animation.playState === 'finished') continue;
        const end = Number(animation.effect?.getComputedTiming().endTime ?? 0);
        const next = Number(animation.currentTime ?? 0) + dt;
        if (next >= end) animation.finish();
        else animation.currentTime = next;
      }
    },
    /** Lets React commit and images on screen finish before the shutter opens. */
    async settle() {
      const turn = () =>
        new Promise((done) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = done;
          channel.port2.postMessage(0);
        });
      await turn();
      await turn();
      const onScreen = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.bottom > -200 && box.top < innerHeight + 200;
      });
      const open = onScreen.filter((img) => !img.complete);
      await Promise.all(
        open.map(
          (img) =>
            new Promise((done) => {
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            }),
        ),
      );
      return onScreen
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.currentSrc || img.src);
    },
    finger(x, y, opacity, press) {
      let dot = document.getElementById('studio-finger');
      if (!dot) {
        dot = document.createElement('div');
        dot.id = 'studio-finger';
        document.documentElement.append(dot);
      }
      dot.style.opacity = opacity;
      dot.style.transform = `translate(${x}px, ${y}px) scale(${1 - press * 0.28})`;
    },
    /** What a viewer could read or see right now, for the content audit. */
    onScreen() {
      const inView = (box) =>
        box.width > 1 &&
        box.height > 1 &&
        box.bottom > 0 &&
        box.top < innerHeight &&
        box.right > 0 &&
        box.left < innerWidth;
      /** In view, not hidden, and on top at one of nine points at least: a card behind an open page is not shown. */
      const showing = (el) => {
        const box = el.getBoundingClientRect();
        if (
          !inView(box) ||
          !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        )
          return false;
        const [left, right] = [Math.max(0, box.left), Math.min(innerWidth, box.right)];
        const [top, bottom] = [Math.max(0, box.top), Math.min(innerHeight, box.bottom)];
        return [0.15, 0.5, 0.85].some((u) =>
          [0.15, 0.5, 0.85].some((v) =>
            el.contains(
              document.elementFromPoint(left + (right - left) * u, top + (bottom - top) * v),
            ),
          ),
        );
      };
      const images = [...document.images]
        .filter((img) => inView(img.getBoundingClientRect()))
        .map((img) => img.currentSrc || img.src);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const text = [];
      const range = document.createRange();
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (
          !node.data.trim() ||
          !node.parentElement?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        )
          continue;
        range.selectNodeContents(node);
        if (inView(range.getBoundingClientRect())) text.push(node.data.trim());
      }
      const items = [...document.querySelectorAll('[data-ll-item]')]
        .filter((el) => showing(el))
        .map(cardId)
        .filter((id) => !id.endsWith('__end'));
      return { images, items, text: text.join(' · ') };
    },
  };
}

/** Scenes are filmed side by side on one cache, so a file appears whole or not at all. */
async function writeWhole(file, data) {
  const part = `${file}.${randomUUID()}`;
  await writeFile(part, data);
  await rename(part, file).catch(() => {});
}

/** Serves every GET from a folder after the first request, so filming a scene ten times asks the live site once. */
async function cacheNetwork(context, dir) {
  mkdirSync(dir, { recursive: true });
  await context.route(/^https?:/, async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') return route.abort();
    const key = path.join(dir, createHash('sha1').update(request.url()).digest('hex'));
    if (existsSync(`${key}.json`)) {
      const { status, headers } = JSON.parse(await readFile(`${key}.json`, 'utf8'));
      return route.fulfill({ status, headers, body: await readFile(`${key}.bin`) }).catch(() => {});
    }
    try {
      let response = await route.fetch({ timeout: 30_000 });
      for (
        let wait = 1000;
        wait <= 8000 && (response.status() === 429 || response.status() >= 500);
        wait *= 2
      ) {
        await new Promise((done) => {
          setTimeout(done, wait);
        });
        response = await route.fetch({ timeout: 30_000 });
      }
      if (!response.ok()) return await route.continue();
      const body = await response.body();
      const headers = { ...response.headers() };
      for (const name of ['content-encoding', 'content-length', 'transfer-encoding'])
        delete headers[name];
      await writeWhole(`${key}.bin`, body);
      await writeWhole(
        `${key}.json`,
        JSON.stringify({ url: request.url(), status: response.status(), headers }),
      );
      return await route.fulfill({ status: response.status(), headers, body });
    } catch {
      return route.abort().catch(() => {});
    }
  });
}

/** Waits for the page to carry the title it should, and throws what is wrong with it if it never does. */
async function checkTitle(page, { status, expected }) {
  for (let waited = 0; ; waited += 250) {
    const fault = pageFault({ status, title: await page.title(), expected });
    if (!fault) return;
    if (waited >= TITLE_WAIT_MS || status !== 200) throw new Error(fault);
    await page.waitForTimeout(250);
  }
}

/** Opens `sitePath` on a stage. Time runs normally until freeze(); after that only step() moves it. */
export async function openStage(
  browser,
  { baseUrl, sitePath, archive, cacheDir, scale = STAGE.scale, css = '' },
) {
  const context = await browser.newContext({
    viewport: { width: STAGE.width, height: STAGE.height },
    deviceScaleFactor: scale,
    bypassCSP: true,
    serviceWorkers: 'block',
    hasTouch: true,
  });
  await cacheNetwork(context, cacheDir);
  const page = await context.newPage();
  await page.clock.install();
  await page.addInitScript(installPageKit);
  const address = new URL(sitePath, baseUrl).toString();
  const response = await page.goto(address, { waitUntil: 'load', timeout: LIMITS.page });
  await checkTitle(page, {
    status: response?.status(),
    expected: expectedTitle(sitePath, archive.stories),
  });
  await page.addStyleTag({ content: STAGE_CSS + css });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((fit) => window.studio.only(fit), {
    ids: fitCards(archive),
    titles: [...unfitTitles(archive).keys()],
  });
  const session = await context.newCDPSession(page);
  return {
    page,
    close: () => context.close(),
    async freeze() {
      const now = await page.evaluate(() => Date.now());
      await page.clock.pauseAt(now + 50);
      await page.evaluate(() => window.studio.rest());
    },
    async step(ms) {
      await page.clock.runFor(ms);
      return page.evaluate(async (dt) => {
        window.studio.animate(dt);
        return window.studio.settle();
      }, ms);
    },
    async shoot(file) {
      const { data } = await session.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
      });
      await writeFile(file, Buffer.from(data, 'base64'));
    },
  };
}
