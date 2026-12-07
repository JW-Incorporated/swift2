// The photo ledger behind lesson L001 ("a photograph that has shipped is
// ineligible"), computed deterministically BEFORE Tree's model starts (Bots v2
// W8, docs/decisions.md 2026-09-30).
//
// Why this exists: `select-photo.mjs` ranks by `social/posted/` alone, so a
// draft waiting in an open PR is invisible to it — and its tie-break is a
// stable id sort, so every day's draft got the SAME photo (six open draft PRs
// held `fearless-inglewood-2023` x3 and `reputation-inglewood-2023` x2, which
// is exactly the "re-used picture" the owner rejected). The model could only
// find the truth by diffing every open PR, a turn-burning loop. Here the
// ledger is posted + queued + open-PR drafts, and the pick is handed over.
import { canonicalPhotoId, isUnknownCredit, isUnshippablePhotoEntry, validatePhotoEntry } from './photo-library.mjs';

/** Tags that describe a venue/format/year rather than an era. */
const NON_ERA_TAGS = new Set(['eras-tour', 'fan-photo', 'concert', 'inglewood', 'minneapolis', 'arlington', 'acoustic', '2007', '2009']);

export function eraTagsOf(entry) {
  return (Array.isArray(entry?.tags) ? entry.tags : []).filter((tag) => !NON_ERA_TAGS.has(tag));
}

/**
 * The library id a queue/posted item is bound to, by `photoId` or by its media path.
 * An Instagram-ready variant resolves to its ORIGINAL's id (make-ig-variants.mjs):
 * the two are one photograph, so using either counts as using both (L001).
 */
export function photoIdOf(item, library) {
  if (typeof item?.photoId === 'string' && item.photoId.trim()) {
    const id = item.photoId.trim();
    return canonicalPhotoId(library.find((entry) => entry.id === id)) ?? id;
  }
  const media = Array.isArray(item?.media) ? item.media : [];
  const entry = library.find((e) => media.includes(e.mediaPath));
  return entry ? canonicalPhotoId(entry) : null;
}

/**
 * `sources`: `{ posted, queue, openDrafts }`, each an array of `{ ref, data }`
 * (`data` = the parsed queue/posted item). Returns the ineligible ids with
 * where each is held, and the eligible library entries (valid, never used and,
 * when `igUsable` (a Set of ids) is given, Instagram-acceptable — see
 * photo-dimensions.mjs; every pair needs an IG half).
 *
 * `samePictureAsPosted` (a Set of library ids, #7275): photos that are the SAME
 * PICTURE as an image already posted though no draft ever named them — a second
 * shot of the same frame under its own id, which `used` cannot see because it
 * matches by id and media path. check-drafts rejects those by perceptual
 * fingerprint at merge time (image-reuse.mjs, #5990), so offering one burns a
 * whole draft turn; they are dropped here instead. Ids are matched on the entry
 * AND its canonical original, so one half of a photo/variant pair excludes both.
 */
