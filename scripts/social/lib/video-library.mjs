// The social video library (issue #7318, docs/decisions.md 2026-12-02): the
// index social/library/videos.json, its bounds, and the draft-gate rules that
// bind a `mediaKind: "video"` queue item to one entry of it.
//
// A video reaches the accounts only as a library asset: the renderer lands the
// .mp4, its poster .jpg and the index entry on main through its own PR, and a
// draft then names the entry by id. An id that is not in the index is refused,
// so while the index is empty no video draft can pass either gate.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { IG_MAX_ASPECT_RATIO, IG_MIN_ASPECT_RATIO, isIgAspect } from './photo-dimensions.mjs';
import { VIDEO_ID_RE, posterPathFor, validateVideoItem, videoPathFor } from './video-item.mjs';

export const VIDEO_LIBRARY_RELATIVE = 'social/library/videos.json';

/**
 * The hard bounds on a library video — the one copy. The index validator and
 * the draft gate both read it here, and the renderer's ffprobe step should too.
 * `codec`, `pixelFormat` and `fps` are not recorded in the index, so only the
 * renderer can check them; everything else is checked from the entry.
 */
export const VIDEO_BOUNDS = Object.freeze({
  extension: 'mp4',
  codec: 'h264',
  pixelFormat: 'yuv420p',
  fps: 30,
  sizes: Object.freeze([Object.freeze([720, 1280]), Object.freeze([1080, 1920])]),
  minDurationSec: 5,
  maxDurationSec: 20,
  maxBytes: 8 * 1024 * 1024,
});

/** The index's `videos` array. Throws on a missing or unparseable file, like the photo library read. */
export function loadVideoLibrary(root) {
  return JSON.parse(readFileSync(path.join(root, VIDEO_LIBRARY_RELATIVE), 'utf8')).videos;
}

const isPosInt = (v) => Number.isInteger(v) && v > 0;
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * Findings against one index entry; `[]` when it is inside VIDEO_BOUNDS.
 * The poster's own size is recorded (`posterWidth`/`posterHeight`) because it
 * is not the video's: a 9:16 frame is outside Instagram's image window, and
 * the poster must be postable as a photo on both platforms.
 */
export function validateVideoEntry(entry) {
  if (!entry || typeof entry !== 'object') return ['entry must be an object'];
  const findings = [];
  const id = typeof entry.id === 'string' && VIDEO_ID_RE.test(entry.id) ? entry.id : null;
  if (!id) findings.push('id is required (letters, digits, "_" and "-" only)');
  if (typeof entry.path !== 'string' || !entry.path.endsWith(`.${VIDEO_BOUNDS.extension}`)) {
    findings.push(`path must be an .${VIDEO_BOUNDS.extension} file`);
  } else if (id && entry.path !== videoPathFor(id)) {
    findings.push(`path must be ${videoPathFor(id)}`);
  }
  if (id && entry.posterPath !== posterPathFor(id)) findings.push(`posterPath must be ${posterPathFor(id)}`);
  const sizes = VIDEO_BOUNDS.sizes.map(([w, h]) => `${w}x${h}`);
  if (!isPosInt(entry.width) || !isPosInt(entry.height)) {
    findings.push(`width x height must be ${sizes.join(' or ')}, as numbers (got ${JSON.stringify(entry.width ?? null)} x ${JSON.stringify(entry.height ?? null)})`);
  } else if (!sizes.includes(`${entry.width}x${entry.height}`)) {
    findings.push(`width x height is ${entry.width}x${entry.height}, must be ${sizes.join(' or ')}`);
  }
  if (typeof entry.durationSec !== 'number' || !(entry.durationSec >= VIDEO_BOUNDS.minDurationSec && entry.durationSec <= VIDEO_BOUNDS.maxDurationSec)) {
    findings.push(`durationSec is ${JSON.stringify(entry.durationSec)}, must be ${VIDEO_BOUNDS.minDurationSec} to ${VIDEO_BOUNDS.maxDurationSec} seconds`);
  }
  if (!isPosInt(entry.bytes)) findings.push('bytes is required (positive integer recorded at render)');
  else if (entry.bytes > VIDEO_BOUNDS.maxBytes) findings.push(`bytes ${entry.bytes} is over the ${VIDEO_BOUNDS.maxBytes}-byte (8MB) video cap`);
  if (!/^[0-9a-f]{64}$/.test(entry.sha256 ?? '')) findings.push('sha256 is required (64 hex chars of the stored video file)');
  if (!isPosInt(entry.posterWidth) || !isPosInt(entry.posterHeight)) {
    findings.push('posterWidth and posterHeight are required (positive integers recorded at render)');
  } else if (!isIgAspect(entry.posterWidth, entry.posterHeight)) {
    findings.push(`poster is ${entry.posterWidth}x${entry.posterHeight}, outside Instagram's ${IG_MIN_ASPECT_RATIO}–${IG_MAX_ASPECT_RATIO} image window — it could not post as the fallback photo`);
  }
  if (!isText(entry.itemId)) findings.push('itemId is required (the site item the video shows)');
  if (!isText(entry.description)) findings.push('description is required — what is on screen, used as the alt text');
  if (typeof entry.renderedAt !== 'string' || !Number.isFinite(Date.parse(entry.renderedAt))) findings.push('renderedAt is required (ISO-8601 instant)');
  if (!isText(entry.rendererVersion)) findings.push('rendererVersion is required');
  return findings;
}

