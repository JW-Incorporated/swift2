// The refused-outlet gate for the seed: a gossip tabloid is never a source
// (owner rule; docs/decisions.md 2026-12-12). validate-content.mjs calls this
// for every row, so a refused outlet cannot come back as a row's link, one of
// its sources, a rumour's reporter or a photo credit.
//
// The outlets themselves are NOT listed here. The one list is
// packages/shared/src/refused-outlets.ts, shared with the news worker; this
// file only says where in a seed row to look.
import {
  creditsRefusedOutlet,
  isRefusedCreditLine,
  isRefusedOutletName,
  isRefusedUrl,
} from '../../packages/shared/src/refused-outlets.ts';

const RULE =
  'a gossip tabloid is never a source (docs/decisions.md 2026-12-12; the list is packages/shared/src/refused-outlets.ts)';

/**
 * A label that is, or credits, a refused outlet: "TMZ", "Us Weekly (via AOL)",
 * "Page Six / Yahoo Entertainment", "Getty Images, via Us Weekly". An outlet
 * carried by another site is still that outlet.
 */
export const namesRefusedOutlet = (label) =>
  typeof label === 'string' && (isRefusedOutletName(label) || creditsRefusedOutlet(label));

const refusedLink = (url) => typeof url === 'string' && isRefusedUrl(url);
const restsOn = (text) => typeof text === 'string' && creditsRefusedOutlet(text);

/** Why one source entry is refused, or null. A moment's source keeps its link in `url`; every other record type uses `source_url`. */
export function refusedSourceReason(source, urlField = 'url') {
  if (refusedLink(source?.[urlField])) return `links a refused outlet (${source[urlField]})`;
  for (const field of ['outlet', 'publisher'])
    if (namesRefusedOutlet(source?.[field]))
      return `names a refused outlet (${field} "${source[field]}")`;
  return null;
}

/**
 * Every way a moment row uses a refused outlet as a source, as messages for
 * validate-content.mjs. Photos are separate (`refusedPhotos`): they are read in
 * every seed file and have an exception list.
 */
export function refusedOutletFindings(item) {
  const found = [];
  if (refusedLink(item?.sourceUrl))
    found.push(
      `sourceUrl links a refused outlet (${item.sourceUrl}): ${RULE}. Point it at an established outlet that carries the story`,
    );

  const sources = item?.moment?.sources;
  for (const [i, source] of (Array.isArray(sources) ? sources : []).entries()) {
    const reason = refusedSourceReason(source);
    if (reason)
      found.push(
        `sources[${i}] ${reason}: ${RULE}. Cite an established outlet, or drop what only this one carries`,
      );
  }

  const rumors = item?.moment?.rumors ?? item?.rumors;
  for (const [i, rumor] of (Array.isArray(rumors) ? rumors : []).entries()) {
    const at = `rumors[${i}]`;
    const fix = `${RULE}. Keep a rumour only when an established outlet reports the same claim, and name that outlet`;
    if (namesRefusedOutlet(rumor?.reportedBy))
      found.push(`${at} reportedBy "${rumor.reportedBy}" is a refused outlet: ${fix}`);
    if (refusedLink(rumor?.url))
      found.push(`${at} url links a refused outlet (${rumor.url}): ${fix}`);
    for (const field of ['claim', 'note'])
      if (restsOn(rumor?.[field]))
        found.push(`${at} ${field} rests on a refused outlet's word: ${fix}`);
    const resolution = rumor?.resolution;
    if (namesRefusedOutlet(resolution?.outlet))
      found.push(`${at} resolution.outlet "${resolution.outlet}" is a refused outlet: ${RULE}`);
    if (refusedLink(resolution?.url))
      found.push(`${at} resolution.url links a refused outlet (${resolution.url}): ${RULE}`);
    if (restsOn(resolution?.note))
      found.push(`${at} resolution.note rests on a refused outlet's word: ${RULE}`);
  }
  return found;
}

// Photos taken from a refused outlet that the site still shows, by exact image
// address, so another photo can never take a listed one's place. Empty since
// 2026-12-13, when the owner had them replaced (docs/decisions.md).
//   * NEVER add a line to make a build pass: use another photo.
//   * A line whose photo is gone must be REMOVED: validate-content.mjs errors
//     on a stale line, so the list only shrinks.
/** @type {ReadonlySet<string>} */
export const REFUSED_PHOTO_LEGACY = new Set([]);

const decoded = (url) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

/**
 * True for an image a refused outlet hosts or supplied: on its own server, behind
 * a resizing proxy that carries its address, or on Yahoo's CDN, which files each
 * supplier's pictures under that supplier's name ("media.zenfs.com/en/us_magazine_896/...").
 */