export function buildPhotoLedger(library, { posted = [], queue = [], openDrafts = [] } = {}, { igUsable = null, samePictureAsPosted = null } = {}) {
  const used = new Map();
  for (const [kind, list] of [['posted', posted], ['queue', queue], ['open-pr', openDrafts]]) {
    for (const { ref, data } of list) {
      const id = photoIdOf(data, library);
      if (!id) continue;
      if (!used.has(id)) used.set(id, []);
      used.get(id).push({ kind, ref });
    }
  }
  // Valid AND actually shippable: an entry check-drafts can never accept (a
  // rehosted-video-thumbnail credit/source — the official-video stills, #7111)
  // is not a candidate at all. It stays in `byId`, and `used` is still computed
  // over the whole library, so attribution and variant lookups are unaffected.
  const valid = library.filter((entry) => validatePhotoEntry(entry).length === 0 && !isUnshippablePhotoEntry(entry));
  const unused = valid.filter((entry) => !used.has(canonicalPhotoId(entry)));
  // Never-used by id AND not a second copy of something already posted (#7275).
  const repeats = samePictureAsPosted ?? new Set();
  // A repeat is a property of the PHOTOGRAPH, not the file: one id in the set
  // retires the original AND its padded variants (they are one picture, L001).
  const repeatRoots = new Set([...repeats].map((id) => canonicalPhotoId(library.find((entry) => entry.id === id)) ?? id));
  const isRepeat = (entry) => repeats.has(entry.id) || repeatRoots.has(canonicalPhotoId(entry));
  const fresh = unused.filter((entry) => !isRepeat(entry));
  const eligible = igUsable ? fresh.filter((entry) => igUsable.has(entry.id)) : fresh;
  // An original outside the IG window whose variant is drawable is not blocked — the variant stands in for it.
  const hasDrawableVariant = (entry) => eligible.some((e) => e.variantOf === entry.id);
  // Counted over `fresh`, not `unused`: a same-picture repeat is not an aspect-ratio problem.
  const igBlockedUnused = fresh.filter((entry) => !eligible.includes(entry) && !hasDrawableVariant(entry)).length;
  const samePictureDropped = unused.filter((entry) => isRepeat(entry) && !entry.variantOf).map((entry) => entry.id);
  return { used, eligible, total: valid.filter((entry) => !entry.variantOf).length, igBlockedUnused, samePictureDropped, byId: new Map(library.map((entry) => [entry.id, entry])) };
}

const toPick = (entry, byId) => ({
  photoId: entry.id,
  media: [entry.mediaPath],
  ...(isUnknownCredit(entry.credit) ? {} : { mediaCredit: entry.credit }),
  mediaSource: entry.source,
  altText: [entry.alt],
  eraTags: eraTagsOf(entry),
  // An IG-ready variant: the pair may share it, or the X half may use the original (X has no aspect gate).
  ...(entry.variantOf ? { variantOf: entry.variantOf, ...(byId?.get(entry.variantOf) ? { xOriginal: { photoId: entry.variantOf, media: [byId.get(entry.variantOf).mediaPath] } } : {}) } : {}),
});

