// The site's own records: stories from the published content bundle, clues and
// trails from the lens data. `npm run sync:content` writes both locally; the
// same bundle is public on the site, which is how a render re-checks a story
// against what is live.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { patiently } from './limits.mjs';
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

const siteJson = (baseUrl, fetchImpl, wait) => async (name) => {
  const answer = await patiently(async () => {
    const response = await fetchImpl(new URL(`/content/${name}`, baseUrl), {
      signal: globalThis.AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const data = response.ok ? await response.json() : null;
    return {
      status: () => response.status,
      headers: () => ({ 'retry-after': response.headers?.get('retry-after') }),
      data,
    };
  }, wait);
  if (!answer.data)
    throw new Error(`the site's content bundle answered ${answer.status()} for ${name}`);
  return answer.data;
};

async function readPublished(readJson) {
  const { bundleVersion } = await readJson('current.json');
  if (!/^[0-9a-f]{64}$/.test(bundleVersion ?? ''))
    throw new Error('the content bundle has no version');
  const eras = await Promise.all(ERAS.map((era) => readJson(`${bundleVersion}/eras/${era}.json`)));
  const theories = await readJson(`${bundleVersion}/theories.json`);
  return {
    stories: new Map(eras.flatMap(({ items }) => items.map((item) => [item.id, item]))),
    theories: theories.flatMap((era) => era.theories),
  };
}

/** `{ stories, theories }` as the live site publishes them now. */
export const loadPublished = (baseUrl, { fetchImpl = globalThis.fetch, wait } = {}) =>
  readPublished(siteJson(baseUrl, fetchImpl, wait));

/** `{ stories, theories, clues, trails, dots, looks, chapters, eras }`: Maps by story id, clue id, trail name, Clue Web label, look name and "Blank Spaces" chapter id, and the theories and eras as lists. */
export async function loadArchive() {
  const published = await readPublished(localJson);
  const lens = await import('../../../packages/experience/src/lenses.generated.ts').catch((err) => {
    throw new Error('the lens data is not here: run "npm run sync:content" first', { cause: err });
  });
  const { ERAS: eras } = await import('../../../packages/experience/src/eras.ts');
  const dots = new Map(lens.EGG_NODES.map((dot) => [dot.id, dot]));
  return {
    ...published,
    clues: new Map(lens.CLUE_PAIRS.map((clue) => [clue.id, clue])),
    trails: new Map(
      lens.MOTIFS.map((motif) => [
        motif.label,
        lens.MOTIF_MEMBERSHIP[motif.id].map((dotId) => dots.get(dotId)),
      ]),
    ),
    looks: new Map(lens.RUNWAY_LOOKS.map((look) => [look.name, look])),
    dots: new Map(lens.EGG_NODES.map((dot) => [dot.label, dot])),
    chapters: new Map(
      [...lens.SINGLE_PERIODS, ...lens.RELATIONSHIPS].map((chapter) => [chapter.id, chapter]),
    ),
    eras,
  };
}
