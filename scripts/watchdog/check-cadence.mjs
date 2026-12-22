// One freshness check for every job that runs on a clock (2026-12-21). Zero AI, read-only.
//
// WHY. "Did it run, and did it work?" was answered from a hand-kept list inside watchdog.yml: every
// routine-*.yml plus eight named files, checked once a day. The hourly Blank Spaces job, both
// planners, the judge sweep, the approval poll, the daily numbers and the new-on-site list were on
// no list, so a job that stopped starting was never missed. Two jobs GitHub's own timer starts ran
// up to 20 hours late for a week and nothing said so.
//
// Every scheduled workflow and every home-clock row now declares its cadence in
// cadence-registry.json: `maxAgeHours` is how old its newest SUCCESSFUL run may be. One number
// answers two questions: a job that fails and a job that never starts both stop producing green
// runs. (The third question, "green but wrote nothing", is the entry's `output`: the alarm that
// watches the outcome, why none is needed, or an open gap.) check-cadence.test.ts fails CI when a
// scheduled workflow or clock row has no entry.
//
// Runs on EVERY watchdog trigger. The alert is one issue with one line per job; a job that joins an
// already open alert is commented at once, a standing list is re-commented by the daily run only.
//
//   node scripts/watchdog/check-cadence.mjs                       verdict only, opens nothing
//   node scripts/watchdog/check-cadence.mjs --alerts              also open/close through upsert-alert.sh
//   node scripts/watchdog/check-cadence.mjs --only watchdog.yml   one job, its own alert title: the
//       heartbeat marjorie-status.yml runs, so the watchdog is watched from outside itself
// Env: GH_TOKEN, REPO, LANE_SWITCHES (paused lanes are not checked), IS_DAILY=1 on the daily run.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { listPaused } from '../ops/lane-pause.mjs';
import { gh, runUpsert } from './check-social-silence.mjs';
import { activeFiles } from './scheduled-failures.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOUR_MS = 3_600_000;
export const REGISTRY = 'scripts/watchdog/cadence-registry.json';
export const TITLE = 'Watchdog: scheduled workflow(s) not succeeding';
export const SELF_TITLE = 'Watchdog: the watchdog itself is not running';
/** A job with `firstRunDue` gets no verdict until this long after that date. */
export const FIRST_RUN_GRACE_H = 36;

export function loadRegistry(root = ROOT) {
  return JSON.parse(readFileSync(path.join(root, REGISTRY), 'utf8')).jobs;
}

export const labelOf = (entry) => entry.runName ?? entry.workflow;

/**
 * Pure. Why this job is stale, as the alert's sentence, or null. `lastSuccessMs`: start time of its
 * newest successful run, null when there is none on record.
 */
export function staleness(entry, lastSuccessMs, now) {
  if (entry.unwatched) return null;
  if (entry.firstRunDue && now.getTime() < Date.parse(`${entry.firstRunDue}T00:00:00Z`) + FIRST_RUN_GRACE_H * HOUR_MS) return null;
  if (lastSuccessMs === null) return '**no successful run on record**';
  const age = Math.floor((now.getTime() - lastSuccessMs) / HOUR_MS);
  return age > entry.maxAgeHours ? `last success ${age}h ago (expected within ${entry.maxAgeHours}h)` : null;
}

const apiRepo = (repo) => repo || '{owner}/{repo}';

/** Start time (ms) of the entry's newest successful run, or null. One API call. Throws when the lookup fails. */
export function fetchLastSuccess(entry, { run = gh, repo } = {}) {
  const args = ['api', `repos/${apiRepo(repo)}/actions/workflows/${entry.workflow}/runs?status=success&per_page=${entry.runName ? 50 : 1}`, '--jq', '[.workflow_runs[] | {createdAt: .created_at, displayTitle: .display_title}]'];
  const runs = JSON.parse(run(args)).filter((r) => !entry.runName || r.displayTitle === entry.runName);
  return runs.length ? Date.parse(runs[0].createdAt) : null;
}

/**
 * The newest successful runs of the whole repo, newest first, in ONE paged listing:
 * [{ workflow, title, at }]. GitHub ends a filtered listing at 1,000 runs (10 pages), which is
 * most of a day here. Asking each of ~78 jobs for its own newest run cost two API calls apiece,
 * every hour, out of a budget every workflow in the repo shares. Throws when the listing fails.
 */
export function fetchRecentSuccesses({ run = gh, repo } = {}) {
  const out = run(['api', '--paginate', `repos/${apiRepo(repo)}/actions/runs?status=success&per_page=100`, '--jq', '.workflow_runs[] | [.path, .created_at, .display_title] | @tsv']);
  return out.split('\n').filter(Boolean).map((line) => {
    const [file, at, ...title] = line.split('\t');
    return { workflow: path.posix.basename(file.split('@')[0]), at: Date.parse(at), title: title.join('\t') };
  });
}

/**
 * The lookup `collect` uses. The listing answers for a job only when it PROVES the job fresh: a
 * success of that job (and run name) no older than its maxAgeHours. Everything else (a job with no
 * run in the listing, or only an old one) is asked directly, so the verdict and the "last success
 * Nh ago" of a stale job are exactly what the direct question gives.
 */
export function lastSuccessFrom(recent, { now, direct }) {
  return (entry) => {
    const hit = (recent ?? []).find((r) => r.workflow === entry.workflow && (!entry.runName || r.title === entry.runName));
    return hit && now.getTime() - hit.at <= entry.maxAgeHours * HOUR_MS ? hit.at : direct(entry);
  };
}