/** Content words of a text: lowercase, de-duplicated, one-to-three-letter noise dropped. */
const wordsOf = (text) => new Set((String(text ?? '').toLowerCase().match(/[a-z0-9’']+/g) ?? []).filter((w) => w.length >= 4));

/** Tag words that say where a photo CAME FROM, not what it shows — never a subject match. */
const PROVENANCE_TAG_WORDS = new Set(['site', 'press', 'photo', 'photos', 'video', 'official', 'reddit', 'wikimedia', 'openverse', 'frame', 'frames']);
/** A vocabulary word in more than this share of the candidates' altTexts says nothing about WHICH photo fits. */
const COMMON_WORD_SHARE = 0.2;

/**
 * How well each candidate's own `alt` matches what the beat is ABOUT, as a count
 * of shared subject words (#7245: photos were picked by era and aspect ratio
 * alone, so the picture never earned its place in the post).
 *
 * Only the vocabulary the library describes its own photographs BY counts — the
 * words of its tags: eras (`lover`, `evermore`, `midnights`), venues
 * (`inglewood`, `minneapolis`), formats (`acoustic`, `concert`), years. A beat
 * section is 2800 characters of prose and operational instructions, so matching
 * on any shared word at all scores on "that", "first" and "before"; and the alt
 * texts are one sentence each, so rarity across them cannot tell a function word
 * from a subject word either (both appear in a handful). The tag vocabulary can:
 * a beat that says "Lover" and a photo whose altText says "the Lover set" are
 * about the same thing. Two filters trim it — provenance words above, and any
 * word in more than COMMON_WORD_SHARE of the candidates' altTexts ("eras",
 * "tour"), which cannot discriminate between them.
 *
 * `keywordsOf` (../../marjorie/lib/growth-coverage.mjs) is deliberately not
 * reused: it answers a boolean over a one-line headline and collapses to the
 * first quoted phrase when there is one. This needs a score over a long section.
 *
 * No vocabulary word in common = 0 for every candidate, so a beat with no real
 * match keeps today's era-then-id order exactly.
 */
function subjectScores(entries, subject) {
  const subjectWords = wordsOf(subject);
  if (!subjectWords.size || !entries.length) return new Map();
  const vocabulary = new Set();
  for (const entry of entries) {
    for (const tag of Array.isArray(entry.tags) ? entry.tags : []) {
      for (const word of String(tag).toLowerCase().split(/[^a-z0-9]+/)) {
        if (word.length >= 4 && !PROVENANCE_TAG_WORDS.has(word)) vocabulary.add(word);
      }
    }
  }
  const altWords = entries.map((entry) => wordsOf(entry.alt));
  const ceiling = Math.max(1, Math.floor(entries.length * COMMON_WORD_SHARE));
  const keywords = [...subjectWords].filter((word) => vocabulary.has(word) && altWords.filter((set) => set.has(word)).length <= ceiling);
  return new Map(entries.map((entry, i) => [entry.id, keywords.filter((word) => altWords[i].has(word)).length]));
}

/**
 * Best-first order for an unconstrained (non-themed) beat: the calendar's own
 * hint (a missing credit never ranks a photo down — owner rule 2026-10-01), then the
 * photo whose altText is most about the beat's `subject` when any photo is
 * (#7245), then a photo with NO era tag
 * (era-tagged photos are the scarce ones themed beats need), then stable id.
 */
function rankForBeat(entries, hintId, subject = null) {
  const scores = subject ? subjectScores(entries, subject) : new Map();
  return [...entries].sort(
    (a, b) =>
      Number(b.id === hintId) - Number(a.id === hintId) ||
      (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) ||
      eraTagsOf(a).length - eraTagsOf(b).length ||
      a.id.localeCompare(b.id),
  );
}

/**
 * One distinct, never-used photo per beat (`beats`: `{ date, hintId?, subject? }`),
 * chronological. A beat with none left gets `photo: null` — the drafter
 * reports it rather than repeating a tile. `subject` (the beat's own heading and
 * section text) prefers a photo whose altText is about the same thing; without
 * one the order is unchanged.
 */
export function assignBeatPhotos(beats, ledger) {
  const taken = new Set();
  return beats.map((beat) => {
    const pool = ledger.eligible.filter((entry) => !taken.has(entry.id));
    // A hint naming an out-of-window original applies to its IG-ready variant (the original is never drawable).
    const hintId = beat.hintId ? (pool.find((entry) => entry.id === beat.hintId || entry.variantOf === beat.hintId)?.id ?? beat.hintId) : undefined;
    const [best] = rankForBeat(pool, hintId, beat.subject ?? null);
    if (best) taken.add(best.id);
    return { date: beat.date, photo: best ? toPick(best, ledger.byId) : null, ...(hintId && best?.id === hintId ? { fromCalendar: true } : {}) };
  });
}

/**
 * Per era tag in the library: how many SHIPPABLE photos exist / are still
 * unused, and the next one for a THEMED beat (`photoEra` required there), skipping ids
 * already handed to a calendar beat. `exhausted: true` = the beat cannot be
 * drafted without repeating a tile — defer it (L001), never reuse.
 *
 * `total` counts only entries a draft could ship, so an era whose whole
 * inventory is unshippable (`the-life-of-a-showgirl`, all 7 entries
 * official-video stills) reports `total: 0, exhausted: true` rather than
 * "7 exist, 0 unused" — the era key itself is still listed, so a themed beat
 * for it defers instead of reading `undefined` (#7111).
 */
export function eraAvailability(library, ledger, assignedIds = []) {
  const eras = new Map();
  for (const entry of library) for (const tag of eraTagsOf(entry)) eras.set(tag, true);
  const out = {};
  for (const tag of [...eras.keys()].sort()) {
    const all = library.filter((entry) => !entry.variantOf && !isUnshippablePhotoEntry(entry) && eraTagsOf(entry).includes(tag));
    const free = ledger.eligible.filter((entry) => eraTagsOf(entry).includes(tag) && !assignedIds.includes(entry.id));
    const [next] = rankForBeat(free);
    out[tag] = { total: all.length, unused: free.length, exhausted: free.length === 0, next: next ? toPick(next, ledger.byId) : null };
  }
  return out;
}
