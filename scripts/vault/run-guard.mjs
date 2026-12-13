#!/usr/bin/env node
// One Vault Run a day, whichever starter gets there first.
//
// routine-vault-run.yml has two starters: the home clock (scripts/ops/
// clock-table.json, about 16:07 UTC) and GitHub's cron, kept as the backup,
// which usually arrives 5-16 hours late. The workflow's concurrency group stops
// two runs overlapping; this stops the second one from doing the day again.
//
//   cron backup     skip if a run did the work in the last 23 hours, or is doing it
//   clock dispatch  skip if a run did the work earlier the same UTC day
//   anyone else     always run: a person or a recovery dispatch means it
//
// A failed run is not "done", so the late cron doubles as one retry. The windows
// differ on purpose: a cron start past midnight belongs to the day before, and
// must not take today's slot from the clock.
//
// If the run history cannot be read, the cron backup fails red rather than risk
// a duplicate, and a clock dispatch runs (the clock checked the gap itself).
//
// Usage (the workflow's `guard` job): node scripts/vault/run-guard.mjs
//   env: EVENT_NAME, ACTOR, RUN_ID, REPO, GH_TOKEN, GITHUB_OUTPUT → run=true|false
import { appendFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { loadRuns } from './run-history.mjs';

export const BACKUP_WINDOW_HOURS = 23;
const CLOCK_ACTOR = 'github-actions[bot]';

/** Pure. `runs` are run-history rows; the current run is ignored by id. */
export function decide({ event, actor, runId, runs, now = Date.now() }) {
  const starter = event === 'schedule' ? 'backup' : actor === CLOCK_ACTOR ? 'clock' : 'manual';
  if (starter === 'manual') return { run: true, reason: 'started by hand' };
  const today = new Date(now).toISOString().slice(0, 10);
  const done = runs.find((r) => {
    if (String(r.id) === String(runId) || r.noop || (r.conclusion && r.conclusion !== 'success')) return false;
    return starter === 'backup'
      ? now - Date.parse(r.createdAt) < BACKUP_WINDOW_HOURS * 3_600_000
      : r.createdAt.slice(0, 10) === today;
  });
  if (done) return { run: false, reason: `run ${done.id} (${done.createdAt}) already covers this day` };
  return { run: true, reason: `no finished run covers this day (${starter} start)` };
}

export async function guard({ env = process.env, load = loadRuns, now = Date.now(), log = console.log } = {}) {
  const base = { event: env.EVENT_NAME, actor: env.ACTOR, runId: env.RUN_ID, now };
  let runs = [];
  if (decide({ ...base, runs }).reason !== 'started by hand') {
    try {
      runs = await load({ repo: env.REPO });
    } catch (err) {
      if (base.event === 'schedule') throw err;
      log(`::warning::run history unreadable (${String(err.message ?? err).split('\n')[0]}); running the clock's dispatch`);
    }
  }
  const verdict = decide({ ...base, runs });
  log(`${verdict.run ? 'run' : 'skip'}: ${verdict.reason}`);
  return verdict;
}

if (isMain(import.meta.url, process.argv[1])) {
  runMain(async () => {
    const { run } = await guard();
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
  }, { name: 'vault-run-guard' });
}
