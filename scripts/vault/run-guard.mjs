#!/usr/bin/env node
// One Vault Run a day, whichever starter gets there first.
//
// routine-vault-run.yml has two starters: the home clock (scripts/ops/
// clock-table.json, from 16:07 UTC) and GitHub's cron, kept as the backup, which
// usually arrives 5-16 hours late. Every start belongs to the 16:07-to-16:07 UTC
// slot it was created in, and is skipped when a run of that slot already
// finished the day (run-history.mjs `isDone`, which does not look at the run's
// colour). So the late cron is the retry for a clock run that did not finish,
// and never takes the next day's slot. A person's start always runs.
//
// Runs never overlap (the workflow's concurrency group), so an unfinished run in
// the list is one waiting behind this one, not one doing the day.
//
// If the history cannot be read, the start is skipped with a warning, not run: a
// second paid run is the costlier mistake, and the other starter comes later in
// the slot. If neither gets through, the watchdog reports the missed day.
//
// Usage (the workflow's `guard` job): node scripts/vault/run-guard.mjs
//   env: EVENT_NAME, ACTOR, RUN_ID, REPO, GH_TOKEN, GITHUB_OUTPUT
//   → run=true|false, date=<UTC date of this start>, started=<UTC time of this start>
import { appendFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { loadRuns, slotOf, slotStart } from './run-history.mjs';

const CLOCK_ACTOR = 'github-actions[bot]';

export const isManual = ({ event, actor }) => event !== 'schedule' && actor !== CLOCK_ACTOR;

/** Pure, for a clock or cron start. `runs` are run-history rows; this run's own row gives its creation time. */
export function decide({ runId, runs, now = Date.now() }) {
  const own = runs.find((r) => String(r.id) === String(runId));
  const slot = slotOf(own ? Date.parse(own.startedAt) : now);
  const done = runs.find((r) => r !== own && r.done && slotOf(Date.parse(r.startedAt)) === slot);
  const day = new Date(slotStart(slot)).toISOString().slice(0, 10);
  return done
    ? { run: false, reason: `run ${done.id} (${done.startedAt}) already finished the ${day} slot` }
    : { run: true, reason: `no run has finished the ${day} slot` };
}

export async function guard({ env = process.env, load = loadRuns, now = Date.now(), log = console.log } = {}) {
  let verdict;
  if (isManual({ event: env.EVENT_NAME, actor: env.ACTOR })) {
    verdict = { run: true, reason: 'started by hand' };
  } else {
    try {
      // A start can wait behind a running one past 16:07, so read the slot before as well.
      const runs = await load({ repo: env.REPO, since: slotStart(slotOf(now) - 1) });
      verdict = decide({ runId: env.RUN_ID, runs, now });
    } catch (err) {
      verdict = { run: false, reason: 'the run history could not be read' };
      log(`::warning::run history unreadable (${String(err?.message ?? err).split('\n')[0]}); skipping this start, the next starter decides again`);
    }
  }
  log(`${verdict.run ? 'run' : 'skip'}: ${verdict.reason}`);
  return verdict;
}

if (isMain(import.meta.url, process.argv[1])) {
  runMain(async () => {
    const started = `${new Date().toISOString().slice(0, 19)}Z`;
    const { run } = await guard();
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\ndate=${started.slice(0, 10)}\nstarted=${started}\n`);
  }, { name: 'vault-run-guard' });
}
