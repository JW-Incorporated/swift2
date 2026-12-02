// Is a library photo's `alt` a description of the picture, or a title pasted in
// its place? Alt text is what a blind fan hears on Instagram, X and Facebook
// (lib/platforms.mjs sends the one string to all three), so a file name, a news
// headline or a post title tells them nothing about the photograph.
//
// The importers are where a title gets in: they fill `alt` from whatever text the
// source has (a Commons page title, an Openverse title, an article headline, a
// Reddit post title, a site item title, a video title), because they never see the
// image. A draft must copy the library's `alt` exactly
// (queue-schema.mjs validatePhotoInventoryBinding), so the library entry is the
// one place to get it right.
//
// Deterministic on purpose: this decides "is it a title", never "is it a good
// description" — that still takes someone looking at the photo.

import { canonicalPhotoId, isUnshippablePhotoEntry } from './photo-library.mjs';

/** Below this an alt cannot say who, what and where; every real description in the library is longer. */
export const MIN_ALT_CHARS = 40;

/** Every importer cuts its source text with `.slice(0, 200)`; an alt exactly this long that stops mid-sentence is that cut. */
const IMPORTER_SLICE_CHARS = 200;

/** Alt text the importers build from a title, keyed by the reason reported. */
const IMPORTER_TEMPLATES = [
  ['file-title-template', /^taylor swift photo(:| from (wikimedia commons|openverse)\b)/i],
  ['headline-template', /^taylor swift (in the news:|press photo\b)/i],
  ['post-title-template', /^fan photo from the eras tour, shared on r\//i],
  ['item-title-template', /^taylor swift: /i],
  ['video-title-template', /^still from taylor swift's official /i],
];

const REASON_TEXT = {
  'too-short': `is shorter than ${MIN_ALT_CHARS} characters`,
  'file-title': "is the source file's name",
  'ends-in-counter': 'ends in a file counter such as "(3)" or "-581"',
  'file-title-template': 'is an importer placeholder wrapped round a file title',
  'headline-template': 'is a news headline, not the picture',
  'post-title-template': 'is a Reddit post title, not the picture',
  'item-title-template': 'is a site item title, not the picture',
  'video-title-template': 'names the video the still came from, not what the frame shows',
  'multi-line': 'is a pasted page description (it contains a line break)',
  'cut-off': `is a pasted page description cut off at ${IMPORTER_SLICE_CHARS} characters`,
  'shared-caption': 'is word for word the alt of a different photograph, so it describes neither',
};

const normalize = (text) =>
  String(text ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Drops number runs of 6+ digits (Flickr photo ids, Commons upload ids) so "Name (3) (23868310930)" compares as "Name (3)". */
const withoutLongIds = (normalized) => normalized.replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The human-readable file name at the end of a source URL: "File:" prefix,
 * extension and underscores removed, percent-escapes decoded. Empty when the
 * URL has no file-like last segment.
 */
export function sourceFileTitle(source) {
  let pathname;
  try {
    pathname = new URL(source).pathname;
  } catch {
    return '';
  }
  const last = pathname.split('/').filter(Boolean).pop() ?? '';
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // A stray "%" in a file name — compare the raw segment instead.
  }
  return name
    .replace(/^File:/i, '')
    .replace(/\.(jpe?g|png|webp|gif|tiff?)$/i, '')
    .replace(/[_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';

/** True when the text ends in a counter, not a word: "(3)", "-581", "_1006", "#2", or a bare number that is neither a year nor a day of the month. */
function endsInCounter(alt) {
  const text = alt.trim().replace(/[.\s]+$/, '');
  if (/\(\d+\)$/.test(text)) return true;
  if (/[-_#]\s?\d+$/.test(text)) return true;
  const bare = text.match(/(\S+)\s(\d+)$/);
  if (!bare) return false;
  return !/^(19|20)\d\d$/.test(bare[2]) && !new RegExp(`^${MONTH}$`, 'i').test(bare[1]);
}

/**
 * Why `alt` is a title and not a description, or `null` when it is not one.
 * `source` is the entry's source URL; its file name is what "file-title" compares against.
 */
export function titleLikeAltReason(alt, source) {
  if (typeof alt !== 'string' || alt.trim() === '') return null; // a missing alt is validatePhotoEntry's finding
  const text = alt.trim();
  for (const [reason, pattern] of IMPORTER_TEMPLATES) if (pattern.test(text)) return reason;
  // One or two sentences never need a line break; a pasted Commons/Flickr page description does.
  if (/[\r\n]/.test(text)) return 'multi-line';
  if (text.length === IMPORTER_SLICE_CHARS &&!/[.!?"”')]$/.test(text)) return 'cut-off';
  const fileTitle = withoutLongIds(normalize(sourceFileTitle(source)));
  const altKey = withoutLongIds(normalize(text));
  // Equal, or a cut-off copy (the importers slice a long title to 200 characters).
  if (fileTitle && altKey && (altKey === fileTitle || (altKey.length >= 12 && fileTitle.startsWith(altKey)))) return 'file-title';
  if (endsInCounter(text)) return 'ends-in-counter';
  if (text.length < MIN_ALT_CHARS) return 'too-short';
  return null;
}

/**
 * `id -> reason` for every entry in `photos` whose alt is a title. Adds the one
 * case only the whole library shows: two different photographs carrying the
 * same alt word for word (a batch upload's shared page description). An
 * Instagram-ready variant and its original are one photograph, so they share an
 * alt by design and never count against each other.
 */
export function titleLikeAlts(photos) {
  const keyOf = (photo) => (typeof photo?.alt === 'string' ? photo.alt.trim() : '');
  const photographsByAlt = new Map();
  for (const photo of photos) {
    const key = keyOf(photo);
    if (!key) continue;
    if (!photographsByAlt.has(key)) photographsByAlt.set(key, new Set());
    photographsByAlt.get(key).add(canonicalPhotoId(photo));
  }
  const found = new Map();
  for (const photo of photos) {
    const reason = titleLikeAltReason(photo?.alt, photo?.source) ?? (photographsByAlt.get(keyOf(photo))?.size > 1 ? 'shared-caption' : null);
    if (reason) found.set(photo.id, reason);
  }
  return found;
}

/**
 * Splits sourced `candidates` into those the library gate would accept and
 * those it would refuse, judged against the library they would join. Run by
 * concert-photo-sourcing.yml BEFORE its per-run cap, so a photo that cannot be
 * imported never takes the slot of one that can. A candidate the pool can never
 * offer (an official-video still, #7111) is kept: no draft can carry its alt,
 * and its video is already in the frames ledger, so dropping it here would lose
 * it for good.
 */
export function describableCandidates(candidates, libraryPhotos = []) {
  const incoming = new Set(candidates.map((candidate) => candidate.id));
  const reasons = titleLikeAlts([...libraryPhotos.filter((photo) => !incoming.has(photo.id)), ...candidates]);
  const kept = [];
  const held = [];
  for (const candidate of candidates) {
    const reason = isUnshippablePhotoEntry(candidate) ? null : reasons.get(candidate.id);
    if (reason) held.push({ id: candidate.id, reason });
    else kept.push(candidate);
  }
  return { kept, held };
}

/** One log line for a sourcing run: how many candidates `describableCandidates` held, by reason. */
export function heldSummary(held) {
  const counts = new Map();
  for (const { reason } of held) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  const byReason = [...counts].map(([reason, count]) => `${reason} ${count}`).join(', ');
  return `${held.length} new candidate(s) not imported: their alt text is a title, not a description of the picture (${byReason}).`;
}

/** The sentence a validator prints for a `titleLikeAltReason`. */
export function describeTitleLikeAlt(reason) {
  return `alt ${REASON_TEXT[reason] ?? 'is a title'} — say what the photograph shows (who, doing what, where, what she is wearing or playing) in one or two plain sentences of ${MIN_ALT_CHARS}+ characters`;
}
