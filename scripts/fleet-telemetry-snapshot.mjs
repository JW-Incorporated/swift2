#!/usr/bin/env node
// Monthly fleet telemetry snapshot — T-17 (docs/TIER2-OPTIMIZATION.md).
//
// `docs/agents/runners.md` § Rules has promised "the manager-hat telemetry
// reports tokens-per-account monthly so the split is measured, not assumed"
// since 2026-07-25, and nothing has ever produced it — every cost figure in
// this repo's docs is a point-in-time audit someone did by hand
// (`docs/automation/review-2026-08-31.md` gap 4). This is the zero-LLM
// Tier-1 Action REC-7.4 / T-17 proposed to close that gap, same shape as
// `growth-snapshot.yml`: a scheduled Action snapshots what GitHub Actions
// itself can see — workflow run counts and open-PR count — into
// `docs/audits/fleet-telemetry/`, so the next optimization pass is a diff
// against this file's history instead of a fresh hand-count.
//
// ROUTINE USAGE TELEMETRY (2026-09-10, closes the other half of the T-17
// visibility gap): each `routine-*.yml` run now uploads a `routine-usage`
// artifact (`scripts/routine-usage-report.mjs`, wired in
// `.github/workflows/routine-template.yml`) carrying that run's turn count,
// duration, and a cost-equivalent parsed from the Claude Code SDK's
// terminal `result` message. This script aggregates those artifacts
// per-routine into the "Routine usage telemetry" report section below.
// IMPORTANT CAVEAT: `total_cost_usd` there is a LIST-PRICE EQUIVALENT under
// the shared `CLAUDE_CODE_OAUTH_TOKEN` plan-usage model
// (`routine-template.yml`'s header) — not a real billed dollar amount, since
// this account is not metered per-token. The actual constraint remains
// Joey's plan rate limit, not money — this closes a VISIBILITY gap, not a
// dollar-cap gap (that's architecturally impossible here). The Routine
// Auditor's own weekly comment (docs/agents/routine-invariants.md § Auditor
// arithmetic) still separately reports enabled-trigger-count and
// per-routine cadence-sum — the two do not duplicate each other.
//
// WHY THE ARTIFACT WORK IS INDEXED AND POOLED, NOT PER-RUN SEQUENTIAL
// (2026-12-20, issue #7847): this script used to make two sequential `gh`
// subprocess round-trips for EVERY routine run in the window — one
// `actions/runs/<id>/artifacts` listing, then one `gh run download`. That is
// O(runs) process spawns on a serial chain, and the fleet outgrew it: at
// 2026-12 volume the window holds ~755 routine runs and ~518 `routine-usage`
// artifacts, which is ~250 s of listing plus ~390 s of downloading, so the
// step blew the job's `timeout-minutes: 10` and was cancelled mid-loop with no
// error and no output — it read as a hang, but it was just too slow. Three
// structural fixes, so cost no longer scales one-process-per-run:
//
//   1. ONE REPO-WIDE ARTIFACT INDEX instead of a listing per run. The
//      `actions/artifacts` list returns `workflow_run.id` per artifact and is
//      ordered newest-first, so a few paginated pages (stopped as soon as a
//      whole page predates the window) replace ~755 calls with ~10.
//   2. BOUNDED-CONCURRENCY POOLS for the remaining per-item calls, so the
//      run-count and download phases are wall-clock-divided by
//      `DOWNLOAD_CONCURRENCY` instead of fully serialized.
//   3. A WALL-CLOCK BUDGET (`TELEMETRY_BUDGET_MS`, default 7 min against the
//      job's 10) plus a per-call `timeout`. Past the budget the remaining
//      downloads short-circuit to `incomplete: 'deadline-exceeded'` records
//      instead of running the clock out, so the report is ALWAYS written and
//      visibly says what it missed. A snapshot that is honest about a gap
//      beats a cancelled job that produces nothing.
//
// Progress is logged to stderr for the same reason: the 2026-11/12 failures
// left nothing to diagnose from but the cancellation.
//
// WHY PER-WORKFLOW TOTAL_COUNT, NOT ONE PAGED LIST: this repo already
// exceeds 1,000 matching runs in a 30-day window (CodeQL + CI alone), and
// GitHub's actions/runs list endpoint silently caps pagination at 1,000
// items even with `--paginate` — one repo-wide query would systematically
// undercount. `total_count` on a filtered per-workflow query is accurate
// regardless of that pagination cap, and this repo has ~40 workflows, so
// ~40 cheap `per_page=1` calls (reading only `.total_count`) is the correct
// shape, not one huge paged fetch.
import { readdir, readFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gh } from './lib/gh.mjs';
import { runMain } from './lib/cli.mjs';
import { ARTIFACT_NAME, isUsageArtifactName } from './routines/turn-ledger.mjs';

