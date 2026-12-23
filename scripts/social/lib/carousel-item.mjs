// What a carousel queue item is (docs/social/carousels.md): one PIECE of 5 to 8
// slides for several platforms, like a reel (lib/reel-item.mjs). Its slides are
// our own pictures in Git LFS; the item carries the hash and the words of every
// slide, and the approval signs all of it.
//
// Leaf module: lib/queue.mjs imports it for the signed payload, so nothing here
// may import the queue.
import { taggedCaptionLength } from './caption-links.mjs';
import { COUNT_KIND, DAY_MATH_SLIDES } from './day-math.mjs';
import { CAROUSEL_KIND, REEL_ID_RE, REEL_TIMINGS } from './reel-item.mjs';

export { CAROUSEL_KIND };
export const CAROUSEL_TARGETS = ['instagram', 'facebook'];
export const CAROUSEL_PREFIX = '/social/library/carousels/';
export const CAROUSEL_SIZE = { width: 1080, height: 1350 };
export const CAROUSEL_SLIDES = { min: 5, max: 8 };
const MAX_CAPTION = 2200;
const MAX_ALT = 1000;
/** The picture host and Meta take more; this keeps the repository small. */
const MAX_SLIDE_BYTES = 1_500_000;
/**
 * All pictures go to the owner in one Discord message. Discord documents 20 MiB per file and no limit for the whole
 * request (docs.discord.com/developers/reference, 2026-12-13). This stays under the 10 MiB that held until September 2026 too.
 */
export const MAX_CAROUSEL_BYTES = 8_000_000;

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const isText = (v) => typeof v === 'string' && v.trim() !== '';

export const isCarouselItem = (item) => item?.mediaKind === CAROUSEL_KIND;
export const slidePath = (pieceId, index) => `${CAROUSEL_PREFIX}${pieceId}/${index + 1}.jpg`;
/** The name of a slide's picture on the approval message: it holds part of the hash, as a reel's file name does. */
export const slidePictureName = (item, index) => `${item.pieceId}-${index + 1}-${item.slides[index].sha256.slice(0, 12)}.jpg`;
export const factSlides = (item) => item.slides.filter((s) => s.kind === 'fact');

export function carouselSignedFields(item) {
  return {
    pieceId: item?.pieceId,
    targets: item?.targets,
    timing: item?.timing,
    expiresAt: item?.expiresAt ?? null,
    slides: item?.slides,
    sources: item?.sources,
    claims: item?.claims ?? null,
  };
}

/** Every word on the slides, in order. */
export const slideLines = (item) => item.slides.map((s, i) => `${i + 1}. ${[s.kicker, s.title, s.note].filter(Boolean).join(' | ')}`);

