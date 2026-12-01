// Deterministic, attribution-preserving selection for the social photo corpus.
// A photo that has been used recently is ranked behind less-used options, but
// never made ineligible: a finite library must still be able to serve a valid
// paired campaign after every entry has appeared.

const linkedPhotoId = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/**
 * The id of the PHOTOGRAPH an entry depicts — its own id, unless the entry is
 * an Instagram-ready padded copy of another (`variantOf`) or a second copy of a
 * picture the library already holds under a different id (`duplicateOf`).
 *
 * `duplicateOf` exists because the importers dedupe on `sha256`, which a
 * re-import recompressed at another size slips straight past: `wikimedia-3214601`
 * and `debut-live-2007-4` are one Wikimedia file at one size and 57KB vs 225KB,
 * so the ledger called the second one never-used and re-offered it every run
 * until check-drafts' perceptual same-picture check (#5990) rejected it (#7251).
 * Collapsing it here makes the whole L001 machinery — the pre-compute ledger,
 * `samePhotoPaths`, per-photo history — treat the pair as the one photograph it is.
 *
 * `duplicateOf` is resolved before `variantOf` so a variant of a duplicate still
 * lands on the one original; both must name a non-duplicate entry, which
 * `validatePhotoLibrary` enforces across the library.
 */
export const canonicalPhotoId = (entry) => linkedPhotoId(entry?.duplicateOf) ?? linkedPhotoId(entry?.variantOf) ?? entry?.id;

/**
 * True when a credit names no photographer: absent, null, blank, "unknown" or
 * "u/unknown via r/…". An unknown credit is allowed (owner, chat, 2026-10-01,
 * docs/social/guardrails.md row 2) — the post simply carries no credit line and
 * never prints "unknown". A KNOWN credit always ships with the post.
 */
export function isUnknownCredit(credit) {
  return typeof credit !== 'string' || credit.trim() === '' || /\bunknown\b/i.test(credit);
}

/**
 * A rehosted video thumbnail can never be `mediaKind: "photo"` (#3584 ruling,
 * docs/decisions.md 2026-09-05): `check-drafts.mjs` hard-fails any photo tile
 * whose `mediaCredit`/`mediaSource` matches this. It lives HERE, not in the
 * checker, so the POOL applies the same test the GATE does — see
 * `isUnshippablePhotoEntry` below (#7111).
 */
export const VIDEO_THUMBNAIL_CREDIT_RE = /thumbnail|youtube|video/i;

/**
 * True when a library entry can never pass the gate above, so no draft built
 * from it can ever ship. `photo-ledger.mjs`'s `toPick` maps `credit` ->
 * `mediaCredit` and `source` -> `mediaSource`, so testing the entry's own
 * fields is the checker's test applied one step earlier.
 *
 * Why the pool needs it (#7111): the 147 official-video stills imported under
 * the 2026-10-07 "frames yes" decision carry credit "Taylor Swift (official
 * video)" and a youtube.com watch URL, which this regex matches. They were
 * valid, never-used library entries, so the ledger ranked them into
 * `eligible` — and for `the-life-of-a-showgirl` (all 7 entries are stills)
 * they were the ONLY candidates, so every current-era beat drew a photo
 * check-drafts then refused. Offering an unshippable pick burns a drafting
 * brief; reporting the era exhausted defers the beat instead (L001).
 *
 * This does NOT decide whether official-video stills may ship — that is the
 * open founder-level collision between #3584 and "frames yes". It only stops
 * the pool from offering what the gate, as it stands today, always refuses.
 */
export function isUnshippablePhotoEntry(entry) {
  return VIDEO_THUMBNAIL_CREDIT_RE.test(`${entry?.credit ?? ''} ${entry?.source ?? ''}`);
}

