// What a reel queue item is (docs/social/reels.md). One item is one PIECE for
// several platforms, so it has `targets` and no `platform`. The video itself is
// not in git: it is a release asset named after its own hash (lib/reel-store.mjs)
// and the item carries that hash, which the approval signs.
//
// Leaf module: lib/queue.mjs imports it for the signed payload, so nothing here
// may import the queue.
import { tagCaptionLinks, taggedCaptionLength } from './caption-links.mjs';
import { plannerJudgeProblem } from './made-by.mjs';
import { ownerOnlyFault, ownerOnlyReel } from './owner-only-reels.mjs';
import { REEL_APPROVERS, REEL_PLAN_ACCEPTED } from './reel-policy.mjs';
import { VIDEO_BOUNDS } from './video-library.mjs';

export const REEL_KIND = 'reel';
export const CAROUSEL_KIND = 'carousel';
export const STORY_KIND = 'story';
export const REEL_TARGETS = ['instagram', 'facebook', 'tiktok', 'youtube'];
/** Posting order: news first, then pieces tied to a date, then the rest. */
export const REEL_TIMINGS = ['news', 'dated', 'evergreen'];
export const REEL_POSTER_PREFIX = '/social/library/reels/';
export const REEL_MAX_CAPTION = 2200; // Instagram and TikTok alike
export const NEWS_LIFE_HOURS = 48; // the photo rule
export const EVERGREEN_WAIT_DAYS = 14;

const HOUR_MS = 60 * 60 * 1000;
export const REEL_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/; // no "--": that separates piece and platform in a record name
const SHA_RE = /^[0-9a-f]{64}$/;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTextList = (v) => Array.isArray(v) && v.length > 0 && v.every(isText);

export const isReelItem = (item) => item?.mediaKind === REEL_KIND;
/** Reels, carousels (lib/carousel-item.mjs) and daily stories (lib/story-item.mjs) have slots and records of their own: no photo rule may count or pair them. */
export const hasOwnLane = (item) => isReelItem(item) || item?.mediaKind === CAROUSEL_KIND || item?.mediaKind === STORY_KIND;
/** A piece that backs a big claim with quotes or was made by hand under an exception: the peer review holds it to the strict bar (lib/peer-review.mjs), since no person ticks it (docs/decisions.md 2026-12-21). */
export const strictReview = (item) => hasOwnLane(item) && (item.claims !== undefined || Boolean(ownerOnlyReel(item)));
export const reelPosterPath = (reelId) => `${REEL_POSTER_PREFIX}${reelId}.jpg`;
export const reelAssetName = (item) => `${item.reelId}-${item.video.sha256.slice(0, 12)}.mp4`;
/** Same caption, whatever a platform did to the spaces. */
export const sameCaption = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim() === String(b ?? '').replace(/\s+/g, ' ').trim();

/** Is `posted` this item's caption on `platform`, tagged (lib/caption-links.mjs) or as drafted (a post sent before tagging)? */
export const captionMatches = (posted, body, platform) => sameCaption(posted, tagCaptionLinks(body, platform)) || sameCaption(posted, body);
/** One record per piece AND platform: this name is the double-post key. */
export const reelRecordName = (reelId, platform) => `${reelId}--${platform}.json`;

/** The reel part of what the approval signs: everything that decides what goes out, where and until when. */
export function reelSignedFields(item) {
  const v = item?.video ?? {};
  return {
    reelId: item?.reelId,
    targets: item?.targets,
    timing: item?.timing,
    expiresAt: item?.expiresAt ?? null,
    video: { sha256: v.sha256, bytes: v.bytes, durationSec: v.durationSec, width: v.width, height: v.height },
    onScreenText: item?.onScreenText,
    sources: item?.sources,
  };
}

/** What the judge scored, as one string: for a reel, a carousel or a story the caption alone is not the post. */
export const judgedContent = (item) => {
  if (isReelItem(item)) return JSON.stringify(['reel', item.body, item.video?.sha256, item.onScreenText, item.sources]);
  return hasOwnLane(item) ? JSON.stringify([item.mediaKind, item.body, item.slides, item.sources, ...(item.claims ? [item.claims] : [])]) : item?.body;
};

/** When the piece stops being postable (ms). News keeps the 48 h rule, a dated piece its own date, the rest wait for a slot. */
export function reelDeadline(item) {
  const from = Date.parse(item.scheduledAt);
  const natural = from + (item.timing === 'news' ? NEWS_LIFE_HOURS : EVERGREEN_WAIT_DAYS * 24) * HOUR_MS;
  return item.expiresAt ? Math.min(natural, Date.parse(item.expiresAt)) : natural;
}

/** What the owner sees on a piece's message, and how his stamp (v5) signs it: its kind, the field, and the hash of every file in order. */
export const SHOWN = {
  [REEL_KIND]: { stamp: 'reel-video', field: 'video', hash: (item) => item.video?.sha256 },
  [CAROUSEL_KIND]: { stamp: 'carousel-pictures', field: 'pictures', hash: (item) => (Array.isArray(item.slides) ? item.slides.map((s) => s?.sha256).join(',') : undefined) },
  [STORY_KIND]: { stamp: 'story-still', field: 'still', hash: (item) => item.slides?.[0]?.sha256 },
};
/** The part of a v5 stamp that says what he saw. */
export const shownStamp = (item, hash = SHOWN[item.mediaKind].hash(item)) => ({ v: 5, kind: SHOWN[item.mediaKind].stamp, [SHOWN[item.mediaKind].field]: hash });

