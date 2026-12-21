// Pure half of the site-video renderer (issue #7318 slice 2, spec rules 1-3
// and 10): ids, the capture timeline, the ffprobe gate against VIDEO_BOUNDS,
// and the social/library/videos.json entry. No fs, no browser, no ffmpeg — the
// I/O lives in lib/video-capture.mjs and render-site-video.mjs.
import { MAX_LIBRARY_PHOTO_BYTES } from '../validate-queue.mjs';
import { isIgAspect } from './photo-dimensions.mjs';
import { VIDEO_ID_RE, posterPathFor, videoPathFor } from './video-item.mjs';
import { VIDEO_BOUNDS, validateVideoEntry } from './video-library.mjs';

/** Bump when the capture or the encode changes what a video looks like: it is part of every video id. */
export const RENDERER_VERSION = '2';
export const DEFAULT_BASE_URL = 'https://www.longlivets.com';
export const LIBRARY_VIDEO_DIR = 'apps/web/public/social/library/video';

/**
 * 720x1280, not 1080x1920: X's upload limits top out at 1280x1024 and name
 * 720x1280 as the portrait size, and Instagram takes anything up to 1920 wide.
 * Frames are captured at 1080x1920 and scaled down, so the poster stays sharp.
 */
export const OUTPUT_SIZE = Object.freeze({ width: 720, height: 1280 });
export const POSTER_SIZE = Object.freeze({ width: 1080, height: 1350 });

/** The site's `?item=` ids: vault ids, video slugs and live-news uuids are all lower-case, digits and "-". */
export const ITEM_ID_RE = /^[a-z0-9][a-z0-9-]{2,119}$/;

/** Splits a comma/whitespace-separated id list; throws on any id outside ITEM_ID_RE. Duplicates collapse. */
export function parseItemIds(raw) {
  const ids = String(raw ?? '').split(/[\s,]+/).filter(Boolean);
  const bad = ids.filter((id) => !ITEM_ID_RE.test(id));
  if (bad.length) throw new Error(`item id(s) rejected: ${bad.map((id) => JSON.stringify(id)).join(', ')} — an id is 3-120 characters of a-z, 0-9 and "-" (the value after ?item= on the site)`);
  return [...new Set(ids)];
}

/** Deterministic library id of the video an item gets at a renderer version. */
export function videoIdFor(itemId, rendererVersion = RENDERER_VERSION) {
  const id = `${itemId}-r${rendererVersion}`;
  if (!ITEM_ID_RE.test(itemId) || !VIDEO_ID_RE.test(id)) throw new Error(`cannot derive a video id from item ${JSON.stringify(itemId)} at version ${JSON.stringify(rendererVersion)}`);
  return id;
}

/** True when the index already holds this item's video at this renderer version. */
export const hasCurrentVideo = (videos, itemId, rendererVersion = RENDERER_VERSION) =>
  (videos ?? []).some((video) => video?.itemId === itemId && video?.rendererVersion === rendererVersion);

/** What is on screen, from the item's own headline: it becomes the alt text, so nothing is invented. */
export function descriptionFor(title) {
  const headline = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (!headline) throw new Error('the item sheet has no headline to describe the video with');
  return `Silent screen recording of the Long Live page for the moment: ${headline}${/[.!?]$/.test(headline) ? '' : '.'} It opens on the lead image and headline, then scrolls slowly down the page.`;
}

/**
 * Capture-only hide list, added to the `[data-social-hide]` sheet: the sheet's
 * own row of round controls (home, favourite, share, save, close — MomentHero's
 * `heroControls`, CurrentItemDetail's top-right row). They sit on the lead
 * photo, and a video is content, not app chrome. Matched by the Close button's
 * label, so a class rename on the site cannot quietly bring them back.
 */
export const SHEET_CHROME_SELECTORS = Object.freeze(['[role="dialog"] div:has(> button[aria-label="Close"])']);

/** The final frame must still be a picture: lead image and in-body media together cover this much of its height. */
export const MIN_PICTURE_SHARE = 0.3;
/** Under the in-body media the final frame shows at most this much of the frame: its caption and the first lines. */
const MAX_BELOW_MEDIA = 0.3;

