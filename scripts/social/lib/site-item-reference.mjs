// Resolves the item a caption links to into the site's own public text for that
// item, so the social judge can check a caption detail against the page the
// caption sends people to. A link names its item as `?item=<name>` or
// `/story/<name>`, and a name is an id, a slug or a name the story used to go by
// (supabase/seed/story-ledger.mjs), looked up in the reader's own order
// (scripts/lib/seed-moments.mjs). Offline and deterministic: it reads the
// authored seed, so no built content-vault (and no network, no DB) is needed
// under plain node. Never throws: any failure is "no reference" and the judge
// behaves as it did before.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTree, resolver } from '../../lib/seed-moments.mjs';
import { eraIdOf } from '../../lib/story-slug.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NAME = '([A-Za-z0-9][A-Za-z0-9._-]*)';
const ITEM_PARAM = new RegExp(`[?&]item=${NAME}`);
const STORY_PATH = new RegExp(`/story/${NAME}`);
/** Live news items go by a database uuid; the seed does not hold them. */
const LIVE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The name of the item a caption body links to (`?item=` first, then `/story/`), or null. */
export function itemIdFromBody(body) {
  const text = String(body ?? '');
  return ITEM_PARAM.exec(text)?.[1] ?? STORY_PATH.exec(text)?.[1] ?? null;
}

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

/** Plain-text rendering of one seed item: headline facts first, long context last so a cap trims the tail. */
export function itemText(item) {
  const moment = item?.moment ?? {};
  const date = [item?.year, item?.month, item?.day].filter((n) => Number.isInteger(n)).map((n) => String(n).padStart(2, '0')).join('-');
  const video = item?.video ?? moment.video;
  const post = item?.socialPost ?? moment.socialPost;
  const lines = [
    clean(item?.title) && `Title: ${clean(item.title)}`,
    date && `Date: ${date}`,
    clean(item?.snippet) && `Summary: ${clean(item.snippet)}`,
    ...(Array.isArray(moment.photos) ? moment.photos : []).map((p) => clean(p?.caption) && `Photo caption: ${clean(p.caption)}`),
    clean(video?.title) && `Video: ${clean(video.title)}`,
    clean(post?.label) && `Post: ${clean(post.label)}`,
    clean(moment.context) && `Context: ${clean(moment.context)}`,
  ];
  return lines.filter(Boolean).join('\n');
}

const trees = new Map();
/** The seed's names under `root`, loaded once per process. */
function namesUnder(root) {
  const seedRoot = path.join(root, 'supabase', 'seed');
  if (!trees.has(seedRoot)) {
    trees.set(seedRoot, loadTree(seedRoot).then((tree) => resolver(tree.moments, tree.ledger)));
  }
  return trees.get(seedRoot);
}

/**
 * What a caption's link leads to: `{ name, status, text }`. `status` is
 * `none` (no link), `found` (a seed moment; `text` is its public text),
 * `live` (a live-news uuid, which the seed cannot check) or `unknown` (a
 * name that opens nothing on the site).
 */
export async function siteItemReference(body, { root = ROOT } = {}) {
  const name = itemIdFromBody(body);
  if (!name) return { name: null, status: 'none', text: '' };
  if (LIVE_ID.test(name)) return { name, status: 'live', text: '' };
  try {
    const moment = (await namesUnder(root)).resolve(name);
    return moment ? { name, status: 'found', text: itemText(moment.item) } : { name, status: 'unknown', text: '' };
  } catch {
    return { name, status: 'unknown', text: '' };
  }
}

/**
 * The site's own text for an item name (id, slug or alias), or '' when the
 * name is not a seed moment (live-news ids, unknown names) or anything fails
 * to load.
 */
export async function siteItemText(name, options) {
  if (typeof name !== 'string' || !name) return '';
  return (await siteItemReference(`?item=${name}`, options)).text;
}

/** Default judge lookup: the caption body in, the linked item's text (or '') out. */
export async function siteItemTextForBody(body, options) {
  return (await siteItemReference(body, options)).text;
}

/** Story pages live on the canonical host (docs/specs/2026-12-12-findable-pages.md §3.1). */
export const STORY_ORIGIN = 'https://www.longlivets.com';

/**
 * Every `?item=<name>` link in a caption whose name is a site story, paired
 * with that story's own page: `[{ name, page }]`. A live-news uuid and a name
 * that opens nothing have no page and are left out. A covered story's address
 * still answers: the site sends it on to the story that covers it.
 */
export async function storyPagesForItemLinks(body, { root = ROOT } = {}) {
  const names = [...new Set([...String(body ?? '').matchAll(new RegExp(ITEM_PARAM.source, 'g'))].map((m) => m[1]))];
  const out = [];
  for (const name of names) {
    const page = await storyPageOf(name, { root });
    if (page) out.push({ name, page });
  }
  return out;
}

/** The own page of the site story an id, slug or alias names, or null: a live-news uuid, a name that opens nothing, no seed. */
export async function storyPageOf(name, { root = ROOT } = {}) {
  if (typeof name !== 'string' || !name || LIVE_ID.test(name)) return null;
  try {
    const moment = (await namesUnder(root)).resolve(name);
    return moment?.slug ? `${STORY_ORIGIN}/story/${moment.slug}` : null;
  } catch {
    // No seed, no page to point at: the reference stays silent, as above.
    return null;
  }
}

let eraIds;
/** The ids of the era pages (apps/web/app/era/[eraId], one per era), from the seed so plain node can read them; none when it is not there. */
const eraIdsOf = () => (eraIds ??= import('../../../supabase/seed/eras-data.mjs').then(({ eras }) => new Set(eras.map((era) => eraIdOf(era.slug))), () => new Set()));
const ERA_PARAM = /[?&]era=([A-Za-z0-9-]+)/g;

/** An era's own page, the address search engines index, or null for an id that is no era. */
export const eraPageOf = async (id) => ((await eraIdsOf()).has(id) ? `${STORY_ORIGIN}/era/${id}` : null);

/** Every `?era=<id>` link in a caption whose id is an era, paired with that era's own page: `[{ id, page }]`, each era once. */
export async function eraPagesForEraLinks(body) {
  const ids = [...new Set([...String(body ?? '').matchAll(ERA_PARAM)].map((m) => m[1]))];
  const known = await eraIdsOf();
  return ids.filter((id) => known.has(id)).map((id) => ({ id, page: `${STORY_ORIGIN}/era/${id}` }));
}
