// Rewrites hot-linked Wikimedia Commons originals in supabase/seed/** to a
// thumbnail URL: the canonical 1280px one reported by the Commons API for
// originals wider than 1280px, otherwise the largest ladder width (1920, 1280,
// 960, 500, 330, 250) strictly below the original's width. Originals 250px or
// narrower, and non-photos (SVG etc.), stay and are allowlisted.
//
//   node scripts/content/wikimedia-thumbs.mjs            dry run (network: API only)
//   node scripts/content/wikimedia-thumbs.mjs --apply    rewrite seed files + allowlist
//   node scripts/content/wikimedia-thumbs.mjs --check    offline; exit 1 on any original
//
// --check stays offline because the allowlist records each allowed original's
// pixel size ("sizes"); an original whose recorded size has a ladder width is
// reported with the thumbnail URL to use.
//
// Only commons.wikimedia.org/w/api.php is contacted (never the image bytes),
// >=1s apart, and the run stops cleanly on HTTP 429.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from '../lib/is-main.mjs';
import { loadKnownSmall, loadSeedFiles, wikimediaOriginalFindings } from '../lib/wikimedia-original-gate.mjs';
import {
  apiUrlForTitles,
  applyReplacements,
  batch,
  findCommonsUrls,
  indexApiResponse,
  normalizeTitle,
  planUrl,
  titleFromSegment,
} from '../lib/wikimedia-thumbs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SEED = join(here, '..', '..', 'supabase', 'seed');
const ALLOWLIST = join(here, 'wikimedia-known-small.json');
const USER_AGENT = 'longlive-content-maintenance/1.0';
const DELAY_MS = 1100;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchBatch(titles) {
  const res = await fetch(apiUrlForTitles(titles), { headers: { 'User-Agent': USER_AGENT } });
  if (res.status === 429) {
    const e = new Error('HTTP 429 from commons.wikimedia.org — throttled, stopping (retry later)');
    e.throttled = true;
    throw e;
  }
  if (!res.ok) throw new Error(`Commons API HTTP ${res.status}`);
  return res.json();
}

function check() {
  const files = loadSeedFiles(SEED);
  const findings = wikimediaOriginalFindings(files, loadKnownSmall(ALLOWLIST));
  for (const f of findings) console.error(`ERROR ${f.message}`);
  console.log(`wikimedia-thumbs --check: ${findings.length} problem(s)`);
  return findings.length ? 1 : 0;
}

async function plan() {
  const files = loadSeedFiles(SEED).filter((f) => findCommonsUrls(f.text).length > 0);
  const titles = new Set();
  for (const f of files) for (const u of findCommonsUrls(f.text)) titles.add(normalizeTitle(titleFromSegment(u.fileSegment)));
  const list = [...titles].sort();
  const info = new Map();
  const batches = batch(list, 50);
  for (let i = 0; i < batches.length; i += 1) {
    if (i > 0) await sleep(DELAY_MS);
    const json = await fetchBatch(batches[i]);
    for (const [t, v] of indexApiResponse(json, batches[i])) info.set(t, v);
    console.log(`api batch ${i + 1}/${batches.length} ok`);
  }
  const perFile = new Map();
  const stats = { replacedOriginals: 0, replacedThumbs: 0, knownSmall: 0, missing: 0, kept: 0 };
  const knownSmall = new Map();
  const missing = new Set();
  for (const f of files) {
    const repl = new Map();
    for (const u of findCommonsUrls(f.text)) {
      const p = planUrl(u, info.get(normalizeTitle(titleFromSegment(u.fileSegment))) ?? null);
      if (p.action === 'replace') {
        repl.set(u.url, p.to);
        stats[u.kind === 'original' ? 'replacedOriginals' : 'replacedThumbs'] += 1;
      } else if (p.action === 'known-small') {
        stats.knownSmall += 1;
        if (p.to && p.to !== u.url) {
          repl.set(u.url, p.to);
          stats.replacedThumbs += 1;
          if (!knownSmall.has(p.to)) knownSmall.set(p.to, null);
        } else if (u.kind === 'original') {
          const i = info.get(normalizeTitle(titleFromSegment(u.fileSegment)));
          knownSmall.set(u.url, { width: i.width, mime: i.mime });
        }
      } else if (p.action === 'missing') {
        stats.missing += 1;
        missing.add(u.url);
        console.warn(`MISSING ${f.file}: ${u.url}`);
      } else stats.kept += 1;
    }
    if (repl.size) perFile.set(f, repl);
  }
  return { perFile, stats, knownSmall, missing };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) return check();
  const apply = args.includes('--apply');
  let result;
  try {
    result = await plan();
  } catch (e) {
    console.error(`wikimedia-thumbs: ${e.message}`);
    return e.throttled ? 2 : 1;
  }
  for (const [f, repl] of result.perFile) {
    console.log(`${apply ? 'rewrite' : 'plan   '} ${f.file}: ${repl.size} url(s)`);
    if (apply) writeFileSync(join(SEED, f.file), applyReplacements(f.text, repl));
  }
  console.log(JSON.stringify(result.stats));
  if (apply) {
    const body = {
      note: 'Originals with no thumbnail width to convert to (<=250px wide, non-photos, or missing from Commons) allowed by the offline gate in scripts/lib/wikimedia-original-gate.mjs; sizes records each original\'s pixel size. Written by scripts/content/wikimedia-thumbs.mjs --apply; do not hand-edit.',
      urls: [...result.knownSmall.keys()].sort(),
      missing: [...result.missing].sort(),
      sizes: Object.fromEntries([...result.knownSmall].filter(([, s]) => s).sort(([a], [b]) => (a < b ? -1 : 1))),
    };
    writeFileSync(ALLOWLIST, `${JSON.stringify(body, null, 2)}\n`);
    console.log(`wrote ${ALLOWLIST}`);
  } else console.log('dry run — pass --apply to write');
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) {
  process.exitCode = await main();
}
export { main };
