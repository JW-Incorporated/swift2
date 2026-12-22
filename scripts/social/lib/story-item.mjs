// What a daily story is (docs/social/stories.md): ONE still for one UTC day, gone after 24
// hours. It is built like a carousel with a single slide, so the lane can send it.
// `body` holds the words of the still for the approval, the judge and the record; a story
// has no caption, so `body` is never sent.
//
// Leaf module, like lib/carousel-item.mjs.
import { STORY_KIND } from './reel-item.mjs';

export { STORY_KIND };
/**
 * Facebook stays off until the first live story has shown whether Instagram copies its
 * stories to the Page by itself. How to find out and turn it on: docs/social/stories.md.
 */
export const STORY_TARGETS = ['instagram'];
export const STORY_PREFIX = '/social/library/stories/';
export const STORY_SIZE = { width: 1080, height: 1920 };
/** The apps cover the top and the bottom with their own buttons: no words there. */
export const STORY_TEXT_AREA = { top: 250, bottom: 1920 - 250 };
export const STORY_LABELS = { day: 'On this day', pick: 'This or that' };
/** The line under a "This or that" question. Fixed; a `day` story's note is copied from its archive story instead. */
export const PICK_NOTE = 'Reply with your pick';
/**
 * Per kind, in UTC hours of its day: planned from, planned until, sent until (24 = midnight).
 * Earlier than 8 it is still the day before in America. "On this day" must not be shown
 * after 16:00 (late morning in New York), or its 24 hours show a stale date to most of the
 * next American day; "pick" has no date, so midnight is fine for it.
 */
export const STORY_HOURS = { day: [8, 12, 16], pick: [8, 20, 24] };
const MAX_BYTES = 1_500_000;
const HOUR_MS = 3_600_000;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const isText = (v) => typeof v === 'string' && v.trim() !== '';

export const isStoryItem = (item) => item?.mediaKind === STORY_KIND;
export const dayOf = (item) => new Date(item.scheduledAt).toISOString().slice(0, 10);
/** The moment after which a story of this kind never goes out. Every check reads it from the signed `expiresAt`. */
export const endOf = (day, kind) => new Date(Date.parse(`${day}T00:00:00Z`) + STORY_HOURS[kind][2] * HOUR_MS).toISOString();
export const isOver = (item, now) => now.getTime() >= Date.parse(item.expiresAt);
export const storyId = (day) => `story-${day}`;
export const storyPath = (id) => `${STORY_PREFIX}${id}.jpg`;
/** Joins texts to sentences; one that ends in ? or ! gets no full stop. */
export const sentences = (texts) => texts.filter(Boolean).join('. ').replace(/([?!])\./g, '$1');
export const storyWords = (s) => sentences([s.label, s.kicker, s.title, s.options?.join(' or '), s.note]);

/** Shape findings; `[]` when it is sound. Whether the words are true is lib/story-facts.mjs. */
export function validateStoryItem(item, { file } = {}) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return ['not a JSON object'];
  const findings = [];
  const need = (ok, message) => ok || findings.push(message);
  if (!ISO_INSTANT.test(item.scheduledAt ?? '') || Number.isNaN(Date.parse(item.scheduledAt))) return ['scheduledAt: required, an ISO-8601 instant with a timezone.'];
  const id = storyId(dayOf(item));
  // The day is the name, so a day has one story and one record per platform.
  need(item.pieceId === id, `pieceId: must be ${id}, after the UTC day it is for.`);
  if (file) need(file === `${id}.json`, `pieceId: the queue file must be named ${id}.json.`);
  need(Array.isArray(item.targets) && item.targets.length > 0 && new Set(item.targets).size === item.targets.length && item.targets.every((t) => STORY_TARGETS.includes(t)), `targets: required, a list without repeats out of ${STORY_TARGETS.join(', ')}.`);
  for (const field of ['platform', 'extraSlot', 'reelId', 'video', 'claims']) need(item[field] === undefined, `${field}: does not belong on a story.`);
  const slide = item.slides?.[0];
  if (!Array.isArray(item.slides) || item.slides.length !== 1 || !slide || !Object.hasOwn(STORY_LABELS, slide.kind)) return [...findings, `slides: exactly one still, of kind ${Object.keys(STORY_LABELS).join(', ')}.`];
  const [from, to] = STORY_HOURS[slide.kind];
  const hour = (Date.parse(item.scheduledAt) - Date.parse(dayOf(item))) / HOUR_MS;
  need(item.timing === 'dated' && item.expiresAt === endOf(dayOf(item), slide.kind), `expiresAt: must be ${endOf(dayOf(item), slide.kind)}, the end of a "${STORY_LABELS[slide.kind]}" story, with timing "dated": a late story never goes out.`);
  need(hour >= from && hour <= to, `scheduledAt: a "${STORY_LABELS[slide.kind]}" story must be planned between ${from}:00 and ${to}:00 UTC.`);
  need(slide.label === STORY_LABELS[slide.kind] && isText(slide.title) && isText(slide.eraId), 'slides: the still needs its fixed label, a title and an eraId.');
  need(/^[0-9a-f]{64}$/.test(slide.sha256 ?? '') && Number.isInteger(slide.bytes) && slide.bytes > 0 && slide.bytes <= MAX_BYTES, `slides: the still needs its sha256 and bytes (at most ${MAX_BYTES}).`);
  need(JSON.stringify(item.media) === JSON.stringify([storyPath(id)]), `media: exactly ${storyPath(id)}.`);
  need(item.body === storyWords(slide), 'body: must be the words on the still.');
  need(Array.isArray(item.altText) && item.altText.length === 1 && Array.isArray(item.sources), 'altText and sources: required lists.');
  return findings;
}