/**
 * Every watched job's verdict. Paused lanes and workflows GitHub lists as not active are skipped and
 * named; a failed lookup is `unknown` (it neither opens nor closes anything).
 */
export function collect({ entries, now, paused = [], active = null, lastSuccess }) {
  const out = { broken: [], unknown: [], skipped: [] };
  for (const entry of entries) {
    if (entry.unwatched) continue;
    const pause = paused.find((lane) => lane.file === entry.workflow);
    if (pause) {
      out.skipped.push(`${labelOf(entry)} (paused: ${pause.switch} is not true)`);
      continue;
    }
    if (active && !active.includes(entry.workflow)) {
      out.skipped.push(`${labelOf(entry)} (workflow not active on GitHub)`);
      continue;
    }
    let last;
    try {
      last = lastSuccess(entry);
    } catch (error) {
      out.unknown.push(`${labelOf(entry)} (${String(error.message).slice(0, 120)})`);
      continue;
    }
    const why = staleness(entry, last, now);
    if (why) out.broken.push({ label: labelOf(entry), why });
  }
  return out;
}

/** Pure. True when a broken job is not yet named in the open alert's text: news, even on an hourly run. */
export function hasNewMember(broken, openText) {
  return broken.some((b) => !String(openText ?? '').includes(`\`${b.label}\``));
}

export function alertBody({ broken, skipped, repo }) {
  return [
    '@sffan15-sys, a job that runs on a clock has no recent successful run. It is failing every time or it is not starting at all; both are silent, because a job that does not finish leaves nothing to miss.',
    '',
    ...broken.map((b) => `- \`${b.label}\`: ${b.why}`),
    '',
    `Runs: https://github.com/${repo}/actions. Expected cadences: \`${REGISTRY}\`.`,
    ...(skipped.length ? ['', 'Not checked:', ...skipped.map((s) => `- ${s}`)] : []),
    '',
  ].join('\n');
}

/** The text (body and comments) of the open alert with exactly this title, or '' when none is open. */
export function openAlertText(title, { run = gh, repo } = {}) {
  const issues = JSON.parse(run(['issue', 'list', ...(repo ? ['--repo', repo] : []), '--label', 'watchdog-alert', '--state', 'open', '--search', `"${title}" in:title`, '--json', 'title,body,comments']));
  const issue = issues.find((i) => i.title === title);
  return issue ? [issue.body, ...(issue.comments ?? []).map((c) => c.body)].join('\n') : '';
}

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

export function main({ root = ROOT, env = process.env, argv = process.argv.slice(2), now = new Date(), run = gh, upsert = runUpsert, log = console.log } = {}) {
  const repo = env.REPO || env.GITHUB_REPOSITORY;
  const only = arg(argv, '--only');
  const alerts = argv.includes('--alerts');
  const entries = loadRegistry(root).filter((e) => !only || e.workflow === only);
  if (only && entries.every((e) => e.unwatched)) throw new Error(`${only} has no watched entry in ${REGISTRY}`);
  let active = null;
  try {
    active = activeFiles(JSON.parse(run(['workflow', 'list', ...(repo ? ['--repo', repo] : []), '--all', '--limit', '500', '--json', 'path,state'])));
  } catch (error) {
    log(`::warning::check-cadence: could not list workflows (${error.message}); checking every entry`);
  }
  // One listing for the full pass; the heartbeat asks about one job, so it asks directly.
  let recent = null;
  if (!only) {
    try {
      recent = fetchRecentSuccesses({ run, repo });
    } catch (error) {
      log(`::warning::check-cadence: could not list recent runs (${error.message}); asking each job`);
    }
  }
  const lastSuccess = lastSuccessFrom(recent, { now, direct: (entry) => fetchLastSuccess(entry, { run, repo }) });
  const { broken, unknown, skipped } = collect({ entries, now, paused: listPaused({ dir: path.join(root, '.github', 'workflows') }), active, lastSuccess });
  for (const b of broken) log(`check-cadence: ${b.label}: ${b.why}`);
  for (const u of unknown) log(`::warning::check-cadence: lookup failed for ${u}`);
  log(`check-cadence: ${entries.filter((e) => !e.unwatched).length} job(s) checked, ${broken.length} stale, ${unknown.length} unknown, ${skipped.length} skipped`);
  if (!alerts) return broken.length ? 1 : 0;

  const title = only ? SELF_TITLE : TITLE;
  const dir = mkdtempSync(path.join(tmpdir(), 'check-cadence-'));
  try {
    const file = path.join(dir, 'body.md');
    if (broken.length) {
      writeFileSync(file, alertBody({ broken, skipped, repo }));
      // The daily run re-comments a standing list; an hourly run speaks only when a job joins it.
      let ifOpen = 'skip';
      if (!only) {
        try {
          ifOpen = env.IS_DAILY === '1' || hasNewMember(broken, openAlertText(title, { run, repo })) ? 'comment' : 'skip';
        } catch {
          ifOpen = 'comment';
        }
      }
      return upsert('open', title, file, { ...env, ALERT_IF_OPEN: ifOpen, ...(only ? { ALERT_MENTION_FOUNDER: '1' } : {}) }) === 0 ? 0 : 1;
    }
    // A lookup that failed proves nothing: the alert stays as it is.
    if (unknown.length) return 0;
    writeFileSync(file, `Every checked job has a recent successful run, as of ${now.toISOString()}.\n${skipped.length ? `\nNot checked:\n${skipped.map((s) => `- ${s}`).join('\n')}\n` : ''}`);
    return upsert('close', title, file, env) === 0 ? 0 : 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-cadence' });
}
