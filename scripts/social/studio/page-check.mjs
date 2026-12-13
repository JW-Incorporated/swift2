/* global document, getComputedStyle, innerHeight */
// Is this the page we asked for? The site answers 200 with its home page for an
// era or a story it does not know, so the status alone proves nothing: the
// title has to be the one that page carries.
import { ERA_NAMES, LENS_NAMES } from './vocabulary.mjs';

const SUFFIX = ' — Long Live';
const tidy = (text) => String(text).replace(/\s+/g, ' ').trim();

/** The title `path` must carry, or null for a page that names no era, thread or story. */
export function expectedTitle(path, stories) {
  const { searchParams } = new URL(path, 'https://www.longlivets.com');
  const item = searchParams.get('item');
  if (item !== null) {
    const story = stories.get(item);
    if (!story) throw new Error(`there is no story ${item} on the site`);
    return tidy(story.title) + SUFFIX;
  }
  const name = ERA_NAMES[searchParams.get('era')] ?? LENS_NAMES[searchParams.get('lens')];
  return name ? name + SUFFIX : null;
}

/** The site cuts a headline over 110 characters at a word and ends it in "…" (share-card-spec.ts). */
const LEAST_OF_A_CUT_TITLE = 80;
function isCutShort(shown, expected) {
  const head = shown.endsWith(`…${SUFFIX}`) ? shown.slice(0, -SUFFIX.length - 1) : '';
  return head.length >= LEAST_OF_A_CUT_TITLE && expected.startsWith(head);
}

/** Why a page is not the one that was asked for, or null. */
export function pageFault({ status, title, expected }) {
  if (status !== 200) return `the site answered ${status ?? 'nothing'}`;
  const shown = tidy(title);
  if (/not found|error|something went wrong/i.test(shown) && shown !== expected)
    return `the site shows an error page, "${shown}"`;
  if (expected !== null && shown !== expected && !isCutShort(shown, expected))
    return `the page is "${shown}", wanted "${expected}"`;
  return shown.includes('Long Live') ? null : `"${shown}" is not a page of Long Live`;
}

/** The picture behind a Next image address. */
export function originalImageUrl(src) {
  try {
    const url = new URL(src, 'https://www.longlivets.com');
    return url.pathname === '/_next/image'
      ? new URL(url.searchParams.get('url'), url).href
      : url.href;
  } catch {
    return src;
  }
}

/** The message for a photo that stayed dead: it names the photo, and the story when the scene is about one. */
export const deadPhoto = (src, { lost, item } = {}) =>
  `photo did not load${item ? ` in ${item}` : ''}: ${originalImageUrl(src)}${lost?.has(src) ? ` (${lost.get(src)})` : ''}`;

/** Runs in the page: null when the picture under `selector` nearest the middle of the screen has real pixels, else why not, or the `src` of the dead one. */
export function photoFault(selector) {
  const away = (img) => {
    const box = img.getBoundingClientRect();
    return Math.abs(box.top + box.height / 2 - innerHeight / 2);
  };
  const [photo] = [...document.querySelectorAll(selector)]
    .filter((img) => {
      const box = img.getBoundingClientRect();
      return box.width > 40 && box.height > 40 && getComputedStyle(img).visibility !== 'hidden';
    })
    .sort((a, b) => away(a) - away(b));
  if (!photo) return 'the story or era has no photo';
  return photo.complete && photo.naturalWidth >= 64 ? null : { src: photo.currentSrc || photo.src };
}

/** Runs in the page after a film that moves: null when it stopped at the era, or in the story, it set out for. */
export function arrivalFault({ era, heading }) {
  const flat = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
  if (heading !== undefined) {
    const open = flat(document.querySelector('[role="dialog"] h1')?.textContent);
    return open === flat(heading) ? null : `the film ended on "${open}", wanted "${flat(heading)}"`;
  }
  const box = document.getElementById(`ll-era-heading-${era}`)?.getBoundingClientRect();
  return box && box.bottom > 0 && box.top < innerHeight
    ? null
    : `the film did not end on the ${era} era`;
}
