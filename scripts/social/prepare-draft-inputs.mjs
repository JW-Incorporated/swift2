#!/usr/bin/env node
// Tree's daily-draft pre-compute (Bots v2 W8). Read-only: gathers everything
// deterministic about today's run — calendar slots, what is already drafted
// (on main AND in open draft PRs), the never-used photo per slot, active
// rules, the owner's recent rejection reasons, uncovered time-sensitive
// events, the live news stories a `/?item=` link can name, verified lens
// counts off the seed — and writes ONE JSON file the model reads instead of
// searching.
// Run by routine-tree-daily-draft.yml's `prepare` job before the model starts;
// safe locally (`--no-gh` skips every GitHub read).
//
//   node scripts/social/prepare-draft-inputs.mjs [--out .scratch/tree-inputs.json] [--no-gh] [--no-event-status] [--no-live-news] [--no-image-check] [--now <iso>]
//
// Never fails the run: a section that cannot be read becomes a `warnings`
// entry (and the model is told), because a missing input must degrade, not
// stop the day's drafts.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { runEventStatusCli } from './check-event-transition.mjs';
import { buildDraftInputs, summarizeInputs } from './lib/draft-inputs.mjs';
import { buildInputsWithoutPostedRepeats } from './lib/draft-photo-offer.mjs';
import { fingerprintEngineMissing } from './lib/image-fingerprint.mjs';
import { buildLedger, describeEntry, fingerprintMedia, readLedger } from './lib/image-ledger.mjs';
import { samePicturePostedAs } from './lib/image-reuse.mjs';
import { listOpenDraftPrs, readPrQueueItems } from './lib/draft-prs.mjs';
import { fromRestIssue, isTrustedAuthor } from './lib/event-dispatch.mjs';
import { readIntents } from './lib/inbox.mjs';
import { fetchPublicLiveItems } from './lib/live-news-public.mjs';
import { igUsablePhotos } from './lib/photo-dimensions.mjs';
import { readResults } from './lib/piece-results.mjs';
import { readJsonDir } from './lib/social-fs.mjs';
import { isMain } from '../lib/is-main.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DAY_MS = 86_400_000;

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60_000 });

/** Every GitHub-side input, each section guarded so a failure becomes a warning. */
export function collectGithub(runGh, { nowMs, repo, warnings }) {
  const guard = (label, fn, fallback) => {
    try {
      return fn();
    } catch (err) {
      warnings.push(`${label} could not be read (${String(err.message).split('\n')[0].slice(0, 120)}) — treat it as unknown, not as empty`);
      return fallback;
    }
  };
  const openDrafts = guard('open social-draft PRs', () => listOpenDraftPrs(runGh).flatMap((pr) => readPrQueueItems(runGh, repo, pr).filter((i) => i.data)), []);
  const since = new Date(nowMs - 14 * DAY_MS).toISOString().slice(0, 10);
  const closedPrs = guard('closed social-draft PRs', () => JSON.parse(runGh(['pr', 'list', '--state', 'closed', '--label', 'social-draft', '--search', `is:unmerged closed:>=${since}`, '--limit', '30', '--json', 'number,closedAt,headRefName,comments'])), []);
  // Titles reach the model, and the intake form auto-labels for ANY user — keep only the news desk and repo insiders.
  const intakeIssues = guard('intake issues', () => JSON.parse(runGh(['api', `repos/${repo}/issues?labels=intake&state=open&per_page=40`])).map(fromRestIssue).filter((i) => i && isTrustedAuthor(i)), []);
  return { openDrafts, closedPrs, intakeIssues };
}

/**
 * The hidden-clues lens seed (`CLUE_PAIRS`) — the authored source the site renders,
 * read straight from `supabase/seed/lenses/` so a lens count never needs the built
 * `content-vault.generated.ts` the draft job does not build (issue #6505). An
 * unreadable seed becomes a warning and `null`, so the count is omitted, not guessed.
 */
