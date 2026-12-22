#!/usr/bin/env node
// Once-per-week guard for a workflow that both GitHub's cron and the home clock
// (scripts/ops/clock-dispatch.mjs) can start. A late cron start must not run a
// second time after the clock already ran it. Only the `schedule` start is ever
// held back: a manual or clock dispatch always goes. Fails open: if the run
// list cannot be read the run goes ahead (a double run beats a missed one).
//
//   WORKFLOW=x.yml RUN_ID=$GITHUB_RUN_ID EVENT=$GITHUB_EVENT_NAME [TITLE=<display title>] \
//   GH_TOKEN=... node scripts/ops/ran-this-week.mjs   -> writes go=true|false to $GITHUB_OUTPUT
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Monday 00:00 UTC of the ISO week holding `now` (ms), as an ISO string. */
export function weekStart(now) {
  const d = new Date(now);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString();
}

/** True when another schedule/dispatch run (not `runId`) started this week; `title` narrows by run name. */
export function startedThisWeek(runs, { now, runId, title }) {
  const since = Date.parse(weekStart(now));
  return runs.some((r) =>
    String(r.databaseId) !== String(runId)
    && (r.event === 'schedule' || r.event === 'workflow_dispatch')
    && (!title || r.displayTitle === title)
    && Date.parse(r.createdAt) >= since);
}

export function decide({ event, runs, now, runId, title }) {
  if (event !== 'schedule') return true;
  return !startedThisWeek(runs, { now, runId, title });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { WORKFLOW, RUN_ID, EVENT, TITLE, GITHUB_OUTPUT, GITHUB_REPOSITORY } = process.env;
  let go = true;
  try {
    const out = execFileSync('gh', ['run', 'list', '--repo', GITHUB_REPOSITORY, '--workflow', WORKFLOW, '--limit', '30', '--json', 'databaseId,createdAt,event,displayTitle'], { encoding: 'utf8', timeout: 30_000 });
    go = decide({ event: EVENT, runs: JSON.parse(out || '[]'), now: Date.now(), runId: RUN_ID, title: TITLE });
  } catch (err) {
    console.log(`::warning::ran-this-week could not read the run list, going ahead: ${String(err?.message ?? err).split('\n')[0]}`);
  }
  console.log(go ? `${WORKFLOW}: first start this week - going ahead` : `${WORKFLOW}: already started this week (home clock) - skipping this cron start`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `go=${go}\n`);
}
