// Is the Tidewatch collector alive? Run by watchdog.yml on every trigger.
// tidewatch.yml is dispatch-only, so the schedule-based checks never see it, and
// its own hourly alarm lives in tidewatch-shadow-report, which is paused
// (docs/AUTOMATION.md "Paused lanes"). Same two limits as evaluateAlerts in
// scripts/tidewatch/shadow-report.mjs: nothing started for 2 hours, or 3 failed
// sweeps in 6 hours (successes in between do not hide them).
//
//   gh run list --workflow tidewatch.yml --json createdAt,conclusion | node scripts/watchdog/tidewatch-check.mjs
//       prints one line per problem; nothing when healthy
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const HOUR = 3_600_000;
const FAILED = new Set(['failure', 'timed_out', 'startup_failure']);

export function tidewatchProblems(runs, now = Date.now()) {
  const problems = [];
  const started = runs.map((r) => ({ ...r, at: Date.parse(r.createdAt) })).filter((r) => Number.isFinite(r.at));
  const last = Math.max(...started.map((r) => r.at));
  if (!(now - last <= 2 * HOUR)) {
    problems.push(`no collector run started in the last 2 hours (last: ${Number.isFinite(last) ? new Date(last).toISOString() : 'none on record'})`);
  }
  const failed = started.filter((r) => now - r.at <= 6 * HOUR && FAILED.has(r.conclusion)).length;
  if (failed >= 3) problems.push(`${failed} collector runs failed in the last 6 hours`);
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const p of tidewatchProblems(JSON.parse(readFileSync(0, 'utf8')))) console.log(p);
}
