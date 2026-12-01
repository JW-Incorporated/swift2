#!/usr/bin/env node
// Schema gate for social/queue/**.json. Runs in CI (npm run validate:social,
// wired into .github/workflows/ci.yml's `build` job, which is the required
// check on main), so a malformed queue item fails on the PR that adds it
// instead of on the timeline at 23:00 UTC three attempts later.
//
// See lib/queue-schema.mjs for the rules and — importantly — for the
// evidence behind the X 280-character rule, which retroactively explains all
// eleven X items sitting in social/failed/.
//
// Also parses every file, so an unparseable JSON draft (a truncated write, a
// trailing comma) is caught here rather than crashing post-queue.mjs mid-run
// and taking the whole run's other posts down with it.
//
//   node scripts/social/validate-queue.mjs            # social/queue/
//   node scripts/social/validate-queue.mjs <dir>…     # explicit dirs
//
// Exits non-zero with a readable findings list if anything fails.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validatePhotoInventoryBinding, validateQueueItem } from './lib/queue-schema.mjs';
import { approvalStatus } from './lib/queue.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { parseLessons } from './lib/lessons.mjs';
import { canonicalPhotoId, isUnshippablePhotoEntry, validatePhotoEntry } from './lib/photo-library.mjs';
import { readLedger, validateLedgerEntries } from './lib/image-ledger.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const photoLibrary = JSON.parse(await readFile(path.join(ROOT, 'social', 'photo-library.json'), 'utf8')).photos;

/** 1.5 MB cap on library photos, enforced from the recorded `bytes` because the
 * auto-merge-content.yml Contents-API size check sees only the ~131-byte LFS
 * pointer (docs/decisions.md 2026-10-07). These eight pre-LFS entries predate
 * the cap and are grandfathered; do not add to this list. */
export const MAX_LIBRARY_PHOTO_BYTES = 1.5 * 1024 * 1024;
const OVERSIZE_GRANDFATHERED = new Set([
  'reddit-erastour-1ptssc4',
  'reddit-erastour-1q65hiz',
  'reddit-taylorswiftpictures-1nz3wbn',
  'reddit-taylorswiftpictures-1pm1yly',
  'reddit-taylorswiftpictures-1pphafw',
  'reddit-taylorswiftpictures-1qgb3m8',
  'reddit-taylorswiftpictures-1r38qiv',
  'speaknow-inglewood-2023',
]);

/** Validates every social/photo-library.json entry with validatePhotoEntry.
 * The library auto-merges from the concert-photo-sourcing bot (docs/decisions.md
 * 2026-10-06), so CI is its only reviewer. Returns `id: reason` strings. */
