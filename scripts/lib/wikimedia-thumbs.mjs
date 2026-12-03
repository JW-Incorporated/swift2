// Pure helpers for Wikimedia Commons image URLs (no network, no fs).
//
// Wikimedia throttles hot-linked full-size originals (HTTP 429 "please use
// thumbnail images", ERR_BLOCKED_BY_ORB in browsers) and only serves a fixed
// set of thumbnail widths (anything else is a 400). Seed content must
// therefore hot-link a /thumb/ URL at a standard width, taken verbatim from
// the Commons API (scripts/content/wikimedia-thumbs.mjs) — never hand-built.

import { URLSearchParams } from 'node:url';

export const THUMB_TARGET_WIDTH = 1280;

// Thumbnail widths an original is converted to: the first one strictly below its width.
export const THUMB_WIDTH_LADDER = [1920, 1280, 960, 500, 330, 250];

// Widths upload.wikimedia.org still serves for thumbnails.
export const STANDARD_THUMB_WIDTHS = new Set([20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840]);

const URL_RE = /https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/[^"'`\s<>\\]+/g;

/**
 * Classify one upload.wikimedia.org Commons URL.
 * Returns { url, kind: 'original'|'thumb', fileSegment, width? } or null.
 */
export function parseCommonsUrl(url) {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)(?:\/(?:lossy-)?(?:page\d+-)?(\d+)px-[^/?#]+)?(?:\?[^#]*)?$/.exec(url);
  if (!m) return null;
  if (m[1]) {
    if (m[3] === undefined) return null;
    return { url, kind: 'thumb', fileSegment: m[2], width: Number(m[3]) };
  }
  if (m[3] !== undefined) return null;
  return { url, kind: 'original', fileSegment: m[2] };
}

/** Every Commons image URL in a text, in order, as parsed records. */
export function findCommonsUrls(text) {
  const out = [];
  for (const raw of text.match(URL_RE) ?? []) {
    const parsed = parseCommonsUrl(raw);
    if (parsed) out.push(parsed);
  }
  return out;
}

/** URL path segment -> Commons file title (without the "File:" prefix). */
export function titleFromSegment(segment) {
  return decodeURIComponent(segment).replace(/_/g, ' ');
}

/** The API normalises titles (underscores to spaces, first letter upper). */
export function normalizeTitle(title) {
  const t = title.replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Group titles into batches of at most `size` (Commons API cap is 50). */
export function batch(items, size = 50) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function apiUrlForTitles(titles, width = THUMB_TARGET_WIDTH) {
  const p = new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'imageinfo',
    iiprop: 'url|size|mime',
    iiurlwidth: String(width),
    titles: titles.map((t) => `File:${t}`).join('|'),
  });
  return `https://commons.wikimedia.org/w/api.php?${p.toString()}`;
}

/**
 * Fold API responses into Map<normalizedTitle, info|null>. null = missing.
 * info: { url, thumburl, width, height, mime }.
 */
export function indexApiResponse(json, requestedTitles) {
  const q = json?.query ?? {};
  const toNorm = new Map();
  for (const n of q.normalized ?? []) toNorm.set(n.from, n.to);
  const byTitle = new Map();
  for (const page of Object.values(q.pages ?? {})) {
    const info = page.imageinfo?.[0];
    byTitle.set(
      page.title,
      page.missing !== undefined || !info
        ? null
        : { url: info.url, thumburl: info.thumburl, width: info.width, height: info.height, mime: info.mime },
    );
  }
  const result = new Map();
  for (const t of requestedTitles) {
    const full = `File:${t}`;
    const key = toNorm.get(full) ?? full;
    result.set(t, byTitle.has(key) ? byTitle.get(key) : null);
  }
  return result;
}

/**
 * The API now reports thumburl on thumb.wikimedia.org with utm_* tracking
 * params. The site's image host allowlist is upload.wikimedia.org, which
 * serves the identical path, so keep the API's path and drop host + query.
 */
export function canonicalCommonsUrl(url) {
  const u = new URL(url);
  if (u.hostname === 'thumb.wikimedia.org') u.hostname = 'upload.wikimedia.org';
  u.search = '';
  return u.href;
}

/**
 * Thumbnail width to use for an original `width` px wide, or null to leave the
 * original. Wider than 1280 -> 1280; otherwise the largest ladder width
 * strictly below the original's. Originals at or under the smallest ladder
 * width, and non-photos (anything but jpeg/png at 1280px or narrower), stay.
 */
export function pickThumbWidth(width, mime) {
  if (!Number.isFinite(width)) return null;
  if (width > THUMB_TARGET_WIDTH) return THUMB_TARGET_WIDTH;
  if (!/^image\/(jpeg|png)$/.test(mime ?? '')) return null;
  return THUMB_WIDTH_LADDER.find((w) => w < width) ?? null;
}

/** /thumb/<a>/<ab>/<File>/<W>px-<File> form of an original's URL. */
export function thumbUrlForWidth(originalUrl, width) {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/?#]+)/.exec(originalUrl);
  return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}` : null;
}

/**
 * Decide what to do with one parsed URL given its API info.
 * Returns { action: 'keep'|'replace'|'known-small'|'missing', to? }.
 */
export function planUrl(parsed, info) {
  if (!info) return { action: 'missing' };
  const vector = /svg/.test(info.mime ?? '');
  const target = pickThumbWidth(info.width, info.mime);
  const thumbTo =
    target === THUMB_TARGET_WIDTH && info.thumburl
      ? canonicalCommonsUrl(info.thumburl)
      : target && thumbUrlForWidth(canonicalCommonsUrl(info.url), target);
  if (parsed.kind === 'original') {
    if (thumbTo) return { action: 'replace', to: thumbTo };
    return { action: 'known-small', to: canonicalCommonsUrl(parsed.url) };
  }
  if (!STANDARD_THUMB_WIDTHS.has(parsed.width)) {
    return thumbTo ? { action: 'replace', to: thumbTo } : { action: 'known-small', to: canonicalCommonsUrl(info.url) };
  }
  if (!vector && parsed.width > info.width) {
    return thumbTo ? { action: 'replace', to: thumbTo } : { action: 'known-small', to: canonicalCommonsUrl(info.url) };
  }
  return { action: 'keep' };
}

/** Exact-string replacement of whole URLs; returns the new text. */
export function applyReplacements(text, replacements) {
  return text.replace(URL_RE, (u) => replacements.get(u) ?? u);
}

/** Offline problems with a URL, independent of any allowlist. */
export function badThumbWidth(parsed) {
  return parsed.kind === 'thumb' && !STANDARD_THUMB_WIDTHS.has(parsed.width);
}
