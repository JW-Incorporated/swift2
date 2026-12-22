// Loads the vault's moments and the story ledger from a seed tree, with the
// names every moment goes by: its id (scripts/lib/moment-ids.mjs) and its slug
// (scripts/lib/story-slug.mjs). `seedRoot` is a `supabase/seed` directory, the
// working tree's by default, so the same code can read a second copy of the
// seed taken from another commit (scripts/check-story-urls.mjs). `read` gives the
// default export of one file: by default it is imported, so its code runs here.
// A caller that does not trust the files passes data it got in another way.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { momentIds } from './moment-ids.mjs';
import { byEraThenStory, eraOfFile } from './story-files.mjs';
import { effectiveSlugs, eraIdOf } from './story-slug.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SEED_ROOT = path.join(ROOT, 'supabase', 'seed');
export const LEDGER_FILE = 'story-ledger.mjs';

const importDefault = async (file) => (await import(pathToFileURL(file).href)).default;

/**
 * The content seed files of a tree, each era's file followed by its story files
 * (scripts/lib/story-files.mjs): `[{ file, eraSlug, eraId, items }]`.
 */
export async function loadEraFiles(seedRoot = SEED_ROOT, read = importDefault) {
  const dir = path.join(seedRoot, 'content');
  const names = readdirSync(dir)
    .filter((name) => name.endsWith('.mjs') && !name.startsWith('_'))
    .sort(byEraThenStory);
  const files = [];
  for (const file of names) {
    const data = await read(path.join(dir, file));
    const eraSlug = data?.eraSlug ?? eraOfFile(file);
    files.push({ file, eraSlug, eraId: eraIdOf(eraSlug), items: data?.items ?? [] });
  }
  return files;
}

/** The story ledger of a seed tree: `{ aliases: { name: slug }, gone: { slug: { on, reason } } }`. */
export async function loadLedger(seedRoot = SEED_ROOT, read = importDefault) {
  const file = path.join(seedRoot, LEDGER_FILE);
  const data = existsSync(file) ? await read(file) : null;
  return { aliases: { ...(data?.aliases ?? {}) }, gone: { ...(data?.gone ?? {}) } };
}

/** Slugs of the video catalogue: a moment may not take one (spec §3.2). */
export async function loadVideoSlugs(seedRoot = SEED_ROOT, read = importDefault) {
  const dir = path.join(seedRoot, 'videos');
  if (!existsSync(dir)) return [];
  const slugs = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.mjs') && !n.startsWith('_'))) {
    const data = await read(path.join(dir, name));
    for (const video of data?.videos ?? [])
      if (typeof video?.slug === 'string') slugs.push(video.slug);
  }
  return slugs;
}

/**
 * Every moment of a seed tree with its names:
 * `[{ file, eraSlug, eraId, index, item, id, slug, explicit }]`. `slug` is the
 * effective slug; `explicit` says whether the row carries it itself.
 */
export function namedMoments(files, reserved = []) {
  const ids = files.map(({ eraSlug, items }) => momentIds(eraSlug, items));
  const slugs = effectiveSlugs(files, [...reserved, ...ids.flat()]);
  return files.flatMap(({ file, eraSlug, eraId, items }, f) =>
    items.map((item, index) => ({
      file,
      eraSlug,
      eraId,
      index,
      item,
      id: ids[f][index],
      slug: slugs[f][index],
      explicit: typeof item?.slug === 'string' && item.slug.length > 0,
    })),
  );
}

/** Every name a seed tree answers to, and what each resolves to. */
export function resolver(moments, ledger) {
  const bySlug = new Map(moments.map((m) => [m.slug, m]));
  const byId = new Map(moments.map((m) => [m.id, m]));
  return {
    bySlug,
    byId,
    /** The moment a name opens: an id first, then a slug, then an alias (the reader's order). */
    resolve(name) {
      return byId.get(name) ?? bySlug.get(name) ?? bySlug.get(ledger.aliases[name]) ?? null;
    },
    /** True when a name is accounted for: it opens a moment, or the ledger says it is gone. */
    known(name) {
      return Boolean(this.resolve(name)) || Object.hasOwn(ledger.gone, name);
    },
  };
}

/**
 * One seed tree, named and ready for the rules in story-ledger-rules.mjs:
 * `{ files, moments, ledger, videoSlugs, hasLedger }`. A slug the rule gives
 * never lands on a video's slug or a retired name.
 */
export async function loadTree(seedRoot = SEED_ROOT, read = importDefault) {
  const files = await loadEraFiles(seedRoot, read);
  const ledger = await loadLedger(seedRoot, read);
  const videoSlugs = await loadVideoSlugs(seedRoot, read);
  const reserved = [...videoSlugs, ...Object.keys(ledger.aliases), ...Object.keys(ledger.gone)];
  return {
    files,
    ledger,
    videoSlugs,
    hasLedger: existsSync(path.join(seedRoot, LEDGER_FILE)),
    moments: namedMoments(files, reserved),
  };
}

/**
 * What the site needs to know of each row's names, keyed `<file>#<index>`:
 * `{ slug, aliases }`. `aliases` are the ledger names that lead to the row,
 * without its own current id (which already opens it).
 */
export function storyNamesByRow({ moments, ledger }) {
  const out = new Map(
    moments.map((m) => [`${m.file}#${m.index}`, { id: m.id, slug: m.slug, aliases: [] }]),
  );
  const bySlug = new Map(moments.map((m) => [m.slug, out.get(`${m.file}#${m.index}`)]));
  for (const [name, target] of Object.entries(ledger.aliases)) {
    const row = bySlug.get(target);
    if (row && row.id !== name) row.aliases.push(name);
  }
  return out;
}