export async function readCluePairs(root, warnings) {
  const file = path.join(root, 'supabase', 'seed', 'lenses', 'clue-pairs.mjs');
  try {
    const { CLUE_PAIRS } = await import(pathToFileURL(file).href);
    if (!Array.isArray(CLUE_PAIRS) || !CLUE_PAIRS.length) throw new Error('CLUE_PAIRS is not a non-empty array');
    return CLUE_PAIRS;
  } catch (err) {
    warnings.push(`hidden-clues lens seed could not be read (${String(err.message).split('\n')[0].slice(0, 120)}) — no lens count is provided; do not assert one`);
    return null;
  }
}

/**
 * `buildDraftInputs`, but never offering a photo that is the same picture as an
 * image already posted (#7275 — the check check-drafts runs at merge time,
 * #5990). Only the photos actually offered are fingerprinted; see
 * draft-photo-offer.mjs for why that is one download per offer, not per library
 * photo. Degrades, never stops: with no sharp in the checkout (a routine's agent
 * job never installs, #6096) or an image whose bytes will not resolve, the photo
 * stays on offer and the model is warned — exactly as check-drafts behaves
 * locally, because a missing input must not cost the day's drafts.
 */
export async function withoutPostedRepeats(data, { skip = false, root = ROOT, fingerprintOf: injected } = {}) {
  // `data.warnings` is the very array the built inputs expose as `warnings`, so a
  // warning pushed here still reaches the model even after the inputs are assembled.
  const { posted = [], library = [], now, warnings = [] } = data;
  if (skip) {
    warnings.push('--no-image-check: offered photos were NOT checked against the posted-image ledger; check-drafts may still reject one as the same picture (#5990)');
    return { inputs: buildDraftInputs(data) };
  }
  let fingerprintOf = injected;
  let ledger = [];
  if (!fingerprintOf) {
    if (await fingerprintEngineMissing()) {
      warnings.push('the image fingerprinter (sharp) is not installed in this checkout, so the same-picture check (#5990) could not run: an offered photo may still be a repeat of a posted image. Run `npm ci --ignore-scripts` to check it here.');
      return { inputs: buildDraftInputs(data) };
    }
    const memo = new Map();
    fingerprintOf = (mediaPath) => {
      if (!memo.has(mediaPath)) memo.set(mediaPath, fingerprintMedia(mediaPath, { root }));
      return memo.get(mediaPath);
    };
  }
  try {
    // Committed ledger plus anything posted since it was last refreshed (derived from social/posted/**), as check-drafts does.
    ledger = (await buildLedger(posted.map(({ ref, data: item }) => ({ file: path.basename(ref), data: item })), await readLedger(root), fingerprintOf)).entries;
  } catch (err) {
    warnings.push(`the posted-image ledger could not be built (${String(err.message).split('\n')[0].slice(0, 120)}) — offered photos were NOT checked against it`);
    return { inputs: buildDraftInputs(data) };
  }
  const nowDate = new Date(Date.parse(now));
  const result = await buildInputsWithoutPostedRepeats(data, {
    isSamePicture: (pick) => samePicturePostedAs(pick.media[0], { ledger, library, fingerprintOf, now: nowDate }),
  });
  for (const { photoId, match } of result.dropped) {
    console.log(`prepare-draft-inputs: not offering ${photoId} — same picture as ${describeEntry(match)} (#5990)`);
  }
  if (result.unreadable.length) {
    warnings.push(`${result.unreadable.length} offered photo(s) could not be fingerprinted, so the same-picture check (#5990) did not cover them — check-drafts may still reject one: ${result.unreadable.slice(0, 5).join(', ')}`);
  }
  if (result.exhausted) warnings.push('every replacement photo offered was also a repeat of a posted image — the offered set may still contain one (#7275)');
  return result;
}

/**
 * Runs `live-news.mjs` under tsx (it imports .ts for the site's own read path) and parses
 * its one JSON line — the same child-process shape as `runEventStatusCli`, so no Supabase
 * client is ever instantiated in this process. Issue #7377.
 */
