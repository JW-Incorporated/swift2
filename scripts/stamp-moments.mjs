// The stamper: writes down the names nobody should have to remember to write
// (spec docs/specs/2026-12-12-findable-pages.md §3.4). It is deterministic and
// runs in the Vault Run's publish job before "vault: regenerate"; by hand it is
// `npm run stamp:moments`.
//
//   - A row without a slug gets the one the rule gives its headline
//     (scripts/lib/story-slug.mjs), written as a literal so it never moves.
//   - A row that is new against the base and carries a slug that cannot be used
//     (malformed, taken by another story or a video, or a retired name) gets the
//     rule's slug instead.
//   - An id or slug the base published that would stop working gets an alias in
//     the story ledger, when the row can still be told apart.
// It never touches an era claimed in .github/content-ownership.json, never
// edits anything but `slug` lines and ledger aliases, and re-imports every file
// it is about to write: if a row differs in any other way, nothing is written.
//
//   node scripts/stamp-moments.mjs [--base <ref>] [--check]
//   --check   say what would be written and exit 1 if anything would be
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MANIFEST_FILE, fileEra, parseManifest } from './check-content-ownership.mjs';
import { baseRefFrom, loadBothTrees } from './check-story-urls.mjs';
import { runMain } from './lib/cli.mjs';
import { LEDGER_FILE, SEED_ROOT, loadLedger, namedMoments } from './lib/seed-moments.mjs';
import { sameRowsExcept, writeLedgerAliases, writeRowFields } from './lib/seed-row-writer.mjs';
import { missingAliases } from './lib/story-ledger-rules.mjs';
import { STORY_SLUG_RE } from './lib/story-slug.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Era files (`1989.mjs`) the fleet must leave alone. */
export function claimedFiles(manifest, files) {
  const claimed = new Set((manifest?.claims ?? []).map((claim) => claim.era));
  return new Set(files.filter((file) => claimed.has(fileEra(`supabase/seed/content/${file}`))));
}

/**
 * What a run would write: `{ slugs: [{ file, index, slug, was }], aliases:
 * [{ name, slug }] }`. Pure: `head` and `base` are loadTree() results.
 */
export function planStamp({ head, base, claimed = new Set() }) {
  const baseIds = new Set(base.moments.map((m) => m.id));
  const baseSlugs = new Set(base.moments.filter((m) => m.explicit).map((m) => m.slug));
  const ids = new Map(head.moments.map((m) => [m.id, m]));
  const retired = new Set([...Object.keys(head.ledger.aliases), ...Object.keys(head.ledger.gone)]);
  const videos = new Set(head.videoSlugs);
  const holders = new Map();
  for (const m of head.moments)
    if (m.explicit) holders.set(m.slug, [...(holders.get(m.slug) ?? []), m]);

  const unusable = (m) => {
    if (!STORY_SLUG_RE.test(m.slug) || videos.has(m.slug)) return true;
    if (retired.has(m.slug) || (ids.has(m.slug) && ids.get(m.slug) !== m)) return true;
    const sharing = holders.get(m.slug);
    if (sharing.length === 1) return false;
    // Among rows sharing a slug, the one the base knows keeps it; among new rows, the first.
    const owners = sharing.filter((other) => baseIds.has(other.id));
    return (
      owners.length === 1 || (owners.length === 0 && !baseSlugs.has(m.slug) && sharing[0] !== m)
    );
  };
  const replace = new Set(
    head.moments.filter(
      (m) => m.explicit && !claimed.has(m.file) && !baseIds.has(m.id) && unusable(m),
    ),
  );

  // Name the tree again with those slugs taken away, so each gets the rule's.
  const files = head.files.map((f) => ({ ...f, items: f.items.map((item) => ({ ...item })) }));
  for (const m of replace) delete files.find((f) => f.file === m.file).items[m.index].slug;
  const named = namedMoments(files, [...videos, ...retired]);
  const slugs = [];
  named.forEach((m, i) => {
    const was = head.moments[i].item.slug ?? null;
    if (!claimed.has(m.file) && m.slug !== was)
      slugs.push({ file: m.file, index: m.index, slug: m.slug, was });
  });

  const after = {
    ...head,
    moments: named.map((m) => ({ ...m, explicit: m.explicit || !claimed.has(m.file) })),
  };
  return { slugs, aliases: missingAliases(base, after) };
}