export { isUsageArtifactName };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'docs', 'audits', 'fleet-telemetry');
const REPO = process.env.GITHUB_REPOSITORY || 'JW-Incorporated/swift2';
const LOOKBACK_DAYS = 30;

/** How long any single `gh` subprocess may run before it is killed. A stuck
 * child used to be indistinguishable from the slow-loop timeout above. */
const GH_CALL_TIMEOUT_MS = 60_000;
const GH_OPTS = { timeout: GH_CALL_TIMEOUT_MS };

/** Parallel `gh` calls in the per-workflow and per-artifact phases. Eight is
 * well under GitHub's 100-concurrent-request secondary limit and well under
 * the runner's process headroom, while cutting the download phase ~8x. */
const DOWNLOAD_CONCURRENCY = Math.max(1, Number(process.env.TELEMETRY_CONCURRENCY) || 8);

/** Wall clock the artifact-download phase may consume before the remaining
 * records are recorded as `deadline-exceeded` and the report is written
 * anyway. Default 7 min against the workflow's `timeout-minutes: 10`. */
const DEFAULT_BUDGET_MS = 7 * 60 * 1000;

const ARTIFACT_PAGE_SIZE = 100;
/** Hard ceiling on artifact-index pages (~6,000 artifacts). The page loop
 * normally stops far earlier, as soon as a whole page predates the window. */
const ARTIFACT_INDEX_MAX_PAGES = 60;
/** The `actions/artifacts` list is newest-FIRST but not strictly monotonic
 * within a page, so the early stop requires the page's NEWEST item to predate
 * the window by this much before it trusts that it is past the window edge. */
const ARTIFACT_INDEX_SLACK_MS = 24 * 60 * 60 * 1000;

/** ISO timestamp this many days before `now`. Exported for tests. */
export function isoDaysAgo(now, days) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Runs `fn` over `items` with at most `limit` in flight, preserving input
 * order in the result. Fail-fast like `Promise.all` — the first rejection is
 * rethrown — but every worker is settled first, so a second failure can never
 * surface as an unhandled rejection. Exported and pure for tests.
 */
export async function mapWithConcurrency(items, limit, fn) {
  const list = [...(items || [])];
  const out = new Array(list.length);
  let next = 0;
  const width = Math.max(1, Math.min(Number(limit) || 1, list.length));
  const workers = Array.from({ length: width }, async () => {
    for (let i = next++; i < list.length; i = next++) out[i] = await fn(list[i], i);
  });
  const settled = await Promise.allSettled(workers);
  const failed = settled.find((r) => r.status === 'rejected');
  if (failed) throw failed.reason;
  return out;
}

/**
 * A wall-clock budget. `expired()` flips once `budgetMs` has elapsed; the
 * download phase checks it per item so a slow window degrades into labeled
 * `deadline-exceeded` rows instead of a cancelled job. `now` is injectable for
 * tests. Exported and pure for tests.
 */
export function createDeadline(budgetMs, now = Date.now) {
  const endsAt = now() + Math.max(0, Number(budgetMs) || 0);
  return {
    expired: () => now() >= endsAt,
    remainingMs: () => Math.max(0, endsAt - now()),
  };
}