/** Share of a frame's height covered by pictures (`{ top, bottom }` in sheet px) when scrolled to `top`. */
export function pictureShare(pictures, top, viewportHeight) {
  const spans = (pictures ?? []).map((p) => [Math.max(p.top, top), Math.min(p.bottom, top + viewportHeight)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let covered = 0;
  let edge = -Infinity;
  for (const [a, b] of spans) {
    covered += Math.max(0, b - Math.max(a, edge));
    edge = Math.max(edge, b);
  }
  return covered / viewportHeight;
}

/**
 * The capture timeline: one scroll offset (CSS px) per 30 fps frame — 2.5 s on
 * the lead image and headline, one slow eased scroll, a hold of 2 s or more.
 * 8 to 10 s. `pictures` is the lead image first, then the in-body media.
 *
 * The scroll ends where the first in-body picture is whole in the frame with
 * only its caption and the first lines of text under it, never further than
 * one screen, and is then pulled back until the frame is at least
 * MIN_PICTURE_SHARE picture. With no in-body media that keeps the lead image
 * in view. A sheet whose opening frame is already short of that share throws.
 */
export function scrollPlan({ maxScroll, viewportHeight, pictures = [], fps = VIDEO_BOUNDS.fps }) {
  const share = (top) => pictureShare(pictures, top, viewportHeight);
  if (share(0) < MIN_PICTURE_SHARE) throw new Error(`the opening frame is only ${Math.round(share(0) * 100)}% picture — the sheet has no lead image big enough to make a video of`);
  const cap = Math.max(0, Math.min(maxScroll, viewportHeight));
  const media = pictures.slice(1).find((p) => p.top < cap + viewportHeight);
  const wanted = media ? Math.min(cap, media.top, media.bottom + viewportHeight * MAX_BELOW_MEDIA - viewportHeight) : cap;
  let distance = Math.max(0, Math.floor(wanted));
  while (distance > 0 && share(distance) < MIN_PICTURE_SHARE) distance -= 1;
  const scrollSec = distance === 0 ? 0 : Math.min(5.5, Math.max(3.5, distance / (viewportHeight * 0.12)));
  const startHold = 2.5;
  const endHold = Math.max(2, 8 - startHold - scrollSec);
  const scrollFrames = Math.round(scrollSec * fps);
  const eased = Array.from({ length: scrollFrames }, (_, i) => {
    const t = (i + 1) / scrollFrames;
    return Math.round(distance * (0.5 - 0.5 * Math.cos(Math.PI * t)) * 100) / 100;
  });
  const positions = [...Array(Math.round(startHold * fps)).fill(0), ...eased, ...Array(Math.round(endHold * fps)).fill(distance)];
  return { positions, distance, durationSec: positions.length / fps, finalPictureShare: share(distance) };
}

/** A captured frame is blank when its grey samples barely vary (a white or one-colour screen). */
export function isBlankFrame(gray) {
  if (!gray?.length) return true;
  const mean = gray.reduce((sum, v) => sum + v, 0) / gray.length;
  const variance = gray.reduce((sum, v) => sum + (v - mean) ** 2, 0) / gray.length;
  return Math.sqrt(variance) < 6;
}

/** `{ moovFirst, hasEditList }` of an mp4: Instagram wants the moov atom up front and no edit list. */
export function mp4Layout(buffer) {
  const order = [];
  let hasEditList = false;
  for (let at = 0; at + 8 <= buffer.length; ) {
    const size = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    order.push(type);
    if (type === 'moov') hasEditList = buffer.subarray(at, at + size).includes('elst', 0, 'latin1');
    if (size < 8) break;
    at += size;
  }
  return { moovFirst: order.includes('moov') && order.indexOf('moov') < order.indexOf('mdat'), hasEditList };
}

const rate = (text) => {
  const [n, d = '1'] = String(text ?? '').split('/');
  return Number(n) / Number(d);
};

/**
 * Findings against one rendered file; `[]` when it is inside VIDEO_BOUNDS.
 * `probe` is `ffprobe -show_format -show_streams` JSON, `layout` is mp4Layout().
 * Codec, pixel format and frame rate are checked only here (the index does not
 * record them), so a render that fails this never reaches the library.
 */
export function validateProbe(probe, { bytes, layout } = {}) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.filter((s) => s.codec_type === 'video');
  const findings = [];
  if (!String(probe?.format?.format_name ?? '').split(',').includes(VIDEO_BOUNDS.extension)) findings.push(`container is ${JSON.stringify(probe?.format?.format_name ?? null)}, must be ${VIDEO_BOUNDS.extension}`);
  if (video.length !== 1) return [...findings, `expected exactly one video stream, found ${video.length}`];
  const [v] = video;
  if (streams.length !== 1) findings.push(`found ${streams.length - 1} extra stream(s) (${streams.filter((s) => s !== v).map((s) => s.codec_type).join(', ')}) — a library video is silent, one video stream only`);
  if (v.codec_name !== VIDEO_BOUNDS.codec) findings.push(`codec is ${v.codec_name}, must be ${VIDEO_BOUNDS.codec}`);
  if (v.pix_fmt !== VIDEO_BOUNDS.pixelFormat) findings.push(`pixel format is ${v.pix_fmt}, must be ${VIDEO_BOUNDS.pixelFormat}`);
  if (rate(v.avg_frame_rate) !== VIDEO_BOUNDS.fps || rate(v.r_frame_rate) !== VIDEO_BOUNDS.fps) findings.push(`frame rate is ${v.avg_frame_rate} (r ${v.r_frame_rate}), must be ${VIDEO_BOUNDS.fps} fps`);
  const sizes = VIDEO_BOUNDS.sizes.map(([w, h]) => `${w}x${h}`);
  if (!sizes.includes(`${v.width}x${v.height}`)) findings.push(`size is ${v.width}x${v.height}, must be ${sizes.join(' or ')}`);
  const duration = Number(probe?.format?.duration);
  if (!(duration >= VIDEO_BOUNDS.minDurationSec && duration <= VIDEO_BOUNDS.maxDurationSec)) findings.push(`duration is ${probe?.format?.duration ?? 'unknown'} s, must be ${VIDEO_BOUNDS.minDurationSec} to ${VIDEO_BOUNDS.maxDurationSec} s`);
  if (!(Number.isInteger(bytes) && bytes > 0)) findings.push('file size is unknown');
  else if (bytes > VIDEO_BOUNDS.maxBytes) findings.push(`file is ${bytes} bytes, over the ${VIDEO_BOUNDS.maxBytes}-byte (8MB) cap`);
  if (layout && !layout.moovFirst) findings.push('moov atom is not at the front of the file (encode with +faststart)');
  if (layout?.hasEditList) findings.push('file carries an edit list, which Instagram refuses');
  return findings;
}

/** Findings against the poster still: it must be postable as the fallback photo on both platforms. */
export function validatePoster({ width, height, bytes }) {
  const findings = [];
  if (!(width > 0 && height > 0)) findings.push('poster size could not be read');
  else if (!isIgAspect(width, height)) findings.push(`poster is ${width}x${height}, outside Instagram's image aspect window`);
  if (!(bytes > 0)) findings.push('poster file is empty');
  else if (bytes > MAX_LIBRARY_PHOTO_BYTES) findings.push(`poster is ${bytes} bytes, over the ${MAX_LIBRARY_PHOTO_BYTES}-byte (1.5MB) social image cap`);
  return findings;
}

/** The index entry for one render. Throws when the slice-1 validator would refuse it. */
export function buildEntry({ itemId, title, probe, bytes, sha256, poster, renderedAt, rendererVersion = RENDERER_VERSION }) {
  const id = videoIdFor(itemId, rendererVersion);
  const video = probe.streams.find((s) => s.codec_type === 'video');
  const entry = {
    id,
    path: videoPathFor(id),
    posterPath: posterPathFor(id),
    width: Number(video.width),
    height: Number(video.height),
    durationSec: Math.round(Number(probe.format.duration) * 1000) / 1000,
    bytes,
    sha256,
    posterWidth: poster.width,
    posterHeight: poster.height,
    itemId,
    description: descriptionFor(title),
    renderedAt,
    rendererVersion,
  };
  const findings = validateVideoEntry(entry);
  if (findings.length) throw new Error(`index entry for ${id} is invalid: ${findings.join('; ')}`);
  return entry;
}

/** `videos` with `entry` added, replacing any entry of the same id; sorted by id so reruns diff cleanly. */
export const upsertEntry = (videos, entry) =>
  [...(videos ?? []).filter((video) => video?.id !== entry.id), entry].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** Media kinds that give a sheet row a lead image the renderer can build a video from. */
const LEAD_IMAGE_KINDS = new Set(['thumbnail', 'photo', 'video']);

/**
 * The scheduled pick: the first `cap` moments of a new-on-site feed that have
 * no library video at all. A moment whose only media is an Instagram embed has
 * no lead image on its sheet, and since issue #7233 the sheet also carries
 * media-less fan and fashion rows (`mediaKind: null`); neither is offered to
 * the renderer, which needs a real image to render from.
 */
export function pickNewest(moments, videos, cap = 3) {
  const have = new Set((videos ?? []).map((video) => video?.itemId));
  return (moments ?? [])
    .filter((m) => ITEM_ID_RE.test(m?.id ?? '') && LEAD_IMAGE_KINDS.has(m.mediaKind) && !have.has(m.id))
    .slice(0, cap)
    .map((m) => m.id);
}