/**
 * Why this approval does not count for this reel or carousel, or null. Asked when a stamp is written and whenever one
 * is used. Only two kinds count: v5, the owner's ✅ on the message that held these very files, and v4, Tree's own.
 */
export function reelApprovalProblem(item, { v, by, at, ...approval }) {
  const { mediaKind: noun } = item;
  const { field, hash } = SHOWN[noun];
  if (!REEL_PLAN_ACCEPTED) return `no ${noun} can be approved yet: the owner has not accepted the plan (REEL_PLAN_ACCEPTED)`;
  // Only the peer review (kind 'peer-review', lib/queue.mjs PEER_REVIEW_KIND), which holds such a piece to the strict bar, may clear it without the owner.
  if (v === 4 && strictReview(item) && approval.kind !== 'peer-review') return 'it backs a big claim with quotes or was made by hand (lib/owner-only-reels.mjs); only a peer review at the strict bar may approve that without the owner';
  const unfit = ownerOnlyFault(item);
  if (unfit) return unfit;
  if (v !== 4) {
    if (v !== 5 || !approval[field]) return `a ${noun} is approved only with a ✅ on its own message, the one that holds its ${field}`;
    if (!REEL_APPROVERS.includes(by)) return `approved by "${by}", who cannot approve a ${noun}`;
    if (approval[field] !== hash(item)) return `the ${field} on the approved message ${field === 'video' ? 'is' : 'are'} not the ${field} of this ${noun}`;
  }
  const unjudged = plannerJudgeProblem(item);
  if (unjudged) return `a ${noun} made by the planner needs the independent judge: ${unjudged}`;
  return Date.parse(at) >= reelDeadline(item) ? `approved after the ${noun} had expired` : null;
}

export const compareReels = (a, b) =>
  REEL_TIMINGS.indexOf(a.timing) - REEL_TIMINGS.indexOf(b.timing) ||
  Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt) ||
  String(a.reelId).localeCompare(String(b.reelId));

/** Shape findings for a reel item; `[]` when it is sound. `file` is its queue file name. */
export function validateReelItem(item, { file } = {}) {
  if (item === null || typeof item !== 'object' || Array.isArray(item)) return ['not a JSON object'];
  const findings = [];
  const need = (ok, message) => ok || findings.push(message);

  need(REEL_ID_RE.test(item.reelId ?? '') && item.reelId.length <= 80, 'reelId: required, lower-case words joined by single hyphens, 80 characters at most.');
  if (file) need(file === `${item.reelId}.json`, `reelId: the queue file must be named ${item.reelId}.json, so that one piece can never be queued twice.`);
  need(
    Array.isArray(item.targets) && item.targets.length > 0 && new Set(item.targets).size === item.targets.length && item.targets.every((t) => REEL_TARGETS.includes(t)),
    `targets: required, a list without repeats out of ${REEL_TARGETS.join(', ')}.`,
  );
  need(item.platform === undefined, 'platform: a reel has `targets` instead; one item covers every platform.');
  need(item.extraSlot === undefined, 'extraSlot: reels have their own slot; use `timing: "news"`.');
  need(isText(item.body) && taggedCaptionLength(item.body, REEL_TARGETS) <= REEL_MAX_CAPTION, `body: the caption is required, at most ${REEL_MAX_CAPTION} characters once its links carry the outlet tag.`);
  need(ISO_INSTANT.test(item.scheduledAt ?? '') && !Number.isNaN(Date.parse(item.scheduledAt)), 'scheduledAt: required, an ISO-8601 instant with a timezone: the first moment it may go out.');
  need(REEL_TIMINGS.includes(item.timing), `timing: required, one of ${REEL_TIMINGS.join(', ')}.`);
  if (item.timing === 'dated' || item.expiresAt !== undefined) {
    need(
      ISO_INSTANT.test(item.expiresAt ?? '') && Date.parse(item.expiresAt) > Date.parse(item.scheduledAt),
      'expiresAt: an ISO-8601 instant after scheduledAt; required for a dated piece, which is never posted late.',
    );
  }
  need(Array.isArray(item.media) && item.media.length === 1 && item.media[0] === reelPosterPath(item.reelId), `media: exactly the poster still, ${reelPosterPath(item.reelId)}. The video is named by \`video\`, not by a path.`);
  need(isTextList(item.onScreenText), 'onScreenText: required, every line shown in the video, in order.');
  need(isTextList(item.sources), 'sources: required, the ids of the site stories the piece is made from.');
  for (const field of ['campaign', 'why', 'title']) need(item[field] === undefined || isText(item[field]), `${field}: must be a non-empty string when present.`);

  const v = item.video ?? {};
  need(SHA_RE.test(v.sha256 ?? ''), 'video.sha256: required, the hash of the finished file.');
  need(Number.isInteger(v.bytes) && v.bytes > 0 && v.bytes <= VIDEO_BOUNDS.maxBytes, `video.bytes: required, at most ${VIDEO_BOUNDS.maxBytes} (8 MB).`);
  need(VIDEO_BOUNDS.sizes.some(([w, h]) => w === v.width && h === v.height), `video.width/height: must be ${VIDEO_BOUNDS.sizes.map((s) => s.join('x')).join(' or ')}.`);
  need(v.durationSec >= VIDEO_BOUNDS.minDurationSec && v.durationSec <= VIDEO_BOUNDS.maxDurationSec, `video.durationSec: must be ${VIDEO_BOUNDS.minDurationSec} to ${VIDEO_BOUNDS.maxDurationSec}.`);
  const unfit = ownerOnlyFault(item);
  need(!unfit, unfit);
  return findings;
}
