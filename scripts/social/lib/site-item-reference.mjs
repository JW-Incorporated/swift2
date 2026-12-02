// Resolves the `?item=<id>` a caption links to into the site's own public text for
// that item, so the social judge can check a caption detail against the page the
// caption sends people to. Offline and deterministic: it reads the authored seed
// modules (supabase/seed/content/<era>.mjs) and derives ids with the same
// momentIds() the content sync and new-on-site use, so no built content-vault
// (and no network, no DB) is needed under plain node. Never throws: any failure
// is "no reference" and the judge behaves as it did before.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SLUG_TO_ERA_ID } from '../../lib/longlive-sync-shared.mjs';
import { momentIds } from '../../lib/moment-ids.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CONTENT_DIR = 'supabase/seed/content';
const ITEM_PARAM = /[?&]item=([A-Za-z0-9][A-Za-z0-9._-]*)/;

/** The first `?item=` id in a caption body, or null. */
export function itemIdFromBody(body) {
  return ITEM_PARAM.exec(String(body ?? ''))?.[1] ?? null;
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

/** Era files whose id prefix could own `id` (`vault-<eraId>-…`); the era id is the file slug unless SLUG_TO_ERA_ID renames it. */
function candidateFiles(root, id) {
  const dir = path.join(root, CONTENT_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
    .filter((f) => {
      const slug = f.slice(0, -'.mjs'.length);
      return id.startsWith(`vault-${SLUG_TO_ERA_ID[slug] ?? slug}-`);
    });
}

/**
 * The site's own text for a `vault-…` item id, or '' when the id is not a seed
 * moment (live-news ids, unknown ids) or anything fails to load.
 */
export async function siteItemText(id, { root = ROOT } = {}) {
  if (typeof id !== 'string' || !id.startsWith('vault-')) return '';
  try {
    for (const file of candidateFiles(root, id)) {
      const mod = (await import(pathToFileURL(path.join(root, CONTENT_DIR, file)).href)).default;
      const items = mod?.items ?? [];
      const ids = momentIds(mod?.eraSlug ?? file.slice(0, -'.mjs'.length), items);
      const at = ids.indexOf(id);
      if (at !== -1) return itemText(items[at]);
    }
  } catch {
    return '';
  }
  return '';
}

/** Default judge lookup: the caption body in, the linked item's text (or '') out. */
export async function siteItemTextForBody(body, options) {
  const id = itemIdFromBody(body);
  return id ? siteItemText(id, options) : '';
}