const importItems = async (file) => (await import(pathToFileURL(file).href)).default;

/** Applies a plan to the seed under `seedRoot`. Every file is proved before it is written. */
export async function applyStamp(plan, seedRoot = SEED_ROOT) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'stamp-moments-'));
  const writes = [];
  try {
    for (const file of new Set(plan.slugs.map((s) => s.file))) {
      const real = path.join(seedRoot, 'content', file);
      const edits = plan.slugs
        .filter((s) => s.file === file)
        .map((s) => ({ index: s.index, fields: { slug: s.slug } }));
      const next = writeRowFields(readFileSync(real, 'utf8'), edits);
      const probe = path.join(tmp, file);
      writeFileSync(probe, next);
      const before = (await importItems(real)).items;
      const after = (await importItems(probe)).items;
      const kept =
        sameRowsExcept(before, after, ['slug']) &&
        edits.every((e) => after[e.index].slug === e.fields.slug);
      if (!kept)
        throw new Error(`${file}: writing slugs would change something else; nothing was written`);
      writes.push([real, next]);
    }
    if (plan.aliases.length > 0) {
      const real = path.join(seedRoot, LEDGER_FILE);
      const next = writeLedgerAliases(readFileSync(real, 'utf8'), plan.aliases);
      const probe = path.join(tmp, LEDGER_FILE);
      writeFileSync(probe, next);
      const before = await loadLedger(seedRoot);
      const after = await importItems(probe);
      const want = {
        ...before.aliases,
        ...Object.fromEntries(plan.aliases.map((a) => [a.name, a.slug])),
      };
      const kept =
        JSON.stringify(after.aliases) === JSON.stringify(want) &&
        JSON.stringify(after.gone) === JSON.stringify(before.gone);
      if (!kept)
        throw new Error(
          `${LEDGER_FILE}: adding aliases would change something else; nothing was written`,
        );
      writes.push([real, next]);
    }
    for (const [file, text] of writes) writeFileSync(file, text);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return writes.length;
}

async function main() {
  const argv = process.argv.slice(2);
  const { base, head } = await loadBothTrees(baseRefFrom(argv));
  const manifest = parseManifest(readFileSync(path.join(ROOT, MANIFEST_FILE), 'utf8'));
  const claimed = claimedFiles(
    manifest,
    head.files.map((f) => f.file),
  );
  const plan = planStamp({ head, base, claimed });
  for (const s of plan.slugs) {
    console.log(`slug   ${s.file}[${s.index}] ${s.slug}${s.was ? ` (replaces "${s.was}")` : ''}`);
  }
  for (const a of plan.aliases) console.log(`alias  ${a.name} -> ${a.slug}`);
  if (claimed.size > 0)
    console.log(`stamp-moments: left alone (claimed): ${[...claimed].join(', ')}`);
  const total = plan.slugs.length + plan.aliases.length;
  if (total === 0) {
    console.log('stamp-moments: nothing to stamp.');
    return 0;
  }
  if (argv.includes('--check')) {
    console.log(
      `stamp-moments: ${total} name(s) not written down yet. Run \`npm run stamp:moments\`.`,
    );
    return 1;
  }
  const files = await applyStamp(plan);
  console.log(
    `stamp-moments: wrote ${plan.slugs.length} slug(s) and ${plan.aliases.length} alias(es) in ${files} file(s).`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMain(main, { name: 'stamp-moments' });
}