export function validatePhotoLibrary(photos) {
  if (!Array.isArray(photos)) return ['photo-library.json: `photos` must be an array'];
  return photos.flatMap((photo, i) => {
    const findings = validatePhotoEntry(photo ?? {});
    // Photos are Git LFS pointers in CI, so every tool relies on these recorded
    // file facts instead of reading the binary (docs/decisions.md 2026-10-07).
    if (!/^[0-9a-f]{64}$/.test(photo?.sha256 ?? '')) findings.push('sha256 is required (64 hex chars of the stored file)');
    for (const key of ['width', 'height', 'bytes']) {
      if (!Number.isInteger(photo?.[key]) || photo[key] <= 0) findings.push(`${key} is required (positive integer recorded at import)`);
    }
    if (photo?.bytes > MAX_LIBRARY_PHOTO_BYTES && !OVERSIZE_GRANDFATHERED.has(photo.id)) {
      findings.push(`bytes ${photo.bytes} is over the ${MAX_LIBRARY_PHOTO_BYTES}-byte (1.5MB) library photo cap — normalize/downscale before import`);
    }
    return findings.map((finding) => `${photo?.id ?? `#${i}`}: ${finding}`);
  }).concat(unlinkedDuplicateFindings(photos));
}

/**
 * Two shippable entries citing the SAME `source` file are the same photograph,
 * so one of them must carry `duplicateOf` (or `variantOf`) — otherwise the
 * pre-compute ledger counts the second as never-used and re-offers it every run
 * until check-drafts' perceptual same-picture check (#5990) rejects it (#7251).
 *
 * The importers dedupe on `sha256`, which a copy recompressed or cropped at
 * another size slips past, so this cross-entry invariant is CI's only chance to
 * catch the next one: the library auto-merges from the photo-sourcing bot.
 * Unshippable entries are exempt — the official-video stills are many genuinely
 * different frames of one `watch?v=` URL, and no draft can ship them anyway (#7111).
 * A `duplicateOf` chain is refused too, because `canonicalPhotoId` resolves one level.
 */
export function unlinkedDuplicateFindings(photos) {
  const shippable = photos.filter((photo) => photo?.id && photo.source && !isUnshippablePhotoEntry(photo));
  const byId = new Map(shippable.map((photo) => [photo.id, photo]));
  const findings = [];
  const bySource = new Map();
  for (const photo of shippable) {
    const key = String(photo.source).trim();
    if (!bySource.has(key)) bySource.set(key, []);
    bySource.get(key).push(photo);
    const target = photo.duplicateOf && byId.get(photo.duplicateOf.trim());
    if (target?.duplicateOf) findings.push(`${photo.id}: duplicateOf points at ${target.id}, which is itself a duplicate — point it at the original instead`);
  }
  for (const [source, group] of bySource) {
    const roots = [...new Set(group.map((photo) => canonicalPhotoId(photo)))];
    if (roots.length < 2) continue;
    findings.push(
      `${roots.slice(1).join(', ')}: the same source file as ${roots[0]} (${source}) but not linked to it — ` +
        'the same picture must never be offered twice (#7251). Add `"duplicateOf": "' + roots[0] + '"` to the redundant entry, ' +
        'or correct its `source` if it really is a different file.',
    );
  }
  return findings;
}

/** Reads `<root>/social/lessons.md` and returns its active rule ids —
 * exported so a test can point it at a fixture ledger under a temp root
 * without touching the real repo file (Tree Overhaul T5). A missing file
 * (never expected once this PR lands, but cheap to guard) reads as "no
 * active rules" rather than failing CI. */
export async function readActiveLessonIds(root = ROOT) {
  let markdown;
  try {
    markdown = await readFile(path.join(root, 'social', 'lessons.md'), 'utf8');
  } catch {
    return [];
  }
  return parseLessons(markdown).active.map((rule) => rule.id);
}

/** Validates every *.json in `dir`. `failures` are hard CI failures;
 * `warnings` (unstamped drafts — see below) never are. `activeLessonIds`
 * (Tree Overhaul T5) defaults to `[]`, preserving pre-T5 behavior when a
 * caller (a test, say) does not pass one. */
export async function validateDir(dir, activeLessonIds = []) {
  let files;
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
  } catch {
    return { checked: 0, failures: [], warnings: [] };
  }

  const failures = [];
  const warnings = [];
  for (const file of files.sort()) {
    const full = path.join(dir, file);
    const raw = await readFile(full, 'utf-8');
    let data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      failures.push({ file, findings: [`unparseable JSON: ${err.message ?? err}`] });
      continue;
    }
    const findings = [...validateQueueItem(data, { activeLessonIds }), ...validatePhotoInventoryBinding(data, photoLibrary)];
    if (findings.length) failures.push({ file, findings });
    // docs/social/RULINGS-SOCIAL.md A6 ("validate-queue prints unstamped drafts as
    // warnings") — every draft legitimately arrives with no `approval` at
    // all (it's only written by the merge-triggered stamper, AFTER this
    // PR merges), so this is a WARNING, never a hard failure; it never adds
    // to `failures`/the non-zero exit. This is exactly the list that would
    // have named the four pre-gate drafts on #4090 before A1 deleted them.
    // A v4 tree-auto stamp is recognised here too (shape + content hash; the
    // signature is the poster's job) so a stamped tree/draft/* PR shows no warning.
    const approval = approvalStatus(data, { approvers: SOCIAL_APPROVERS });
    if (!approval.ok) warnings.push({ file, reason: approval.reason });
  }
  return { checked: files.length, failures, warnings };
}