/** Findings for the whole index, as `id: reason` strings (validate:social). */
export function validateVideoLibrary(videos) {
  if (!Array.isArray(videos)) return ['videos.json: `videos` must be an array'];
  const seen = new Set();
  return videos.flatMap((video, i) => {
    const findings = validateVideoEntry(video);
    if (seen.has(video?.id)) findings.push('duplicate id');
    seen.add(video?.id);
    return findings.map((finding) => `${video?.id ?? `#${i}`}: ${finding}`);
  });
}

/**
 * Binds a well-formed video item to its index entry: the id must be in the
 * library, the entry must be inside VIDEO_BOUNDS, and the alt text must be the
 * entry's description. Shape problems are validateVideoItem's to report, so a
 * malformed item returns `[]` here. Shared by validate-queue.mjs (CI) and
 * check-drafts.mjs (draft gate).
 */
export function validateVideoBinding(item, library) {
  if (item?.mediaKind !== 'video' || validateVideoItem(item).length) return [];
  const id = JSON.stringify(item.videoId);
  const entry = (Array.isArray(library) ? library : []).find((video) => video?.id === item.videoId);
  if (!entry) {
    return [`videoId: ${id} is not in ${VIDEO_LIBRARY_RELATIVE} — a draft may only reference a video the renderer has already landed in the library (#7318), so this one cannot ship.`];
  }
  const outOfBounds = validateVideoEntry(entry);
  if (outOfBounds.length) return [`videoId: ${id}'s library entry is outside the video bounds — ${outOfBounds.join('; ')}.`];
  if (item.altText[0] !== entry.description) {
    return [`altText[0]: must match videoId ${id}'s library "description" exactly — it says what the video shows and is written once, on the library entry.`];
  }
  return [];
}

const campaignOf = (item) => (typeof item?.campaign === 'string' && item.campaign.trim() ? item.campaign.trim() : null);
const LIBRARY_FILE_RE = /^\/social\/library\/video\/([A-Za-z0-9][A-Za-z0-9_-]*)\.(?:mp4|jpg)$/;

/** The library video a queue/posted item uses, by `videoId` or by a video-library path it carries. */
export function videoIdOf(item) {
  if (isText(item?.videoId)) return item.videoId.trim();
  const paths = [...(Array.isArray(item?.media) ? item.media : []), item?.posterImage];
  const match = paths.map((p) => (typeof p === 'string' ? LIBRARY_FILE_RE.exec(p) : null)).find(Boolean);
  return match ? match[1] : null;
}

/**
 * A library video posts once. Hard finding when this video item's id already
 * shipped or is queued under a DIFFERENT campaign; the IG and X halves of one
 * campaign share the video by design, as they share a photo (photo-reuse.mjs).
 * `allQueue` / `allPosted`: `{ file, data }` entries.
 */
export function checkVideoReuse(file, item, allQueue, allPosted) {
  if (item?.mediaKind !== 'video') return [];
  const id = videoIdOf(item);
  if (!id) return [];
  const campaign = campaignOf(item);
  const clashes = (o) => videoIdOf(o.data) === id && (campaign === null || campaignOf(o.data) !== campaign);
  const shipped = (allPosted ?? []).find(clashes);
  const queued = (allQueue ?? []).find((o) => o.file !== file && clashes(o));
  const held = shipped ?? queued;
  if (!held) return [];
  const where = `${shipped ? 'already shipped in social/posted/' : 'already queued in social/queue/'}${held.file}${campaignOf(held.data) ? ` (campaign "${campaignOf(held.data)}")` : ''}`;
  return [`videoId: ${JSON.stringify(id)} was ${where} — a library video posts once; only the IG and X halves of the SAME campaign share it. Use a never-used video, or a photo.`];
}

/**
 * The image paths the picture checks should look at. For a video item the
 * poster stands in for the video file in `media[0]`; anything else it carries
 * is left in, so a stray extra entry still meets the image rules.
 */
export function imageMediaOf(item) {
  if (['reel', 'carousel', 'story'].includes(item?.mediaKind)) return []; // a frame of a reel, a drawn slide or still is not a photo post
  if (item?.mediaKind !== 'video') return item?.media ?? [];
  const media = Array.isArray(item.media) ? item.media : [];
  const rest = String(media[0] ?? '').toLowerCase().endsWith(`.${VIDEO_BOUNDS.extension}`) ? media.slice(1) : media;
  return [...(typeof item.posterImage === 'string' ? [item.posterImage] : []), ...rest];
}

/** `item` as the picture checks should see it (a video item with its poster as the media). */
export const asImageItem = (item) => (['video', 'reel', 'carousel', 'story'].includes(item?.mediaKind) ? { ...item, media: imageMediaOf(item) } : item);

/** The recorded `{ width, height }` of a library poster, or null when `mediaPath` is not one. */
export function recordedPosterSize(library, mediaPath) {
  const entry = (Array.isArray(library) ? library : []).find((video) => video?.posterPath === mediaPath);
  return entry ? { width: entry.posterWidth, height: entry.posterHeight } : null;
}
