// The alt-text gate for social/photo-library.json, run by validate-queue.mjs
// (`npm run validate:social`, the required `build` check). A photo a draft could
// ship must carry an `alt` that describes the picture; one whose alt is a title
// (lib/alt-text-quality.mjs lists what counts) fails here, on the PR that adds it.
//
// TITLE_ALT_LEGACY is the ratchet: the photos whose alt was still a title when
// the gate landed (2026-12-02) and could not be rewritten then. It may only
// shrink. Adding an id to make a build pass is forbidden — look at the photo and
// write its description instead (fetch the real bytes with
// `node --use-env-proxy scripts/social/fetch-photo.mjs <mediaPath>`; the checkout
// holds Git LFS pointers). A listed photo that gains a description, or leaves
// the library, fails until its id is deleted, so the list always equals what is
// left to do. alt-text-ratchet.test.ts pins the count so growth needs two edits.
//
// Never rewrite the alt of a photo an open draft or a queued item is bound to:
// a draft must equal its library entry (queue-schema.mjs
// validatePhotoInventoryBinding) and a queued item's approval hash covers its
// altText, so the edit would fail validate:social or void the approval. Wait
// until it has posted.
import { describeTitleLikeAlt, titleLikeAlts } from './alt-text-quality.mjs';
import { isUnshippablePhotoEntry } from './photo-library.mjs';

export const TITLE_ALT_LEGACY = [
  // Bound by the queued, approved heartbeat-site-moment-voice-trademark-2026-12-02 items; describe it once they have posted.
  'wikimedia-47090271',
];

const LIST = 'TITLE_ALT_LEGACY (scripts/social/lib/alt-text-ratchet.mjs)';
const quoted = (alt) => JSON.stringify(alt.length > 70 ? `${alt.slice(0, 70)}…` : alt);

/**
 * `id: reason` findings for `photos` (the library's `photos` array). An entry
 * the pool can never offer (an official-video still, #7111, or a `blocked`
 * photo) is not checked: no draft can carry its alt. Making one shippable makes
 * it fail here, which is the point — it needs a description before it can post.
 */
export function altTextFindings(photos, legacy = TITLE_ALT_LEGACY) {
  if (!Array.isArray(photos)) return [];
  const entries = photos.filter((photo) => photo && typeof photo === 'object');
  const reasons = titleLikeAlts(entries);
  const needsDescription = new Set(entries.filter((photo) => reasons.has(photo.id) && !isUnshippablePhotoEntry(photo)).map((photo) => photo.id));
  const listed = new Set(legacy);
  const findings = [];
  for (const photo of entries) {
    if (needsDescription.has(photo.id) && !listed.has(photo.id)) findings.push(`${photo.id}: ${describeTitleLikeAlt(reasons.get(photo.id))} (now ${quoted(photo.alt)})`);
  }
  const inLibrary = new Set(entries.map((photo) => photo.id));
  for (const id of listed) {
    if (!inLibrary.has(id)) findings.push(`${id}: is on ${LIST} but no longer in the library — delete it from the list`);
    else if (!needsDescription.has(id)) findings.push(`${id}: its alt now describes the picture — delete it from ${LIST} so the list keeps shrinking`);
  }
  if (listed.size !== legacy.length) findings.push(`${LIST} lists an id more than once`);
  return findings;
}
