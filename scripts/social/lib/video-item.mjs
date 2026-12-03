// The queue-item shape of `mediaKind: "video"` (issue #7318, docs/decisions.md
// 2026-12-02). Import-free on purpose: lib/queue-schema.mjs calls this and is
// on the poster's import path, so it stays free of fs and network.
//
// A video is a LIBRARY asset referenced by id, like a photo: the draft names
// `videoId`, carries that library file as its one `media` entry and the
// library's poster still as `posterImage`. The poster is what the picture
// checks look at and what posts if the video cannot, so it is required.
// Whether the id really is in the library is lib/video-library.mjs's call.

export const VIDEO_PREFIX = '/social/library/video/';
export const VIDEO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const videoPathFor = (id) => `${VIDEO_PREFIX}${id}.mp4`;
export const posterPathFor = (id) => `${VIDEO_PREFIX}${id}.jpg`;

const VIDEO_FILE_RE = /^\/social\/library\/video\/[A-Za-z0-9][A-Za-z0-9_-]*\.mp4$/;
const POSTER_FILE_RE = /^\/social\/library\/video\/[A-Za-z0-9][A-Za-z0-9_-]*\.jpg$/;

/**
 * True when the item's one media entry is a library video. The poster and the
 * stamp decide on `media`, which the approval's content hash signs, and never
 * on `mediaKind`, which it does not.
 */
export const isVideoItem = (item) =>
  Array.isArray(item?.media) && item.media.length === 1 && typeof item.media[0] === 'string' && VIDEO_FILE_RE.test(item.media[0]);

/** A video item's poster still, derived from its signed media path (`<id>.mp4` -> `<id>.jpg`); null for any other item. */
export const posterOf = (item) => (isVideoItem(item) ? `${item.media[0].slice(0, -'.mp4'.length)}.jpg` : null);

/** A video item as the photo post it falls back to: same caption and alt text, the poster as its one image. */
export const asPosterItem = (item) => ({ ...item, media: [posterOf(item)] });

/**
 * Findings against one queue item's video fields; `[]` when well-formed.
 * A non-video item may not point into the video library at all: its files
 * ship only through a `video` item, which carries the id the gates bind to.
 */
export function validateVideoItem(item) {
  const media = Array.isArray(item?.media) ? item.media : [];
  if (item?.mediaKind !== 'video') {
    return media
      .filter((p) => typeof p === 'string' && p.startsWith(VIDEO_PREFIX))
      .map((p) => `media: ${JSON.stringify(p)} is a video-library file — only a mediaKind "video" item may reference ${VIDEO_PREFIX}.`);
  }
  const findings = [];
  const id = typeof item.videoId === 'string' && VIDEO_ID_RE.test(item.videoId) ? item.videoId : null;
  if (!id) {
    findings.push(`videoId: required when mediaKind is "video" — the id of a social/library/videos.json entry (got ${JSON.stringify(item.videoId ?? null)}).`);
  }
  if (media.length !== 1) {
    findings.push(`media: mediaKind "video" takes exactly one entry, the library video — one video per post, never mixed with images (got ${media.length}).`);
  } else if (typeof media[0] !== 'string' || !VIDEO_FILE_RE.test(media[0])) {
    findings.push(`media: mediaKind "video" path ${JSON.stringify(media[0])} must be a library video under ${VIDEO_PREFIX} ending .mp4.`);
  } else if (id && media[0] !== videoPathFor(id)) {
    findings.push(`media: mediaKind "video" path ${JSON.stringify(media[0])} is not videoId ${JSON.stringify(id)}'s file — it must be ${videoPathFor(id)}.`);
  }
  if (typeof item.posterImage !== 'string' || !POSTER_FILE_RE.test(item.posterImage)) {
    findings.push(`posterImage: required when mediaKind is "video" — the library poster still under ${VIDEO_PREFIX} ending .jpg (got ${JSON.stringify(item.posterImage ?? null)}).`);
  } else if (id && item.posterImage !== posterPathFor(id)) {
    findings.push(`posterImage: ${JSON.stringify(item.posterImage)} is not videoId ${JSON.stringify(id)}'s poster — it must be ${posterPathFor(id)}.`);
  }
  if (!Array.isArray(item.altText) || item.altText.length !== 1) {
    findings.push('altText: mediaKind "video" takes exactly one entry — the library video\'s description of what is on screen.');
  }
  return findings;
}