/** A draft's `mediaCredit` matches its library entry's `credit`: identical, or both unknown (the draft then omits it). */
export function creditsMatch(draftCredit, libraryCredit) {
  return draftCredit === libraryCredit || (isUnknownCredit(draftCredit) && isUnknownCredit(libraryCredit));
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validatePhotoEntry(entry) {
  const findings = [];
  if (!entry || typeof entry !== 'object') return ['entry must be an object'];
  if (typeof entry.id !== 'string' || entry.id.trim() === '') findings.push('id is required');
  if (typeof entry.mediaPath !== 'string' || !entry.mediaPath.startsWith('/social/library/photos/')) {
    findings.push('mediaPath must point to /social/library/photos/');
  }
  if (entry.credit !== undefined && entry.credit !== null && typeof entry.credit !== 'string') findings.push('credit, if present, must be a string (omit it when the photographer is unknown)');
  if (!isHttpUrl(entry.source)) findings.push('source must be an http(s) URL');
  // docs/social/RULINGS-SOCIAL.md A3/B2 — alt text is written ONCE per library entry
  // (the photo never changes per post), never per draft, so it must exist
  // here before any draft can bind to this entry at all.
  if (typeof entry.alt !== 'string' || entry.alt.trim() === '') findings.push('alt is required — write the accessibility description once here (RULINGS-SOCIAL A3)');
  // Fable ruling, kanban t_75ec7106 (2026-09-10, PR #4062 review round 2): a
  // library entry carrying a blank/whitespace-only tags[] entry would let a
  // caller-supplied blank requiredTags value in selectSocialPhoto's
  // era-filtering ACCIDENTALLY match it — the fail-closed guarantee that fix
  // depends on ("real photo tags are never blank") was an asserted, unchecked
  // invariant. Enforcing it here, at the source, means it can never reach
  // `eligible` in the first place, so selectSocialPhoto itself needs no
  // defensive change.
  if (entry.tags !== undefined) {
    if (!Array.isArray(entry.tags) || entry.tags.some((tag) => typeof tag !== 'string' || tag.trim() === '')) {
      findings.push('tags entries must be non-blank strings');
    }
  }
  // `venue`/`date` (kanban t_e1d26de7, 2026-09-22 — pool-expansion pipeline,
  // per-concert coverage): optional per-photo identifiers of the specific
  // show a photo came from, so `photo-coverage.mjs` can report concentration
  // by concert rather than only by era. Kept optional and loosely typed —
  // older/era-only entries (the original 10) remain valid without them.
  if (entry.venue !== undefined && (typeof entry.venue !== 'string' || entry.venue.trim() === '')) {
    findings.push('venue, if present, must be a non-blank string');
  }
  if (entry.date !== undefined) {
    const dateMs = new Date(entry.date).getTime();
    if (typeof entry.date !== 'string' || !Number.isFinite(dateMs)) {
      findings.push('date, if present, must be a parseable date string (e.g. YYYY-MM-DD)');
    }
  }
  // `variantOf` (Bots v2 W10): an Instagram-ready padded copy of another entry (make-ig-variants.mjs).
  if (entry.variantOf !== undefined && (typeof entry.variantOf !== 'string' || entry.variantOf.trim() === '' || entry.variantOf === entry.id)) {
    findings.push('variantOf, if present, must be the id of a different library entry');
  }
  // `duplicateOf` (#7251): this entry is the same photograph as another entry, under a second id.
  if (entry.duplicateOf !== undefined && (typeof entry.duplicateOf !== 'string' || entry.duplicateOf.trim() === '' || entry.duplicateOf === entry.id)) {
    findings.push('duplicateOf, if present, must be the id of a different library entry');
  }
  return findings;
}

/** `mediaPath` plus the paths of every other entry that is the same photograph (original <-> its IG-ready variants). */
export function samePhotoPaths(mediaPath, allPhotos) {
  const entry = allPhotos.find((p) => p.mediaPath === mediaPath);
  if (!entry) return [mediaPath];
  const root = canonicalPhotoId(entry);
  return [...new Set([mediaPath, ...allPhotos.filter((p) => canonicalPhotoId(p) === root).map((p) => p.mediaPath)])];
}

/** Ids and media paths of every entry that is the same photograph as `entry` (itself, its original, its variants). */
function photoGroup(entry, allPhotos) {
  const root = canonicalPhotoId(entry);
  const members = allPhotos.filter((p) => canonicalPhotoId(p) === root || p.id === entry.id);
  return { ids: new Set(members.map((p) => p.id)), paths: new Set(members.map((p) => p.mediaPath)) };
}

function historyFor(entry, history, allPhotos) {
  const { ids, paths } = photoGroup(entry, allPhotos);
  return history.filter((record) => ids.has(record?.photoId) || (Array.isArray(record?.media) && record.media.some((m) => paths.has(m))));
}

function timestamp(value) {
  const valueMs = new Date(value).getTime();
  return Number.isFinite(valueMs) ? valueMs : 0;
}

/**
 * True when a photo entry is thematically eligible for a draft that requires
 * one of `requiredTags` (e.g. the post's era). A photo qualifies when its own
 * `tags` array contains ANY of the required tags — a photo can legitimately
 * carry more than one (`["lover", "eras-tour", "minneapolis"]`), and a themed
 * draft only needs the era/theme tag to be among them, not an exact match.
 */
export function photoMatchesRequiredTags(entry, requiredTags) {
  if (!requiredTags.length) return true;
  return Array.isArray(entry.tags) && entry.tags.some((tag) => requiredTags.includes(tag));
}

/**
 * Picks the least-used photo, then the longest-unseen, then a stable
 * id tie-breaker. This is deliberately total over a non-empty valid library:
 * reuse improves diversity but can never halt an otherwise valid calendar —
 * AS LONG AS the theme/era is not constrained (see `requiredTags` below).
 *
 * `options.requiredTags` (2026-09-10, kanban t_75ec7106 — the 2026-09-09
 * reputation/snake post that shipped a Lover-era tour photo): when the
 * caller names the draft's target era/theme (from the post's `campaign` or
 * lens/egg node, e.g. `["reputation"]`), selection is FIRST filtered to only
 * photos whose `tags` include one of those values — least-used/longest-unseen
 * then breaks ties only WITHIN that matching set. A picture with nothing to
 * do with the post is worse than no picture at all, so this is a real filter,
 * not a soft preference: if the filtered pool is empty, this returns `null`
 * (distinct from an empty *library*, which is also `null` — callers that
 * care about the difference should check `library.length` themselves) and
 * the caller MUST treat that as a hard failure to source/queue the draft,
 * never silently fall back to an off-era photo. See check-drafts.mjs and
 * select-photo.mjs for the two call sites that enforce this.
 */
export function selectSocialPhoto(library, history = [], options = {}) {
  const eligible = library.filter((entry) => validatePhotoEntry(entry).length === 0);
  if (!eligible.length) return null;

  const requiredTags = Array.isArray(options.requiredTags)
    ? options.requiredTags.map((tag) => (typeof tag === 'string' ? tag.trim() : tag)).filter((tag) => tag !== undefined && tag !== null)
    : [];

  // A caller that explicitly passes a blank/whitespace-only tag (as opposed
  // to omitting requiredTags entirely) meant to constrain selection and got
  // it wrong — treat it as "no photo can satisfy this" (fail closed, same as
  // any other unmatched era) rather than silently discarding it and falling
  // through to the unconstrained, match-everything behavior (Codex review
  // round 1, kanban t_75ec7106: `--era '   '` was quietly selecting from the
  // whole library). Real photo tags are never blank, so a blank required tag
  // can never match and the pool below will correctly come up empty.
  const pool = requiredTags.length ? eligible.filter((entry) => photoMatchesRequiredTags(entry, requiredTags)) : eligible;
  if (!pool.length) return null;

  // `options.allPhotos` (Bots v2 W10): the FULL library when `library` is a filtered subset, so an IG-ready
  // variant and its original share one use history even when only one of them is a candidate.
  const allPhotos = Array.isArray(options.allPhotos) ? options.allPhotos : library;
  const ranked = pool
    .map((entry) => {
      const uses = historyFor(entry, history, allPhotos);
      const lastUsedAt = uses.reduce((latest, use) => Math.max(latest, timestamp(use.postedAt)), 0);
      return { entry, useCount: uses.length, lastUsedAt };
    })
    .sort((a, b) => a.useCount - b.useCount || a.lastUsedAt - b.lastUsedAt || a.entry.id.localeCompare(b.entry.id));

  const selected = ranked[0];
  return {
    ...selected.entry,
    reused: selected.useCount > 0,
    useCount: selected.useCount,
    lastUsedAt: selected.lastUsedAt ? new Date(selected.lastUsedAt).toISOString() : null,
  };
}
