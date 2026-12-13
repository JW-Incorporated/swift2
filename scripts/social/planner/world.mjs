// Everything a plan is worked out from, read once: the archive, the feed, what was posted.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPosts } from '../links/recent-use.mjs';
import { loadArchive } from '../studio/archive.mjs';
import { loadMaterial } from './material.mjs';
import { focusPoints, photoLook } from './photo-looks.mjs';
import { refused, refusedLive } from './topics.mjs';

export { refused };

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const FEED = 'https://www.longlivets.com/vault/live/tloas';
const TIMEOUT_MS = 20_000;

/** The live feed's items. Throws when it cannot be read; `newsOrNone` is for a run that goes on without. */
export async function readFeed(fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(FEED, { signal: globalThis.AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the live feed answered ${response.status}`);
  const { items } = await response.json();
  if (!Array.isArray(items)) throw new Error('the live feed has no items');
  return items;
}

/**
 * The feed's items, or `{ live: null }` with the reason. Only the round-up is made of news: a feed that is down
 * costs that one piece, which may still come the day after, and not the dates and clues.
 */
export async function newsOrNone(read = readFeed, log = console.log) {
  try {
    return { live: await read() };
  } catch (err) {
    log(`No round-up in this plan, the live feed cannot be read: ${err.message}`);
    return { live: null };
  }
}

/** `live` is null when the feed could not be read: the world then says `news: false`. */
export async function loadWorld({ live, now, cacheDir }) {
  const archive = await loadArchive();
  const material = await loadMaterial({ live: live ?? [] });
  for (const story of material.vault) {
    const record = archive.stories.get(story.id);
    story.hold ??= refused(record);
    // Fit to be named, but its own page is not fit to be filmed.
    story.pageHold = refused(record, { page: true });
  }
  // The studio never sees a live item, so nothing but this keeps a sad or an angry one out.
  const sourcesOf = new Map((live ?? []).map(({ id, sources }) => [id, sources]));
  for (const story of material.live) story.hold ??= refusedLive(story, sourcesOf.get(story.id));
  const looks = new Map();
  const focus = focusPoints(archive.stories.values());
  const lookFor = async (url) => {
    const look = await photoLook(url, { cacheDir });
    // Without a focal point a photo is shown whole, as a print, and never up close.
    return look && { ...look, focus: focus.get(url) ?? [0.5, 0.35], close: focus.has(url) };
  };
  return {
    archive, material, news: live !== null,
    posts: readPosts(['posted', 'queue'].map((dir) => path.join(ROOT, 'social', dir)), now),
    lookFor: (url) => { if (!looks.has(url)) looks.set(url, lookFor(url)); return looks.get(url); },
  };
}