/**
 * Collapses a flat `{ name, runId }` artifact list into a
 * `Map<runId, artifactName[]>` holding only `routine-usage*` artifacts, with
 * duplicate names per run deduplicated (one record per artifact, never
 * counted twice — same contract the old per-run listing had). Artifacts with
 * an unusable run id are dropped: there is no row to charge them to. The id
 * must be a POSITIVE integer, not merely finite — `Number(null)` is `0`, which
 * would otherwise index a whole class of malformed entries under run 0 and
 * then never match a real run. Exported and pure for tests.
 */
export function indexUsageArtifactsByRun(artifacts) {
  const byRun = new Map();
  for (const a of artifacts || []) {
    if (!a || !isUsageArtifactName(a.name)) continue;
    const runId = Number(a.runId);
    if (!Number.isInteger(runId) || runId <= 0) continue;
    let names = byRun.get(runId);
    if (!names) byRun.set(runId, (names = new Set()));
    names.add(a.name);
  }
  return new Map([...byRun].map(([runId, names]) => [runId, [...names]]));
}

/**
 * True when a page of the newest-first artifact list is entirely older than
 * the window (with `ARTIFACT_INDEX_SLACK_MS` of slack, because ordering is
 * only approximately monotonic inside a page) — i.e. paging further can only
 * return artifacts the window does not care about. Exported and pure for tests.
 */
export function pagePrecedesWindow(page, sinceIso, slackMs = ARTIFACT_INDEX_SLACK_MS) {
  const sinceMs = Date.parse(sinceIso);
  if (!Number.isFinite(sinceMs)) return false;
  const stamps = (page || []).map((a) => Date.parse(a?.createdAt)).filter(Number.isFinite);
  if (!stamps.length) return false;
  return Math.max(...stamps) < sinceMs - slackMs;
}

/**
 * Turns a list of `{ name, totalCount }` per-workflow results into the
 * `{ name: count }` map `buildReport` expects, dropping zero-run workflows
 * (a workflow with no runs this window just doesn't get a row — see
 * `buildReport`'s union-with-previous logic for how a workflow that HAD
 * runs last time but none now is still shown, with a 0). Exported and pure
 * for tests.
 */
export function buildRunCounts(workflowTotals) {
  const counts = {};
  for (const { name, totalCount } of workflowTotals) {
    if (totalCount > 0) counts[name] = totalCount;
  }
  return counts;
}

