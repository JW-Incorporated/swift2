// The Vault Run's recent runs on main, newest first, shared by the one-run-a-day
// guard (run-guard.mjs) and the cadence watchdog
// (../watchdog/routine-vault-run-check.mjs).
//
// A run's colour does not say whether the day was done. A red run has often
// published its PR and failed the gate afterwards, and a green run may have
// skipped its agents (routines paused, both tokens limited). So the publish job
// records the answer itself, as a step that runs only when the day is done:
// DONE_STEP. GitHub's API gives step names, not ids, so the name is the marker,
// and run-guard.test.ts fails if the workflow stops using it.
import { gh as defaultGh } from '../lib/gh.mjs';

export const WORKFLOW = 'routine-vault-run.yml';
export const DONE_STEP = 'vault-day-done';
/** What runs older than DONE_STEP show instead; read only when the marker is absent. */
const LEGACY_DONE_STEP = 'Open or update the PR';

const DAY_MS = 86_400_000;
/** A day's slot opens when the home clock starts the run (clock-table.json) and the cron is due. */
export const SLOT_OPENS_UTC = '16:07';
const SLOT_OFFSET_MS = Date.parse(`1970-01-01T${SLOT_OPENS_UTC}:00Z`);

/** The 16:07-to-16:07 UTC slot a moment falls in, as a day number. */
export const slotOf = (ms) => Math.floor((ms - SLOT_OFFSET_MS) / DAY_MS);
export const slotStart = (slot) => slot * DAY_MS + SLOT_OFFSET_MS;

/** Did this run finish its day? */
export function isDone(jobs) {
  const steps = jobs.find((job) => job.name === 'publish')?.steps ?? [];
  const marker = steps.find((step) => step.name === DONE_STEP) ?? steps.find((step) => step.name === LEGACY_DONE_STEP);
  return marker?.conclusion === 'success';
}

/** Did this run get past the guard? False for a run that only found the day done, or whose guard broke. */
export const isWork = (jobs) => jobs.some((job) => job.name !== 'guard' && job.conclusion !== 'skipped');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** GitHub's API fails in short bursts; three tries before the caller has to decide blind. */
async function readJson(gh, args, sleep) {
  for (const delay of [5_000, 20_000, null]) {
    try {
      return JSON.parse((await gh(args)).stdout || 'null');
    } catch (err) {
      if (delay === null) throw err;
      await sleep(delay);
    }
  }
  return null;
}

/**
 * @param {{repo?: string, limit?: number, since?: number, gh?: Function, sleep?: Function}} [options]
 *   `since` (ms) skips older runs, so the guard reads only the current slot's jobs.
 * @returns {Promise<Array<{id: number, startedAt: string, event: string, conclusion: string, url: string, done: boolean, work: boolean}>>}
 *   A run still going has an empty conclusion, `done: false` and `work: true`.
 */
export async function loadRuns({ repo, limit = 12, since = 0, gh = defaultGh, sleep = wait } = {}) {
  const repoArgs = repo ? ['--repo', repo] : [];
  const listed = await readJson(gh, [
    'run', 'list', ...repoArgs, '--workflow', WORKFLOW, '--branch', 'main',
    '--json', 'databaseId,conclusion,createdAt,event,url', '--limit', String(limit),
  ], sleep);
  const runs = [];
  for (const raw of listed ?? []) {
    if (Date.parse(raw.createdAt) < since) continue;
    const run = { id: raw.databaseId, startedAt: raw.createdAt, event: raw.event, conclusion: raw.conclusion ?? '', url: raw.url, done: false, work: true };
    if (run.conclusion) {
      const jobs = (await readJson(gh, ['run', 'view', String(run.id), ...repoArgs, '--json', 'jobs'], sleep))?.jobs ?? [];
      run.done = isDone(jobs);
      run.work = isWork(jobs);
    }
    runs.push(run);
  }
  return runs.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}
