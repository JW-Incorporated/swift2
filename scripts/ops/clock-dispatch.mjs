#!/usr/bin/env node
// Table-driven clock for the frequent workflows GitHub's cron keeps dropping
// (docs/decisions.md 2026-10-06 "Clock dispatch table"). bot-chat-poll.yml's
// 5-minute poll (primary) and watchdog.yml's backup job call this: for each
// entry in clock-table.json it dispatches the workflow on main unless a
// `schedule` or `workflow_dispatch` run started within minGapMinutes (an optional
// `notBeforeUtc` "HH:MM" also holds the entry until that UTC time of day; `weekdaysUtc`
// [0-6, 0=Sunday] limits it to those UTC weekdays, `onlyOnDateUtc` "YYYY-MM-DD" to that one
// UTC day, `notBeforeDateUtc` "YYYY-MM-DD" holds it until that day). A lane
// whose switch is off (lane-pause.mjs, from LANE_SWITCHES) is not dispatched.
// One entry's gh error never stops the others; the script always exits 0.
//
//   GH_TOKEN=... node scripts/ops/clock-dispatch.mjs [--repo owner/name]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pausedBy } from './lane-pause.mjs';

export const TABLE = JSON.parse(readFileSync(new URL('./clock-table.json', import.meta.url), 'utf8'));

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 });

const firstLine = (err) => String(err?.stderr || err?.message || err).trim().split('\n')[0];

export function dispatchOne(entry, { gh, repo, now, log }) {
  const { workflow, minGapMinutes, inputs = {}, runName, disabled, notBeforeUtc, weekdaysUtc, onlyOnDateUtc, notBeforeDateUtc, retryOnceAfterFailure } = entry;
  if (disabled) {
    log(`${workflow}: disabled${entry.disabledReason ? ` (${entry.disabledReason})` : ''}`);
    return 'disabled';
  }
  const pauseSwitch = pausedBy(workflow);
  if (pauseSwitch) {
    log(`${workflow}: paused on purpose (${pauseSwitch} is not "true") - not dispatched`);
    return 'paused';
  }
  const today = new Date(now);
  const day = today.toISOString().slice(0, 10);
  if (weekdaysUtc && !weekdaysUtc.includes(today.getUTCDay())) {
    log(`${workflow}: not a run day (UTC weekday ${today.getUTCDay()}, wants ${weekdaysUtc.join(',')}) - skipping`);
    return 'skipped';
  }
  if (onlyOnDateUtc && day !== onlyOnDateUtc) {
    log(`${workflow}: only runs on ${onlyOnDateUtc} (today ${day}) - skipping`);
    return 'skipped';
  }
  if (notBeforeDateUtc && day < notBeforeDateUtc) {
    log(`${workflow}: not before ${notBeforeDateUtc} (today ${day}) - skipping`);
    return 'skipped';
  }
  if (notBeforeUtc) {
    const [h, m] = notBeforeUtc.split(":").map(Number);
    const d = new Date(now);
    if (d.getUTCHours() * 60 + d.getUTCMinutes() < h * 60 + m) {
      log(`${workflow}: before ${notBeforeUtc} UTC - skipping`);
      return "skipped";
    }
  }
  try {
    const out = gh(['run', 'list', '--repo', repo, '--workflow', workflow, '--limit', '40', '--json', 'createdAt,event,displayTitle,conclusion']);
    // workflow_run-event runs are not clock starts; only schedule/workflow_dispatch runs count.
    const starts = JSON.parse(out || '[]').filter((r) =>
      (r.event === 'schedule' || r.event === 'workflow_dispatch')
      && (!runName || r.displayTitle === runName));
    const last = starts[0]?.createdAt;
    if (last) {
      const ageMs = now - Date.parse(last);
      // retryOnceAfterFailure: a single failed start inside the gap does not hold the next one (a second failure does).
      const inGap = starts.filter((r) => now - Date.parse(r.createdAt) < minGapMinutes * 60_000);
      const retry = retryOnceAfterFailure && inGap.length === 1 && inGap[0].conclusion === 'failure';
      if (retry) log(`${workflow}: last run failed ${Math.floor(ageMs / 60_000)}m ago - one retry`);
      if (!retry && ageMs < minGapMinutes * 60_000) {
        log(`${workflow}: last run ${Math.floor(ageMs / 60_000)}m ago (<${minGapMinutes}m) - skipping`);
        return 'skipped';
      }
    }
    const fields = Object.entries(inputs).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
    gh(['workflow', 'run', workflow, '--repo', repo, '--ref', 'main', ...fields]);
    log(`${workflow}: dispatched (last run: ${last ?? 'none'})`);
    return 'dispatched';
  } catch (err) {
    const msg = firstLine(err);
    const unknown = /HTTP 404|could not find any workflows/i.test(msg);
    log(`::warning::clock dispatch of ${workflow} failed${unknown ? ' (unknown workflow?)' : ''}: ${msg}`);
    return 'error';
  }
}

export function clockDispatch({ gh = defaultGh, repo, now = Date.now(), log = console.log, table = TABLE } = {}) {
  return table.map((entry) => ({ workflow: entry.workflow, result: dispatchOne(entry, { gh, repo, now, log }) }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--repo');
  const repo = (i > 0 && process.argv[i + 1]) || process.env.REPO || process.env.GITHUB_REPOSITORY || 'JW-Incorporated/swift2';
  try {
    clockDispatch({ repo });
  } catch (err) {
    console.log(`::warning::clock dispatch crashed: ${firstLine(err)}`);
  }
  process.exit(0);
}