/** Shape findings; `[]` when it is sound. Whether the words are true is lib/carousel-facts.mjs. */
export function validateCarouselItem(item, { file } = {}) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return ['not a JSON object'];
  const findings = [];
  const need = (ok, message) => ok || findings.push(message);
  const id = item.pieceId;

  // The prefix keeps its record names apart from every reel's.
  need(typeof id === 'string' && REEL_ID_RE.test(id) && id.startsWith('carousel-') && id.length <= 80, 'pieceId: required, "carousel-" and then lower-case words joined by single hyphens, 80 characters at most.');
  if (file) need(file === `${id}.json`, `pieceId: the queue file must be named ${id}.json, so that one piece can never be queued twice.`);
  need(
    Array.isArray(item.targets) && item.targets.length > 0 && new Set(item.targets).size === item.targets.length && item.targets.every((t) => CAROUSEL_TARGETS.includes(t)),
    `targets: required, a list without repeats out of ${CAROUSEL_TARGETS.join(', ')}.`,
  );
  for (const field of ['platform', 'extraSlot', 'reelId', 'video']) need(item[field] === undefined, `${field}: does not belong on a carousel.`);
  need(isText(item.body) && taggedCaptionLength(item.body, CAROUSEL_TARGETS) <= MAX_CAPTION, `body: the caption is required, at most ${MAX_CAPTION} characters once its links carry the outlet tag.`);
  need(ISO_INSTANT.test(item.scheduledAt ?? '') && !Number.isNaN(Date.parse(item.scheduledAt)), 'scheduledAt: required, an ISO-8601 instant with a timezone: the first moment it may go out.');
  need(REEL_TIMINGS.includes(item.timing), `timing: required, one of ${REEL_TIMINGS.join(', ')}.`);
  if (item.timing === 'dated' || item.expiresAt !== undefined) {
    need(ISO_INSTANT.test(item.expiresAt ?? '') && Date.parse(item.expiresAt) > Date.parse(item.scheduledAt), 'expiresAt: an ISO-8601 instant after scheduledAt; required for a dated piece, which is never posted late.');
  }
  const slides = Array.isArray(item.slides) ? item.slides : [];
  const count = slides.length;
  // A Day Math piece (lib/day-math.mjs) ends on its count, right before the last slide, and may be one slide shorter.
  const counted = slides[count - 2]?.kind === COUNT_KIND;
  const least = counted ? DAY_MATH_SLIDES.min : CAROUSEL_SLIDES.min;
  need(count >= least && count <= CAROUSEL_SLIDES.max, `slides: ${least} to ${CAROUSEL_SLIDES.max} are required.`);
  need(
    slides.every((s, i) => s !== null && typeof s === 'object' && s.kind === (i === 0 ? 'cover' : i === count - 1 ? 'end' : counted && i === count - 2 ? COUNT_KIND : 'fact') && isText(s.title) && isText(s.eraId)
      && /^[0-9a-f]{64}$/.test(s.sha256 ?? '') && Number.isInteger(s.bytes) && s.bytes > 0 && s.bytes <= MAX_SLIDE_BYTES && (s.note === undefined || isText(s.note))),
    `slides: the first is a "cover", the last an "end", the rest "fact", but for one "count" right before the end; each needs title, eraId, sha256 and bytes (at most ${MAX_SLIDE_BYTES}).`,
  );
  if (counted) need(Number.isInteger(slides[count - 2].days) && slides[count - 2].days > 0 && ['kicker', 'note', 'from', 'to'].every((key) => isText(slides[count - 2][key])), 'slides: a "count" needs days, kicker, note, from and to.');
  need(slides.reduce((sum, s) => sum + (s?.bytes ?? 0), 0) <= MAX_CAROUSEL_BYTES, `slides: all pictures together are at most ${MAX_CAROUSEL_BYTES} bytes, so that they fit in one message to the owner. Save them smaller.`);
  need(new Set(slides.map((s) => s?.sha256)).size === count, 'slides: the same picture is there twice.');
  const listed = (v, ok) => Array.isArray(v) && v.length === count && v.every(ok);
  need(listed(item.media, (m, i) => m === slidePath(id, i)), `media: exactly one file per slide, in order: ${slidePath(id, 0)} and so on.`);
  need(listed(item.altText, (t) => isText(t) && t.length <= MAX_ALT), `altText: one text per slide, at most ${MAX_ALT} characters.`);
  const stories = slides.filter((s) => s?.kind === 'fact').map((s) => s.story);
  need(stories.every(isText) && new Set(stories).size === stories.length, 'slides: every fact slide names a story of its own.');
  need(Array.isArray(item.sources) && JSON.stringify(item.sources) === JSON.stringify(stories), 'sources: the story ids of the fact slides, in order.');
  need(item.claims === undefined || (Array.isArray(item.claims) && item.claims.every((c) => isText(c?.word) && Array.isArray(c.quotes) && c.quotes.every(isText))), 'claims: a list of { word, quotes }, one quote per fact slide.');
  for (const field of ['campaign', 'why', 'title']) need(item[field] === undefined || isText(item[field]), `${field}: must be a non-empty string when present.`);
  return findings;
}