export function runLiveNewsCli(root = ROOT) {
  const out = execFileSync(
    process.execPath,
    [path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'), path.join(root, 'scripts', 'social', 'live-news.mjs')],
    { encoding: 'utf8', timeout: 120_000 },
  );
  const lastLine = out.trim().split('\n').filter(Boolean).pop();
  return JSON.parse(lastLine);
}

/** The primary reader's result when it has items, else the public feed's; both empty → both reasons (#7377). */
export function pickLiveNews(primary, fallback) {
  if (primary?.items?.length || !fallback) return primary;
  if (fallback.items?.length) return { items: fallback.items, reason: null };
  return { items: [], reason: `${primary?.reason || 'the live news reader returned no stories'}; ${fallback.reason || 'the public live feed returned no stories'}` };
}

async function main() {
  const argv = process.argv.slice(2);
  const flag = (name) => argv.includes(name);
  const value = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const out = path.resolve(value('--out') ?? path.join(ROOT, '.scratch', 'tree-inputs.json'));
  const now = value('--now') ?? new Date().toISOString();
  const warnings = [];

  const social = path.join(ROOT, 'social');
  const library = JSON.parse(await readFile(path.join(social, 'photo-library.json'), 'utf8')).photos;
  const [posted, queue, intents] = await Promise.all([readJsonDir(path.join(social, 'posted')), readJsonDir(path.join(social, 'queue')), readIntents(path.join(social, 'inbox'))]);
  const readText = (file) => readFile(path.join(social, file), 'utf8').catch(() => '');

  let github = { openDrafts: [], closedPrs: [], intakeIssues: [] };
  if (flag('--no-gh')) warnings.push('--no-gh: open-PR drafts, rejections and intake issues were NOT read');
  else {
    const repo = process.env.GITHUB_REPOSITORY || JSON.parse(defaultGh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
    github = collectGithub(defaultGh, { nowMs: Date.parse(now), repo, warnings });
  }

  let eventStatus = null;
  if (!flag('--no-event-status')) {
    try {
      eventStatus = runEventStatusCli();
    } catch (err) {
      warnings.push(`event-status could not run (${String(err.message).split('\n')[0].slice(0, 120)}) — treat as unknown`);
    }
  }

  // Absent (null) means "not read", which buildDraftInputs reports as its own reason —
  // distinct from a read that came back empty. Never fails the run (#7377).
  let liveNews = null;
  if (flag('--no-live-news')) warnings.push('--no-live-news: the live news feed was NOT read — do not link a /?item= story');
  else {
    let failed = null;
    try {
      liveNews = runLiveNewsCli();
    } catch (err) {
      failed = String(err.message).split('\n')[0].slice(0, 120);
      liveNews = { items: [], reason: `the live news reader could not run (${failed})` };
    }
    if (!liveNews?.items?.length) {
      const primaryReason = liveNews?.reason || 'no items';
      liveNews = pickLiveNews(liveNews, await fetchPublicLiveItems());
      if (liveNews.items.length) console.log(`live news: ${liveNews.items.length} row(s) from the public feed (primary reader: ${primaryReason})`);
    }
    if (failed && !liveNews.items.length) warnings.push(`live news could not be read (${failed}) — do not link a /?item= story`);
  }

  const { usable: igUsable, unreadable } = await igUsablePhotos(library, path.join(ROOT, 'apps', 'web', 'public'));
  if (unreadable.length) warnings.push(`${unreadable.length} library photo file(s) could not be read and were treated as unusable: ${unreadable.slice(0, 5).join(', ')}`);

  const cluePairs = await readCluePairs(ROOT, warnings);

  // Last week's best and worst pieces with their numbers, from the files growth-snapshot.yml commits.
  let results = null;
  try {
    results = readResults(ROOT, Date.parse(now));
  } catch (err) {
    warnings.push(`last week's results could not be read (${String(err.message).split('\n')[0].slice(0, 120)})`);
  }

  const data = {
    now, results, library, calendarMd: await readText('calendar.md'), lessonsMd: await readText('lessons.md'),
    posted, queue, intents, eventStatus, liveNews, warnings, igUsable, cluePairs, ...github,
  };
  const { inputs } = await withoutPostedRepeats(data, { skip: flag('--no-image-check') });
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify(inputs, null, 2)}\n`, 'utf8');
  console.log(summarizeInputs(inputs));
  console.log(`wrote ${path.relative(ROOT, out)} (${Buffer.byteLength(JSON.stringify(inputs))} bytes)`);
  return 0;
}

if (isMain(import.meta.url, process.argv[1]) || process.argv[1]?.endsWith('prepare-draft-inputs.mjs')) {
  runMain(main, { name: 'prepare-draft-inputs' });
}
