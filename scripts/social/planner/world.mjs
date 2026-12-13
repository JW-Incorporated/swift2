// Everything a plan is worked out from, read once: the archive, the feed, what was posted.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPosts } from '../links/recent-use.mjs';
import { loadArchive } from '../studio/archive.mjs';
import { storyFault } from '../studio/standing.mjs';
import { politicalSource } from '../studio/topics.mjs';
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

/** Why the studio would refuse a story wherever it is shown, or null. One such story would sink every piece it is put in. */
/** Old quarrels: nothing an account that nobody reads first should stir up. The people anywhere in a record, the words where they are shown. */
const RIVALS = /\b(?:Kanye|Kardashian|Scooter|Borchetta|Calvin Harris|Damon Albarn)\b/i;
const QUARREL = /\b(?:feud\w*|beef|diss(?:es|ed|ing)?|backlash|controvers\w+|lawsuit|sue[sd]?|snub\w*|slam(?:s|med)|claps? back|masters|outrage|boycott\w*|fell out|falling out|friendship it ended)\b/i;
function quarrel({ title, summary, body }) {
  const hit = RIVALS.exec([title, summary, body].flat().join(' ')) ?? QUARREL.exec(`${title} ${summary}`);
  return hit && `stirs an old quarrel: "${hit[0]}"`;
}

export const refused = (record, { page = false } = {}) =>
  storyFault(record, { wholePage: page }) ?? quarrel(record) ?? (politicalSource(record.sources ?? []) ? 'is filed under politics' : null);

export async function loadWorld({ live, now, cacheDir }) {
  const archive = await loadArchive();
  const material = await loadMaterial({ live });
  for (const story of material.vault) {
    const record = archive.stories.get(story.id);
    story.hold ??= refused(record);
    // Fit to be named, but its own page is not fit to be filmed.
    story.pageHold = refused(record, { page: true });
  }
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