export function isRefusedImageUrl(url) {
  if (typeof url !== 'string') return false;
  const text = decoded(url);
  if (refusedLink(url) || (text.match(/https?:\/\/[^\s]+?(?=https?:\/\/|$)/g) ?? []).some(refusedLink)) return true;
  const supplier = /\bzenfs\.com\/[a-z-]+\/([a-z0-9_.-]+)\//i.exec(text)?.[1];
  return supplier !== undefined && isRefusedCreditLine(supplier.replace(/[_.-]+/g, ' '));
}

const IMAGE_FIELDS = ['thumbnailUrl', 'imageUrl', 'image', 'photoUrl', 'src', 'poster', 'posterUrl'];
const PHOTO_FIELDS = ['credit', 'caption', 'kind', 'focalPoint', 'alt'];
const PHOTO_LISTS = /^(?:photos?|images?|gallery|hero)$/i;
const addressOf = (photo) => photo.url ?? IMAGE_FIELDS.map((field) => photo[field]).find(Boolean);

/**
 * Every photo in a seed module that a refused outlet hosts, supplied or is
 * credited for: `[{ at, url, reason }]`. A photo is an entry of a photo list, any
 * object with one of PHOTO_FIELDS, and any address in IMAGE_FIELDS.
 */
export function refusedPhotos(exported) {
  const found = [];
  const seen = new Set();
  const walk = (value, at, listed) => {
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    const here = value.slug ?? value.id ?? at;
    const isPhoto = listed || PHOTO_FIELDS.some((field) => field in value);
    if (isRefusedCreditLine(value.credit))
      found.push({ at: here, url: addressOf(value), reason: `photo credit "${value.credit}" names a refused outlet` });
    else if (isPhoto && isRefusedImageUrl(value.url))
      found.push({ at: here, url: value.url, reason: `photo is a refused outlet's (${value.url})` });
    for (const field of IMAGE_FIELDS)
      if (isRefusedImageUrl(value[field]))
        found.push({ at: here, url: value[field], reason: `${field} is a refused outlet's picture (${value[field]})` });
    for (const [key, child] of Object.entries(value)) {
      if (listed && isRefusedImageUrl(child) && Array.isArray(value))
        found.push({ at: here, url: child, reason: `photo is a refused outlet's (${child})` });
      walk(child, here, PHOTO_LISTS.test(key) || (listed && Array.isArray(value)));
    }
  };
  for (const [name, value] of Object.entries(exported)) walk(value, name, false);
  return found;
}

export const refusedPhotoMessage = ({ at, reason }) =>
  `${at}: ${reason}: a gossip tabloid is never a photo source (docs/decisions.md 2026-12-13). Use the same event's photo from an established outlet, or a stand-in with kind: 'reference'`;

// The seed folders whose files are not vault rows: the lenses (clue pairs,
// relationships and the rest), Clownbot's lore, and the staged candidates.
const CITING_FOLDERS = /^(?:lenses|clownbot-lore|candidates)\//;
export const isCitingSeedFile = (file) => CITING_FOLDERS.test(file);

/** The "// Sources: ..." comment blocks of a file: relationships.mjs has no sources field and cites there. */
const sourceComments = (text) =>
  (text.match(/(?:^[ \t]*\/\/.*(?:\r?\n|$))+/gm) ?? [])
    .map((block) => block.replace(/^[ \t]*\/\/ ?/gm, '').trim())
    .filter((block) => /^Sources?:/i.test(block));

/**
 * Every use of a refused outlet in one of those files: any link (comments
 * included), and any exported text or "Sources:" comment that names one as a
 * source. Returns the messages. `exported` is the imported module, `text` the
 * file as written, `photos` the excepted photo addresses.
 */
export function refusedCitingFindings(exported, text, photos = REFUSED_PHOTO_LEGACY) {
  const links = new Set();
  const found = [];
  const seen = new Set();
  const addLink = (url) => {
    if (!photos.has(url)) links.add(url);
  };

  const walk = (value, at) => {
    if (typeof value === 'string') {
      if (!/\s/.test(value) && refusedLink(value)) addLink(value);
      else if (namesRefusedOutlet(value)) found.push(`${at} rests on a refused outlet ("${value}"): ${RULE}`);
      return;
    }
    if (value === null || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    for (const [key, child] of Object.entries(value))
      if (!(key === 'credit' && photos.has(value.url)))
        walk(child, `${at}.${value.id ?? value.slug ?? ''}${value.id ?? value.slug ? '.' : ''}${key}`);
  };
  for (const [name, value] of Object.entries(exported)) walk(value, name);

  for (const [url] of text.matchAll(/https?:\/\/[^\s'"`<>)]+/g)) if (refusedLink(url)) addLink(url);
  for (const comment of sourceComments(text))
    if (restsOn(comment.replace(/https?:\/\/\S+/g, '')))
      found.push(`the comment "${comment.slice(0, 80)}..." cites a refused outlet: ${RULE}`);

  return [...[...links].map((url) => `links a refused outlet (${url}): ${RULE}`), ...found];
}