async function fetchWorkflows() {
  const { stdout } = await gh([
    'api',
    `repos/${REPO}/actions/workflows`,
    '--paginate',
    '-X',
    'GET',
    '-f',
    'per_page=100',
    '--jq',
    '.workflows[] | {id, name}',
  ], GH_OPTS);
  const text = stdout.trim();
  if (!text) return [];
  return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

/**
 * Total runs for one workflow since `sinceIso`, via `total_count` on a
 * `per_page=1` request — see the module header for why this avoids the
 * 1,000-run pagination cap that a single repo-wide list would hit.
 */
async function fetchWorkflowRunTotal(workflowId, sinceIso) {
  const { stdout } = await gh([
    'api',
    `repos/${REPO}/actions/workflows/${workflowId}/runs`,
    '-X',
    'GET',
    '-f',
    `created=>=${sinceIso}`,
    '-f',
    'per_page=1',
    '--jq',
    '.total_count',
  ], GH_OPTS);
  return parseInt(stdout.trim(), 10) || 0;
}

/**
 * Per-workflow run totals, pooled at `DOWNLOAD_CONCURRENCY`. This used to be a
 * strict `for` loop, on the reasoning that ~40 serial calls kept one clear
 * failure point; the repo now carries ~148 workflows, so that loop alone was
 * ~50 s of the budget #7847 blew. The pool is still fail-fast — the first
 * rejection is rethrown — so the failure point is as clear as before, and 8 in
 * flight is far below GitHub's concurrent-request secondary limit.
 */
async function fetchRunCounts(sinceIso, workflows) {
  const totals = await mapWithConcurrency(workflows, DOWNLOAD_CONCURRENCY, async (wf) => ({
    name: wf.name,
    totalCount: await fetchWorkflowRunTotal(wf.id, sinceIso),
  }));
  return buildRunCounts(totals);
}

/**
 * True for a `routine-*.yml` caller workflow whose runs carry `routine-usage`
 * telemetry artifacts — excludes `routine-template` itself, the reusable
 * workflow those callers invoke via `uses:`, which is never run directly and
 * so never has its own artifact-bearing runs. Exported and pure for tests.
 */
export function isRoutineWorkflow(name) {
  return typeof name === 'string' && name.startsWith('routine-') && name !== 'routine-template';
}

/** Run IDs for one workflow since `sinceIso`. Routine cadence (daily/weekly) stays well under the 1,000-run pagination cap this window covers, so a full paginated list (not just `total_count`) is safe here. */
async function fetchRoutineRunIds(workflowId, sinceIso) {
  const { stdout } = await gh([
    'api',
    `repos/${REPO}/actions/workflows/${workflowId}/runs`,
    '--paginate',
    '-X',
    'GET',
    '-f',
    `created=>=${sinceIso}`,
    '-f',
    'per_page=100',
    '--jq',
    '.workflow_runs[].id',
  ], GH_OPTS);
  const text = stdout.trim();
  if (!text) return [];
  return text.split('\n').filter(Boolean).map((line) => parseInt(line, 10));
}

/**
 * ONE repo-wide index of every live `routine-usage*` artifact, as
 * `Map<runId, artifactName[]>`, replacing the per-run
 * `actions/runs/<id>/artifacts` listing that made this script O(runs) in
 * subprocess spawns (#7847 — ~755 calls, ~250 s, at 2026-12 volume).
 *
 * `actions/artifacts` carries `workflow_run.id` on every entry and is ordered
 * newest-first, so the page loop stops as soon as a whole page predates the
 * window. `reachedWindowStart` reports whether that stop was PROOF of coverage
 * (window edge or end of data) rather than the `ARTIFACT_INDEX_MAX_PAGES`
 * ceiling: a truncated index must never read as "these runs had no artifact"
 * — the caller turns that case into `artifact-index-truncated` placeholders,
 * the same "we don't know, never ~0 turns" contract the old per-run
 * `lookup-failed` placeholder had (Codex review round 1, finding 3).
 *
 * A real API failure still propagates; the caller must not fold it into
 * "no artifacts".
 */
async function fetchUsageArtifactIndex(sinceIso) {
  const artifacts = [];
  let reachedWindowStart = false;
  let pagesFetched = 0;
  for (let page = 1; page <= ARTIFACT_INDEX_MAX_PAGES; page += 1) {
    const { stdout } = await gh([
      'api',
      `repos/${REPO}/actions/artifacts`,
      '-X',
      'GET',
      '-f',
      `per_page=${ARTIFACT_PAGE_SIZE}`,
      '-f',
      `page=${page}`,
      '--jq',
      '.artifacts[] | {name, runId: .workflow_run.id, createdAt: .created_at}',
    ], GH_OPTS);
    const rows = stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    pagesFetched = page;
    artifacts.push(...rows);
    // A short or empty page is the end of the data; a page entirely older than
    // the window means nothing further can matter. Either way, proven coverage.
    if (rows.length < ARTIFACT_PAGE_SIZE || pagePrecedesWindow(rows, sinceIso)) {
      reachedWindowStart = true;
      break;
    }
  }
  const byRun = indexUsageArtifactsByRun(artifacts);
  console.error(
    `fleet-telemetry-snapshot: artifact index — ${artifacts.length} artifacts over ${pagesFetched} page(s), ` +
      `${byRun.size} run(s) with usage artifacts, coverage ${reachedWindowStart ? 'complete' : 'TRUNCATED at page cap'}.`,
  );
  if (!reachedWindowStart) {
    console.error(
      `fleet-telemetry-snapshot: artifact index hit ARTIFACT_INDEX_MAX_PAGES (${ARTIFACT_INDEX_MAX_PAGES}) before ` +
        'reaching the window start; runs with no indexed artifact are reported as incomplete, not as zero-usage.',
    );
  }
  return { byRun, reachedWindowStart };
}

export function incompleteUsageRecord(workflowName, reason, artifactName) {
  const suffix = artifactName?.startsWith(`${ARTIFACT_NAME}-`) ? artifactName.slice(ARTIFACT_NAME.length + 1) : null;
  return {
    routineName: suffix || workflowName,
    numTurns: null,
    durationMs: null,
    totalCostUsd: null,
    incomplete: true,
    reason,
  };
}

async function readUsageArtifact(runId, artifactName, incomplete) {
  const dir = await mkdtemp(path.join(tmpdir(), 'routine-usage-'));
  try {
    await gh(
      ['run', 'download', String(runId), '--name', artifactName, '--dir', dir, '--repo', REPO],
      GH_OPTS,
    );
    const raw = await readFile(path.join(dir, 'routine-usage.json'), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.routineName !== 'string') {
      console.error(`fleet-telemetry-snapshot: routine-usage artifact for run ${runId} failed schema validation.`);
      return incomplete('invalid-schema', artifactName);
    }
    return parsed;
  } catch (err) {
    console.error(`fleet-telemetry-snapshot: could not read routine-usage artifact for run ${runId}: ${err?.message ?? err}`);
    return incomplete('download-failed', artifactName);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Builds the download work list: one job per (run, usage artifact) pair, in
 * routine order. A run with no indexed usage artifact yields NO job when the
 * index is known-complete (a skipped or guarded-off routine run genuinely
 * produces none) but a `missing: true` job when the index was truncated, since
 * then "absent from the index" proves nothing. Exported and pure for tests.
 */
export function planUsageDownloads(routines, runIdLists, artifactsByRun, indexComplete) {
  const jobs = [];
  (routines || []).forEach((wf, i) => {
    for (const runId of runIdLists?.[i] ?? []) {
      const names = artifactsByRun?.get(runId) ?? [];
      if (names.length === 0) {
        if (!indexComplete) jobs.push({ runId, routineName: wf.name, artifactName: null, missing: true });
        continue;
      }
      for (const artifactName of names) jobs.push({ runId, routineName: wf.name, artifactName });
    }
  });
  return jobs;
}

/**
 * All parsed `routine-usage` records (including `incomplete` placeholders for
 * index-truncation, download, parse and deadline failures) across every
 * `routine-*` workflow's runs this window.
 *
 * Three phases, each bounded (#7847): one artifact index, a pooled run-id
 * listing per routine, then a pooled download pass that stops doing work once
 * `deadline` expires. Nothing here is O(runs) in serial subprocess spawns any
 * more.
 */
async function fetchRoutineUsageRecords(sinceIso, workflows, deadline) {
  const routines = workflows.filter((wf) => isRoutineWorkflow(wf.name));
  const { byRun, reachedWindowStart } = await fetchUsageArtifactIndex(sinceIso);
  const runIdLists = await mapWithConcurrency(routines, DOWNLOAD_CONCURRENCY, (wf) =>
    fetchRoutineRunIds(wf.id, sinceIso),
  );
  const jobs = planUsageDownloads(routines, runIdLists, byRun, reachedWindowStart);
  const runTotal = runIdLists.reduce((a, ids) => a + ids.length, 0);
  console.error(
    `fleet-telemetry-snapshot: ${routines.length} routine workflow(s), ${runTotal} run(s) in window, ` +
      `${jobs.length} usage artifact(s) to read (concurrency ${DOWNLOAD_CONCURRENCY}, ` +
      `${Math.round(deadline.remainingMs() / 1000)}s of budget left).`,
  );
  let skipped = 0;
  const records = await mapWithConcurrency(jobs, DOWNLOAD_CONCURRENCY, async (job) => {
    const incomplete = (reason, artifactName) => incompleteUsageRecord(job.routineName, reason, artifactName);
    if (job.missing) return incomplete('artifact-index-truncated');
    if (deadline.expired()) {
      skipped += 1;
      return incomplete('deadline-exceeded', job.artifactName);
    }
    return readUsageArtifact(job.runId, job.artifactName, incomplete);
  });
  if (skipped) {
    console.error(
      `fleet-telemetry-snapshot: budget exhausted — ${skipped} of ${jobs.length} usage artifact(s) recorded as ` +
        'incomplete (deadline-exceeded) so the snapshot still gets written. Raise TELEMETRY_BUDGET_MS / ' +
        "TELEMETRY_CONCURRENCY, or the workflow's timeout-minutes, if this persists.",
    );
  }
  return records;
}

/** Median of a numeric array, or `null` for an empty array. Exported and pure for tests. */
export function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Groups `routine-usage.json` records by routine name into per-routine run
 * count / total & median turns / total duration / summed cost-equivalent.
 *
 * Uses a `Map`, NOT a plain object, as the accumulator — a routine literally
 * named (or otherwise keyed as) `constructor` resolves `{}`'s inherited
 * `Object.prototype.constructor` instead of creating a new entry, then
 * crashes reading `.turns` off it (Codex review round 1, finding 2,
 * reproduced with `aggregateRoutineUsage([{routineName: 'constructor', ...}])`).
 *
 * Every record is schema-checked before it is aggregated: not an object, or
 * `routineName` isn't a non-empty string, is skipped entirely (unattributable
 * — there is no row to charge it to). A record explicitly marked
 * `incomplete: true` (an upstream index-truncation, download, parse or
 * budget-deadline failure — `fetchRoutineUsageRecords`) or missing/non-finite on any of its three
 * numeric fields counts toward `runCount` but NOT `recordsWithData`, so a
 * row's `partial` flag surfaces exactly the case Codex flagged: one real run
 * plus one run with null metrics must never render identically to two full
 * runs' worth of data. Numeric fields still individually accumulate
 * wherever they ARE present, so a partial row's totals are still the best
 * available lower bound, just visibly labeled as such by the caller.
 * Exported and pure for tests.
 */
export function aggregateRoutineUsage(records) {
  const byRoutine = new Map();
  for (const r of records || []) {
    if (!r || typeof r.routineName !== 'string' || !r.routineName) continue;
    let agg = byRoutine.get(r.routineName);
    if (!agg) {
      agg = {
        routineName: r.routineName,
        runCount: 0,
        recordsWithData: 0,
        turns: [],
        totalDurationMs: 0,
        totalCostUsd: 0,
        hasCost: false,
      };
      byRoutine.set(r.routineName, agg);
    }
    agg.runCount += 1;
    const numTurnsOk = Number.isFinite(r.numTurns);
    const durationOk = Number.isFinite(r.durationMs);
    const costOk = Number.isFinite(r.totalCostUsd);
    if (r.incomplete !== true && numTurnsOk && durationOk && costOk) agg.recordsWithData += 1;
    if (numTurnsOk) agg.turns.push(r.numTurns);
    if (durationOk) agg.totalDurationMs += r.durationMs;
    if (costOk) {
      agg.totalCostUsd += r.totalCostUsd;
      agg.hasCost = true;
    }
  }
  return [...byRoutine.values()]
    .map((agg) => ({
      routineName: agg.routineName,
      runCount: agg.runCount,
      recordsWithData: agg.recordsWithData,
      partial: agg.recordsWithData < agg.runCount,
      totalTurns: agg.turns.reduce((a, b) => a + b, 0),
      medianTurns: median(agg.turns),
      totalDurationMs: agg.totalDurationMs,
      totalCostUsd: agg.hasCost ? agg.totalCostUsd : null,
    }))
    .sort((a, b) => b.runCount - a.runCount || a.routineName.localeCompare(b.routineName));
}

function formatDurationTotal(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0m';
  const totalMinutes = Math.round(ms / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Renders the routine-usage telemetry markdown section. Exported and pure
 * for tests. `total_cost_usd` here is explicitly labeled a list-price
 * equivalent, never a real bill — every routine authenticates via the
 * shared `CLAUDE_CODE_OAUTH_TOKEN` plan-usage pool (`routine-template.yml`'s
 * header), not metered per-token billing.
 */
export function renderRoutineUsageSection(aggregates) {
  const header = [
    '',
    '## Routine usage telemetry',
    '',
    'Per-routine aggregation of `routine-usage` artifacts written by' +
      ' `scripts/routine-usage-report.mjs` (T-17\'s routine-fleet visibility' +
      ' gap — see module header). **`total_cost_usd` here is a LIST-PRICE' +
      ' EQUIVALENT under the shared `CLAUDE_CODE_OAUTH_TOKEN` plan-usage' +
      ' model, not a real billed dollar amount** — the actual constraint' +
      ' remains Joey\'s plan rate limit, not money.',
    '',
    '`Coverage` is `recordsWithData/runCount` — a row marked ⚠️ PARTIAL had' +
      ' at least one run whose artifact download/parse failed, was missing a' +
      ' metric, or was skipped when the collector hit its time budget; its' +
      ' totals below are a lower bound from the runs that DID report, never a' +
      ' stand-in for the missing ones.',
    '',
  ];
  if (!aggregates.length) {
    return [...header, '_No `routine-usage` artifacts found in this window._', ''].join('\n');
  }
  const rows = aggregates.map(
    (a) =>
      `| ${a.routineName} | ${a.runCount} | ${a.recordsWithData}/${a.runCount}${a.partial ? ' ⚠️ PARTIAL' : ''} | ${a.totalTurns} | ${a.medianTurns ?? '—'} | ${formatDurationTotal(a.totalDurationMs)} | ${a.totalCostUsd != null ? `$${a.totalCostUsd.toFixed(2)}` : '—'} |`,
  );
  return [
    ...header,
    '| Routine | Runs | Coverage | Total turns | Median turns | Total duration | List-price cost-equivalent |',
    '|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}

async function fetchOpenPrCount() {
  // `gh pr list` truncates at its --limit even with a large value; this repo
  // is nowhere near 200 open PRs today but the count must stay correct as it
  // grows. The search API's total_count is exact regardless of result size —
  // it's a single-number aggregate, not a paged list, so it isn't subject to
  // the pagination cap that bit the workflow-run count above.
  const { stdout } = await gh([
    'api',
    `search/issues?q=${encodeURIComponent(`repo:${REPO} is:pr is:open`)}`,
    '-X',
    'GET',
    '--jq',
    '.total_count',
  ], GH_OPTS);
  return parseInt(stdout.trim(), 10) || 0;
}

/**
 * Signed delta string, or an em-dash when there's nothing to compare
 * against (no previous snapshot, or the workflow is new this window).
 */
function delta(current, previous) {
  if (previous === undefined) return '—';
  const d = current - previous;
  return `${d >= 0 ? '+' : ''}${d}`;
}

/**
 * Builds the markdown report. Exported and pure for tests.
 *
 * Rows are the UNION of this window's and the previous snapshot's workflow
 * names — a workflow that had runs last time but zero this time (disabled,
 * removed, renamed) still gets a row showing 0 and a negative delta, which
 * is exactly the fleet-retirement signal this report exists to surface.
 * Dropping it silently would hide the change instead of reporting it.
 */
export function buildReport({ month, sinceIso, runCounts, openPrCount, previous, routineUsage = [] }) {
  const totalRuns = Object.values(runCounts).reduce((a, b) => a + b, 0);
  const previousCounts = previous?.runCounts ?? {};
  const allNames = new Set([...Object.keys(runCounts), ...Object.keys(previousCounts)]);
  const rows = [...allNames]
    .map((name) => ({ name, count: runCounts[name] ?? 0, prevCount: previousCounts[name] }))
    .sort((a, b) => b.count - a.count)
    .map(({ name, count, prevCount }) => `| ${name} | ${count} | ${delta(count, prevCount)} |`);

  const prDelta = delta(openPrCount, previous?.openPrCount);

  const lines = [
    `# Fleet telemetry snapshot — ${month}`,
    '',
    `Generated by \`scripts/fleet-telemetry-snapshot.mjs\` (report-only, zero-LLM,` +
      ` \`.github/workflows/fleet-telemetry-snapshot.yml\`). Window: workflow runs` +
      ` created on/after ${sinceIso} (last ${LOOKBACK_DAYS} days). Per-workflow` +
      ' counts come from `total_count` on a filtered per-workflow query, not one' +
      ' paginated repo-wide list, because this repo already exceeds the 1,000-run' +
      ' pagination cap that a single query would silently hit. This is the' +
      ' Actions-workflow half of T-17 (`docs/TIER2-OPTIMIZATION.md`); the Claude' +
      ' Code routine-fleet half (enabled-trigger count + cadence sum) is reported' +
      ' weekly by the Routine Auditor per `docs/agents/routine-invariants.md` §' +
      ' Auditor arithmetic — this file does not duplicate that number.',
    '',
    `**Open PRs:** ${openPrCount}${previous ? ` (Δ ${prDelta} vs. previous snapshot)` : ''}`,
    '',
    `**Total workflow runs, last ${LOOKBACK_DAYS} days:** ${totalRuns}`,
    '',
    '| Workflow | Runs (last 30d) | Δ vs. previous snapshot |',
    '|---|---|---|',
    ...rows,
    renderRoutineUsageSection(routineUsage),
  ];
  return lines.join('\n');
}

async function findPreviousSnapshot(excludeFile) {
  let files;
  try {
    files = (await readdir(OUT_DIR)).filter((f) => f.endsWith('.json') && f !== excludeFile).sort();
  } catch {
    return null;
  }
  if (!files.length) return null;
  const latest = files[files.length - 1];
  return JSON.parse(await readFile(path.join(OUT_DIR, latest), 'utf8'));
}

async function main() {
  const now = new Date();
  const month = now.toISOString().slice(0, 7); // YYYY-MM
  const sinceIso = isoDaysAgo(now, LOOKBACK_DAYS);
  const jsonFile = `${month}.json`;
  const mdFile = `${month}.md`;

  const startedAt = Date.now();
  const budgetMs = Math.max(30_000, Number(process.env.TELEMETRY_BUDGET_MS) || DEFAULT_BUDGET_MS);
  const deadline = createDeadline(budgetMs);

  // One workflow listing shared by both phases — it used to be fetched twice.
  const workflows = await fetchWorkflows();
  const [runCounts, openPrCount, routineUsageRecords] = await Promise.all([
    fetchRunCounts(sinceIso, workflows),
    fetchOpenPrCount(),
    fetchRoutineUsageRecords(sinceIso, workflows, deadline),
  ]);
  console.error(`fleet-telemetry-snapshot: collection finished in ${Math.round((Date.now() - startedAt) / 1000)}s.`);
  const previous = await findPreviousSnapshot(jsonFile);
  const routineUsage = aggregateRoutineUsage(routineUsageRecords);

  const report = buildReport({ month, sinceIso, runCounts, openPrCount, previous, routineUsage });
  const data = { month, sinceIso, generatedAt: now.toISOString(), runCounts, openPrCount, routineUsage };

  if (process.env.DRY_RUN === 'true') {
    console.log(`DRY RUN — would write docs/audits/fleet-telemetry/${mdFile} and ${jsonFile}\n\n${report}`);
    return;
  }

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(path.join(OUT_DIR, mdFile), report);
  await writeFile(path.join(OUT_DIR, jsonFile), JSON.stringify(data, null, 2) + '\n');
  console.log(`fleet-telemetry-snapshot: wrote docs/audits/fleet-telemetry/${mdFile} and ${jsonFile}`);
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  runMain(main, { name: 'fleet-telemetry-snapshot' });
}
