// The offer-side same-picture filter (#7275). `buildPhotoLedger` calls a photo
// "never used" by library id and media path, so a SECOND shot of an already
// posted frame — its own library entry, its own id — still reaches Tree as a
// fresh pick. check-drafts then rejects it by perceptual fingerprint (#5990),
// and the run has burned turns on a photo it could never ship
// (wikimedia-22985355 vs posted wikimedia-22985343 on 2026-12-02; a GMA pick on
// 11-27). This runs the same check BEFORE the pre-compute offers anything.
//
// Why lazily, one pick at a time: library photos are Git LFS pointers in a CI
// checkout, so a fingerprint costs a download. Fingerprinting all ~170 eligible
// photos would cost ~170 downloads a day to rule out a handful; the inputs only
// ever OFFER ~18 (a photo per beat, the event spare, one per era). So we
// fingerprint exactly the offered set, drop what matches, re-assemble with those
// ids excluded, and repeat until an offer survives — each round costs only the
// replacements it just pulled in.
import { buildDraftInputs } from './draft-inputs.mjs';

/** Every photo pick the inputs hand the model: each beat's, the event spare, each era's next. */
export function offeredPhotoPicks(inputs) {
  const picks = [
    ...inputs.beats.map((beat) => beat.photo),
    inputs.eventPhoto,
    ...Object.values(inputs.photos?.eras ?? {}).map((era) => era.next),
  ].filter((pick) => pick?.photoId && pick.media?.length);
  // One pick per id — a beat hint and an era's next are regularly the same photo.
  return [...new Map(picks.map((pick) => [pick.photoId, pick])).values()];
}

/**
 * `buildDraftInputs(data)` with every offered photo that is the same picture as
 * an already posted image removed. `isSamePicture(pick)`: async, resolves
 * `{ match, unreadable }` (see image-reuse.mjs `samePicturePostedAs`).
 *
 * Returns `{ inputs, dropped, unreadable, exhausted }`: `dropped` is
 * `[{ photoId, match }]` for the offers removed, `unreadable` the media paths
 * that could not be fingerprinted (left on offer — this is a hint, not a
 * posting path, and check-drafts still fails closed before anything merges),
 * and `exhausted` true when `maxRounds` ran out with matches still turning up
 * (the offer is then no worse than before this filter existed).
 */
export async function buildInputsWithoutPostedRepeats(data, { isSamePicture, maxRounds = 6 }) {
  const samePictureAsPosted = new Set();
  const dropped = [];
  const unreadable = new Set();
  const checked = new Set();
  let inputs = buildDraftInputs(data);
  for (let round = 0; round < maxRounds; round += 1) {
    let foundThisRound = 0;
    for (const pick of offeredPhotoPicks(inputs)) {
      if (checked.has(pick.photoId)) continue;
      checked.add(pick.photoId);
      const { match, unreadable: cannotRead } = await isSamePicture(pick);
      if (cannotRead) unreadable.add(pick.media[0]);
      if (!match) continue;
      // The id alone is enough: buildPhotoLedger retires the whole photo group with it.
      samePictureAsPosted.add(pick.photoId);
      dropped.push({ photoId: pick.photoId, match });
      foundThisRound += 1;
    }
    if (!foundThisRound) return { inputs, dropped, unreadable: [...unreadable], exhausted: false };
    inputs = buildDraftInputs({ ...data, samePictureAsPosted });
  }
  return { inputs, dropped, unreadable: [...unreadable], exhausted: true };
}
