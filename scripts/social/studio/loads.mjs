/* global document */
// Whatever a page of the studio loads for itself: fonts, photos, the frames of a film. Each wait has its own
// end, and what did not come is named. A load that failed may work a minute later, so it is told apart (LoadError)
// from a fault that stays, and only the first gets a second try of its scene.
import { LIMITS, within } from './limits.mjs';

/** Something did not load this time. */
export class LoadError extends Error {
  name = 'LoadError';
}

/** Whether the same work may go well a moment later: a load that failed, or the connection or the site for a moment. */
export const mayPass = (err) =>
  err instanceof LoadError ||
  /net::ERR_|NetworkError|EncodingError|page\.goto: Timeout|the site answered (?:429|5\d\d|nothing)/.test(
    err?.message ?? '',
  );

/** Whether something that did not load is behind an error, a photo its host refuses included, however it was wrapped on the way. */
export const loadFailed = (err) =>
  Boolean(err) && (mayPass(err) || /did not load/.test(err.message ?? '') || loadFailed(err.cause));

/** `work()`, and once more when the first try only failed to load something. */
export async function onceMore(work, what, log = console.log) {
  try {
    return await work();
  } catch (err) {
    if (!mayPass(err)) throw err;
    log(`  ${what} once more: ${err.message.split('\n')[0]}`);
    return work();
  }
}

/** `work`, or after `ms` a LoadError with what `open()` says is still missing. */
async function orNamed(ms, work, open) {
  const late = new Error('late');
  try {
    return await within(ms, 'loading', work, () => {}, late);
  } catch (err) {
    if (err !== late) throw err;
    const missing = await within(5_000, 'asking the page', open()).catch(() => []);
    throw new LoadError(
      `did not load in ${Math.round(ms / 1000)} s: ${missing.join(', ') || 'unknown'}`,
    );
  }
}

/**
 * Runs in the page: loads the faces of `families`, and no others, and says what went wrong. A page also has faces
 * nobody asked for: the stand-ins of the site's fonts point at Arial on the machine, and where there is no Arial,
 * as on a GitHub runner, loading them always fails with "A network error occurred".
 */
export async function loadFaces(families) {
  const faces = [...document.fonts].map((face) => ({
    face,
    family: face.family.replace(/["']/g, ''),
  }));
  const wanted = faces.filter(({ family }) => families.includes(family));
  const missing = families.filter((name) => !wanted.some(({ family }) => family === name));
  const faults = await Promise.all(
    wanted.map(({ face, family }) =>
      face.load().then(
        () => null,
        (err) => `font "${family}" ${face.weight} ${face.style} did not load: ${err.message}`,
      ),
    ),
  );
  return [...missing.map((name) => `font "${name}" is not on the page`), ...faults.filter(Boolean)];
}

/** Runs in the page: the fonts that are `loading`, or ended in `error`. The stand-ins of the site's fonts are left out. */
export const facesIn = (status) =>
  [...document.fonts]
    .filter((face) => face.status === status && !/fallback/i.test(face.family))
    .map((face) => `font ${face.family} ${face.weight} ${face.style}`);

/** Runs in the page: the pictures that are not there yet. */
export const openPictures = () =>
  [...document.images]
    .filter((img) => !img.complete)
    .map((img) => `photo ${img.currentSrc || img.src}`);

/** Runs in the page: waits until every picture came or failed, and gives `{ src, width }` of each. */
export async function allPictures() {
  const images = [...document.images];
  await Promise.all(
    images
      .filter((img) => !img.complete)
      .map(
        (img) =>
          new Promise((done) => {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          }),
      ),
  );
  return images.map((img) => ({ src: img.currentSrc || img.src, width: img.naturalWidth }));
}

/** Loads the fonts `families` of a page. Throws a LoadError that names the one that did not come. */
export async function fontsOf(page, families, { ms = LIMITS.font } = {}) {
  const faults = await orNamed(ms, page.evaluate(loadFaces, families), () =>
    page.evaluate(facesIn, 'loading'),
  );
  if (faults.length) throw new LoadError(faults.join('; '));
}

/** Waits for the fonts a page of the site uses. Throws a LoadError that names the one that did not come. */
export async function siteFonts(page, { ms = LIMITS.font } = {}) {
  await orNamed(
    ms,
    page.evaluate(async () => {
      await document.fonts.ready;
    }),
    () => page.evaluate(facesIn, 'loading'),
  );
  const failed = await page.evaluate(facesIn, 'error');
  if (failed.length) throw new LoadError(`did not load: ${failed.join(', ')}`);
}

/** `{ src, width }` of every picture of a page, once all came or failed. */
export const picturesOf = (page, { ms = LIMITS.photos } = {}) =>
  orNamed(ms, page.evaluate(allPictures), () => page.evaluate(openPictures));

/** The page kit's settle() with an end, after moving its animations on by `step` ms: the pictures on screen that are dead. */
export const settled = (page, { ms = LIMITS.photos, step = 0 } = {}) =>
  orNamed(
    ms,
    page.evaluate((dt) => {
      if (dt) globalThis.studio.animate(dt);
      return globalThis.studio.settle();
    }, step),
    () => page.evaluate(openPictures),
  );

/**
 * Runs in the cutting room's page: `picture` with `src` in it, decoded. A frame gets one more try and a time
 * limit for each. It stands alone, because it is handed to the page whole.
 */
export async function decoded(picture, src, ms = 15_000) {
  for (let tried = 1; ; tried++) {
    picture.src = src;
    let timer;
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${ms / 1000} s`)), ms);
    });
    try {
      return await Promise.race([picture.decode(), late]);
    } catch (err) {
      if (tried === 2)
        throw new Error(
          `frame did not load: ${src.split('/').slice(-2).join('/')} (${err.message})`,
          { cause: err },
        );
      picture.removeAttribute('src');
    } finally {
      clearTimeout(timer);
    }
  }
}
