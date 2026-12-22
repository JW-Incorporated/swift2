/* global window */
// The stage a scene is filmed on: the real site at phone size, with time under
// our control. The page's clock, its CSS animations and its smooth scrolls only
// move when step() is called, so a frame can take as long as it needs to paint
// and the film still runs at an exact rate with nothing half loaded.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LIMITS, patiently } from './limits.mjs';
import { settled, siteFonts } from './loads.mjs';
import { fitCards, unfitTitles } from './standing.mjs';
import { installPageKit } from './page-kit.mjs';
import { markRecorder } from '../lib/recorder-mark.mjs';
import { expectedTitle, pageFault } from './page-check.mjs';

const TITLE_WAIT_MS = 12_000;

/** 432x768 CSS px: the `reel` viewport of capture-targets.mjs. Scale 2.5 is 1080x1920; detail scenes ask for more. */
export const STAGE = Object.freeze({ width: 432, height: 768, scale: 2.5, fps: 60 });

/** Off camera: floating widgets, the era heroes' lyric line (no lyrics in social, guardrail 2), theory marks, and the era secret, which is another one every day and no check knows. */
export const STAGE_CSS = `
[data-social-hide], nextjs-portal, [aria-label^="Era secret"] { display: none !important }
html { scroll-behavior: auto !important; scrollbar-width: none }
::-webkit-scrollbar { display: none }
* { caret-color: transparent }
*:focus, *:focus-visible { outline: none !important }
[data-studio-hide] { display: none !important }
#studio-finger { position: fixed; left: 0; top: 0; z-index: 2147483647; width: 46px; height: 46px; margin: -23px 0 0 -23px;
  border-radius: 50%; pointer-events: none; opacity: 0; background: rgba(255,255,255,.38);
  border: 2px solid rgba(255,255,255,.95); box-shadow: 0 4px 22px rgba(0,0,0,.45) }`;

/** Scenes are filmed side by side on one cache, so a file appears whole or not at all. */
async function writeWhole(file, data) {
  const part = `${file}.${randomUUID()}`;
  await writeFile(part, data);
  await rename(part, file).catch(() => {});
}

const PUBLIC = new URL('../../../apps/web/public/', import.meta.url);
const LIBRARY_PHOTO = /^\/social\/library\/photos\/[^/]+$/;

/**
 * A photo of our own library as this checkout holds it, or null. The site serves only what is merged, so a photo
 * added on a branch is read from here; the bytes must be the ones the library lists, never an LFS pointer or a stand-in.
 */
let LIBRARY;
export async function ownPhoto(url, library, root = PUBLIC) {
  const { hostname, pathname } = new URL(url);
  if (!/(^|\.)longlivets\.com$/.test(hostname) || !LIBRARY_PHOTO.test(pathname)) return null;
  library ??= await (LIBRARY ??= readFile(new URL('../../../social/photo-library.json', import.meta.url), 'utf8').then(JSON.parse));
  const entry = library.photos.find(({ mediaPath }) => mediaPath === pathname);
  const file = new URL(`.${pathname}`, root);
  if (!entry || !existsSync(file)) return null;
  const body = await readFile(file);
  return createHash('sha256').update(body).digest('hex') === entry.sha256 ? body : null;
}

/**
 * Serves every GET from a folder after the first request, so filming a scene ten times asks the live site once.
 * A photo has its own time limit and one more try; a dead one goes into `lost`, its address to the reason.
 */
export async function cacheNetwork(context, dir, { lost = new Map(), wait, own: ours = ownPhoto } = {}) {
  mkdirSync(dir, { recursive: true });
  await context.route(/^https?:/, async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') return route.abort();
    const photo = request.resourceType() === 'image';
    const own = photo && (await ours(request.url()));
    if (own)
      return route
        .fulfill({ status: 200, headers: { 'content-type': /\.png$/i.test(request.url()) ? 'image/png' : 'image/jpeg' }, body: own })
        .catch(() => {});
    const key = path.join(dir, createHash('sha1').update(request.url()).digest('hex'));
    if (existsSync(`${key}.json`)) {
      const { status, headers } = JSON.parse(await readFile(`${key}.json`, 'utf8'));
      return route.fulfill({ status, headers, body: await readFile(`${key}.bin`) }).catch(() => {});
    }
    try {
      const response = await patiently(
        () => route.fetch({ timeout: photo ? LIMITS.photo : 30_000 }),
        wait,
        photo ? 2 : 5,
      );
      if (!response.ok()) {
        if (!photo) return await route.continue();
        throw new Error(`it answered ${response.status()}`);
      }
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
    } catch (err) {
      if (photo) lost.set(request.url(), err.message.split('\n')[0]);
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
    // The site prints a day by the clock of whoever looks: west of Greenwich January 1, 2006 reads 2005.
    timezoneId: 'UTC',
  });
  const lost = new Map();
  await cacheNetwork(context, cacheDir, { lost });
  await markRecorder(context);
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
  await siteFonts(page);
  await page.evaluate((fit) => window.studio.only(fit), {
    ids: fitCards(archive),
    titles: [...unfitTitles(archive).keys()],
  });
  const session = await context.newCDPSession(page);
  return {
    page,
    lost,
    close: () => context.close(),
    async freeze() {
      const now = await page.evaluate(() => Date.now());
      await page.clock.pauseAt(now + 50);
      await page.evaluate(() => window.studio.rest());
    },
    async step(ms) {
      await page.clock.runFor(ms);
      return settled(page, { step: ms });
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
