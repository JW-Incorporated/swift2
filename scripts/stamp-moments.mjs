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
//   - A row that is new against the base and has no `publishedOn` gets today's
//     date (UTC), the day it goes live (scripts/lib/published-on.mjs).
// It never touches an era claimed in .github/content-ownership.json, never
// edits anything but `slug` and `publishedOn` lines and ledger aliases, and
// re-imports every file it is about to write: if a row differs in any other
// way, nothing is written. A row it cannot write into (one written on a single
// line, say) is skipped and named, and every other row is still stamped.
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
import { publishedOnErrors } from './lib/published-on.mjs';
import { LEDGER_FILE, SEED_ROOT, loadLedger, namedMoments, resolver } from './lib/seed-moments.mjs';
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
 * [{ name, slug }], published: [{ file, index, publishedOn }] }`. Pure: `head`
 * and `base` are loadTree() results, `today` a UTC YYYY-MM-DD date.
 */
export function planStamp({ head, base, claimed = new Set(), today = utcToday() }) {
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
  // A row that no name the base published leads to is new: it goes live with
  // this change. (A row retitled and renamed at once is reached through its
  // aliases, so it is not dated as new.) Skipped when today would not be a
  // valid value (an event still to come).
  const aliases = missingAliases(base, after);
  const now = resolver(named, {
    aliases: {
      ...head.ledger.aliases,
      ...Object.fromEntries(aliases.map((a) => [a.name, a.slug])),
    },
    gone: head.ledger.gone,
  });
  const known = new Set(base.moments.flatMap((m) => [now.resolve(m.id), now.resolve(m.slug)]));
  const published = named
    .filter((m) => !claimed.has(m.file) && !known.has(m))
    .filter((m) => m.item.publishedOn === undefined || m.item.publishedOn === null)
    .filter((m) => publishedOnErrors({ ...m.item, publishedOn: today }, today).length === 0)
    .map((m) => ({ file: m.file, index: m.index, publishedOn: today }));
  return { slugs, aliases, published };
}

function utcToday() {
  return new Date().toISOString().slice(0, 10);
}

const importItems = async (file) => (await import(pathToFileURL(file).href)).default;

/**
 * Applies a plan to the seed under `seedRoot`. Every file is proved before it
 * is written. Returns `{ files, skipped: [{ file, index, fields, reason }] }`:
 * the number of files written, and the rows the writer could not place.
 */
export async function applyStamp(plan, seedRoot = SEED_ROOT) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'stamp-moments-'));
  const writes = [];
  const skipped = [];
  let probes = 0;
  try {
    const rows = [
      ...plan.slugs.map((s) => ({ file: s.file, index: s.index, fields: { slug: s.slug } })),
      ...(plan.published ?? []).map((p) => ({
        file: p.file,
        index: p.index,
        fields: { publishedOn: p.publishedOn },
      })),
    ];
    for (const file of new Set(rows.map((r) => r.file))) {
      const real = path.join(seedRoot, 'content', file);
      // One edit per row: the writer places each row from the original text.
      const byRow = new Map();
      for (const r of rows.filter((r) => r.file === file))
        byRow.set(r.index, { ...byRow.get(r.index), ...r.fields });
      const source = readFileSync(real, 'utf8');
      // One row the writer cannot place must not cost the rows beside it.
      const edits = [...byRow]
        .map(([index, fields]) => ({ index, fields }))
        .filter((e) => {
          try {
            writeRowFields(source, [e]);
            return true;
          } catch (error) {
            skipped.push({ file, ...e, reason: error.message });
            return false;
          }
        });
      if (edits.length === 0) continue;
      const before = (await importItems(real)).items;
      // The text these edits give, if importing it proves nothing else changed.
      const proved = async (list) => {
        const next = writeRowFields(source, list);
        const probe = path.join(tmp, `${(probes += 1)}-${file}`);
        writeFileSync(probe, next);
        const after = (await importItems(probe)).items;
        const kept =
          sameRowsExcept(before, after, ['slug', 'publishedOn']) &&
          list.every((e) => Object.entries(e.fields).every(([k, v]) => after[e.index][k] === v));
        return kept ? next : null;
      };
      let next = await proved(edits);
      if (next === null) {
        // A row the writer placed wrongly (a `title:` line inside its own
        // template literal, say): find it, name it, and stamp the others.
        const good = [];
        for (const e of edits) {
          if ((await proved([e])) !== null) good.push(e);
          else
            skipped.push({
              file,
              ...e,
              reason: 'writing it would change something else in the row',
            });
        }
        if (good.length === 0) continue;
        next = await proved(good);
        if (next === null)
          throw new Error(`${file}: stamping would change something else; nothing was written`);
      }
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
  return { files: writes.length, skipped };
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
  for (const p of plan.published) console.log(`live   ${p.file}[${p.index}] ${p.publishedOn}`);
  if (claimed.size > 0)
    console.log(`stamp-moments: left alone (claimed): ${[...claimed].join(', ')}`);
  const total = plan.slugs.length + plan.aliases.length + plan.published.length;
  if (total === 0) {
    console.log('stamp-moments: nothing to stamp.');
    return 0;
  }
  if (argv.includes('--check')) {
    console.log(
      `stamp-moments: ${total} thing(s) not written down yet. Run \`npm run stamp:moments\`.`,
    );
    return 1;
  }
  const { files, skipped } = await applyStamp(plan);
  for (const s of skipped) {
    const lines = Object.entries(s.fields).map(([k, v]) => `${k}: '${v}',`);
    console.error(
      `skipped ${s.file}[${s.index}]: ${s.reason}. Write the row over several lines, or add by hand: ${lines.join(' ')}`,
    );
  }
  console.log(
    `stamp-moments: ${total} thing(s) to write, ${skipped.length} row(s) skipped, ${files} file(s) written.`,
  );
  return skipped.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMain(main, { name: 'stamp-moments' });
}