/**
 * A file name may live in exactly one of social/queue|posted|failed. Issue
 * #6110: the poster's stale rule retired three items into social/failed/ that
 * had already posted (their queue fold-back was the thing stuck past 48h, not
 * the post), so the same name sat in posted/ and failed/ at once and the
 * weekly scorecard counted a shipped post as a delivery failure. post-queue.mjs
 * no longer makes that move (#5857) and rolling-view.mjs drops a queue copy
 * whose name already posted, but nothing on main ever said the overlap was
 * illegal — this is that invariant, in the required `build` check, so a
 * recurrence reddens the state PR that introduces it instead of quietly
 * skewing the metrics. `dirs` maps dir name -> file names.
 */
export function validateLedgersDisjoint(dirs) {
  const names = Object.entries(dirs);
  const findings = [];
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const [a, aFiles] = names[i];
      const [b, bFiles] = names[j];
      for (const file of [...aFiles].filter((f) => bFiles.includes(f)).sort()) {
        findings.push(`${file} is in both social/${a}/ and social/${b}/ — one item, one state; keep the true record and delete the other (re-queue only under a new file name)`);
      }
    }
  }
  return findings;
}

const jsonNamesIn = async (dir) => {
  try {
    return (await readdir(path.join(ROOT, 'social', dir))).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
};

async function main() {
  const dirs = process.argv.slice(2).map((d) => (path.isAbsolute(d) ? d : path.resolve(ROOT, d)));
  if (!dirs.length) dirs.push(path.join(ROOT, 'social', 'queue'));
  const activeLessonIds = await readActiveLessonIds();

  let checked = 0;
  let failed = 0;
  let unstamped = 0;
  for (const dir of dirs) {
    const result = await validateDir(dir, activeLessonIds);
    checked += result.checked;
    failed += result.failures.length;
    unstamped += result.warnings.length;
    for (const { file, findings } of result.failures) {
      console.error(`\nFAIL ${path.relative(ROOT, path.join(dir, file)).replace(/\\/g, '/')}`);
      for (const finding of findings) console.error(`  - ${finding}`);
    }
    for (const { file, reason } of result.warnings) {
      console.warn(`WARN ${path.relative(ROOT, path.join(dir, file)).replace(/\\/g, '/')} — unstamped draft (will not post until a founder merge stamps it): ${reason}`);
    }
  }

  const libraryFindings = validatePhotoLibrary(photoLibrary);
  if (libraryFindings.length) {
    console.error('\nFAIL social/photo-library.json');
    for (const finding of libraryFindings) console.error(`  - ${finding}`);
    console.error(`\nvalidate-queue: ${libraryFindings.length} photo-library finding(s) — see above.`);
    process.exit(1);
  }

  const ledgerFindings = validateLedgerEntries(await readLedger(ROOT));
  if (ledgerFindings.length) {
    console.error('\nFAIL social/posted-images.json');
    for (const finding of ledgerFindings) console.error(`  - ${finding}`);
    process.exit(1);
  }

  const overlapFindings = validateLedgersDisjoint({
    queue: await jsonNamesIn('queue'),
    posted: await jsonNamesIn('posted'),
    failed: await jsonNamesIn('failed'),
  });
  if (overlapFindings.length) {
    console.error('\nFAIL social/queue|posted|failed overlap');
    for (const finding of overlapFindings) console.error(`  - ${finding}`);
    process.exit(1);
  }

  if (failed) {
    console.error(`\nvalidate-queue: ${failed} of ${checked} queue item(s) are invalid — see above.`);
    process.exit(1);
  }
  console.log(`validate-queue: ${checked} queue item(s) OK (${unstamped} unstamped — see warnings above).`);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch((err) => {
    console.error(`validate-queue: crashed: ${err.stack ?? err}`);
    process.exit(1);
  });
}
