// The site's own records: stories from the published content bundle, clues and
// trails from the lens data. `npm run sync:content` writes both locally; the
// same bundle is public on the site, which is how a render re-checks a story
// against what is live.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERAS } from './vocabulary.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const FETCH_TIMEOUT_MS = 20_000;

const localJson = async (name) => {
  try {
    return JSON.parse(await readFile(path.join(ROOT, 'apps/web/public/content', name), 'utf8'));
  } catch (err) {
    throw new Error(`the content bundle is not here (${name}): run "npm run sync:content" first`, {
      cause: err,
    });
  }
};

const siteJson = (baseUrl, fetchImpl) => async (name) => {
  const response = await fetchImpl(new URL(`/content/${name}`, baseUrl), {
    signal: globalThis.AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`the site's content bundle answered ${response.status} for ${name}`);
  return response.json();
};

async function readStories(readJson) {
  const { bundleVersion } = await readJson('current.json');
  if (!/^[0-9a-f]{64}$/.test(bundleVersion ?? ''))
    throw new Error('the content bundle has no version');
  const eras = await Promise.all(ERAS.map((era) => readJson(`${bundleVersion}/eras/${era}.json`)));
  return new Map(eras.flatMap(({ items }) => items.map((item) => [item.id, item])));
}

/** Stories as the live site publishes them now. */
export const loadLiveStories = (baseUrl, { fetchImpl = globalThis.fetch } = {}) =>
  readStories(siteJson(baseUrl, fetchImpl));

/** `{ stories, clues, trails, dots }`: Maps by story id, clue id, trail name and Clue Web label. */
export async function loadArchive() {
  const stories = await readStories(localJson);
  const lens = await import('../../../packages/experience/src/lenses.generated.ts').catch((err) => {
    throw new Error('the lens data is not here: run "npm run sync:content" first', { cause: err });
  });
  const dots = new Map(lens.EGG_NODES.map((dot) => [dot.id, dot]));
  return {
    stories,
    clues: new Map(lens.CLUE_PAIRS.map((clue) => [clue.id, clue])),
    trails: new Map(
      lens.MOTIFS.map((motif) => [
        motif.label,
        lens.MOTIF_MEMBERSHIP[motif.id].map((dotId) => dots.get(dotId)),
      ]),
    ),
    dots: new Map(lens.EGG_NODES.map((dot) => [dot.label, dot])),
  };
}
