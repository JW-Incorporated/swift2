// Everything a plan is worked out from, read once: the archive, the feed, what was posted.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPosts } from '../links/recent-use.mjs';
import { loadArchive } from '../studio/archive.mjs';
import { unsettled } from '../studio/standing.mjs';
import { loadMaterial } from './material.mjs';
import { focusPoints, photoLook } from './photo-looks.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const FEED = 'https://www.longlivets.com/vault/live/tloas';
const TIMEOUT_MS = 20_000;

/** The live feed's items. A plan without it would miss the week's news without saying so, so it throws. */
export async function readFeed(fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(FEED, { signal: globalThis.AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the live feed answered ${response.status}`);
  const { items } = await response.json();
  if (!Array.isArray(items)) throw new Error('the live feed has no items');
  return items;
}

export async function loadWorld({ live, now, cacheDir }) {
  const archive = await loadArchive();
  const material = await loadMaterial({ live });
  // The studio refuses a story whose record does not show it is settled; a plan should not offer it.
  for (const story of material.vault) story.hold ??= unsettled(archive.stories.get(story.id), { wholePage: true });
  const looks = new Map();
  const focus = focusPoints(archive.stories.values());
  const lookFor = async (url) => {
    const look = await photoLook(url, { cacheDir });
    // Without a focal point a photo is shown whole, as a print, and never up close.
    return look && { ...look, focus: focus.get(url) ?? [0.5, 0.35], close: focus.has(url) };
  };
  return {
    archive, material,
    posts: readPosts(['posted', 'queue'].map((dir) => path.join(ROOT, 'social', dir)), now),
    lookFor: (url) => { if (!looks.has(url)) looks.set(url, lookFor(url)); return looks.get(url); },
  };
}
