// Vault Run scheduled-cadence watchdog — deterministic, zero-AI.
//
// WHY THIS EXISTS. The founder asked (human-action swift2#58) that "confirm
// vault-run holds up under daily scheduling" stop being a recurring human
// check-in and instead be watched and reported by automation.
//
// BACKGROUND (2026-09-12). routine-vault-run.yml's SCHEDULED runs failed four
// days straight (2026-09-06 through 2026-09-09). A turn-budget fix landed
// 2026-09-10 (workflow_dispatch on branch fix/vault-run-turn-budget, then
// merged to main) and the very next scheduled run, 2026-09-11, succeeded.
// That is one clean day of scheduled data — not enough to call it durably
// fixed — so rather than a one-off human recheck, this script watches every
// future scheduled run and reports itself, the same shape as
// news-worker-rotation-check.mjs / karen-post-repair-check.mjs.
//
// WHAT IT WATCHES: every run on main that did the day's work, whoever started
// it. The home clock starts the daily run by workflow_dispatch, and GitHub's
// late cron is only a backup that usually finds the day done and exits green
// without working (scripts/vault/run-guard.mjs), so watching `schedule` runs
// would read those no-ops as health. ../vault/run-history.mjs marks them.
//   1. Any of the last N daily runs failed (until the 2 newest succeed).
//   2. No daily run has started in the last ~26h (missed day) — the clock
//      starts it at about 16:07 UTC, so 26h gives a comfortable grace window.
//
// Feeds the SAME real-email alert lane every other watchdog.yml check
// already uses (a persistent `watchdog-alert`-labelled GitHub issue via
// scripts/watchdog/upsert-alert.sh, which itself calls send-mail.py) rather
// than inventing a new channel — batch, don't spam, and one evolving issue
// per condition instead of a new one every day.
//
// Usage: node --use-env-proxy scripts/watchdog/routine-vault-run-check.mjs \
//          --repo owner/name --alert-body /tmp/alert-body.md
// Exit: 0 = nothing to alarm on (recent daily runs all succeeded or are
//           still pending, within the grace window since the last one) —
//           caller closes.
//       1 = a daily run failed, a day appears to have been missed, or there
//           is no run history at all — caller opens.
//       2 = the check itself broke — caller must not report this as "clear".
import { writeFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { loadRuns, WORKFLOW } from '../vault/run-history.mjs';

export { WORKFLOW };
// How many of the most recent daily runs to look back across for a
// failure. Small on purpose: this answers "is the daily run healthy right now",
// not "audit the whole history" — that's what docs/agents/vault-run-plan.md
// is for.
export const LOOKBACK = 5;
// Failures in the window stop counting once this many of the newest daily
// runs have all succeeded, so the alert closes itself after recovery.
export const RECOVERY_STREAK = 2;
// The clock starts it daily at about 16:07 UTC. 26h is a full day plus a couple
// of hours' grace before calling a missed day an alarm rather than noise.
export const MISSED_SCHEDULE_HOURS = 26;

/**
 * Evaluate cadence health. Pure — takes already-fetched runs (newest first is
 * not assumed; this sorts) and drops the no-op ones, so it is unit-testable
 * without gh.
 *
 * @param {{runs: Array<{conclusion?: string, createdAt: string, noop?: boolean,
 *   url?: string}>, now?: Date|string}} args
 */
export function evaluate({ runs, now = new Date() }) {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const daily = (runs || [])
    .filter((r) => !r.noop)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  if (daily.length === 0) {
    return {
      status: 'no-data',
      // Alarms (not a silent close): "never ran" is exactly what this
      // check exists to catch, not a reason to assume health.
      reason: `No daily run of \`${WORKFLOW}\` is on record, so there is no evidence the Vault Run works.`,
    };
  }

  const newest = daily[0];
  const ageH = (nowMs - Date.parse(newest.createdAt)) / 3_600_000;
  if (ageH > MISSED_SCHEDULE_HOURS) {
    return {
      status: 'missed-schedule',
      reason: `The newest daily run started ${Math.round(ageH)}h ago (run ${newest.url || newest.databaseId || ''}, ${newest.createdAt}) — expected at least one within ${MISSED_SCHEDULE_HOURS}h. The 16:07 UTC clock start and the backup cron both appear to have been missed.`,
    };
  }

  const recent = daily.slice(0, LOOKBACK);
  const failures = recent.filter((r) => r.conclusion && r.conclusion !== 'success');
  const pending = recent.filter((r) => !r.conclusion);

  const recovered =
    daily.length >= RECOVERY_STREAK &&
    daily.slice(0, RECOVERY_STREAK).every((r) => r.conclusion === 'success');

  if (failures.length > 0 && recovered) {
    return {
      status: 'healthy',
      reason: `The ${RECOVERY_STREAK} most recent daily run(s) of \`${WORKFLOW}\` succeeded (newest: ${newest.createdAt}), so the ${failures.length} earlier failure(s) among the last ${recent.length} no longer count. No missed day (newest run ${Math.round(ageH)}h ago).`,
    };
  }

  if (failures.length > 0) {
    const lines = failures
      .map((r) => `- ${r.createdAt}: \`${r.conclusion}\` — ${r.url || ''}`)
      .join('\n');
    const lastSuccess = recent.find((r) => r.conclusion === 'success');
    const lastSuccessText = lastSuccess
      ? `The last success was ${lastSuccess.createdAt}.`
      : `No success among the last ${recent.length}.`;
    return {
      status: 'failing',
      reason: `${failures.length} of the last ${recent.length} daily run(s) of \`${WORKFLOW}\` did not succeed. ${lastSuccessText} It clears once the ${RECOVERY_STREAK} most recent daily runs both succeed.\n${lines}`,
      failures,
    };
  }

  if (pending.length > 0) {
    return {
      status: 'pending',
      reason: `${pending.length} of the last ${recent.length} daily run(s) of \`${WORKFLOW}\` are still in progress (no verdict yet); the rest that have concluded all succeeded. Not alarming while a run is still live.`,
    };
  }

  return {
    status: 'healthy',
    reason: `The last ${recent.length} daily run(s) of \`${WORKFLOW}\` all succeeded (newest: ${newest.createdAt}). No missed day (newest run ${Math.round(ageH)}h ago, within the ${MISSED_SCHEDULE_HOURS}h grace window).`,
  };
}

function renderBody(result) {
  const heading = {
    healthy: 'The Vault Run is running daily and succeeding.',
    failing: 'A daily Vault Run failed.',
    'missed-schedule': 'A day of the Vault Run appears to have been missed.',
    'no-data': 'No Vault Run is on record.',
    pending: 'A recent run is still in progress — no verdict yet, nothing alarming so far.',
  }[result.status];
  return (
    `@sffan15-sys — ${heading}\n\n${result.reason}\n\n` +
    `(This is the standing routine-vault-run cadence watchdog, ` +
    `scripts/watchdog/routine-vault-run-check.mjs — replaces the one-off ` +
    `founder recheck filed as swift2#58. See docs/agents/vault-run-plan.md ` +
    `for the orchestrator's own history.)\n`
  );
}

/** Alert body used when the check itself breaks (exit 2) — never claims "clear". */
function renderErrorBody(message) {
  return (
    `@sffan15-sys — the routine-vault-run cadence watchdog itself failed to run: ${message}\n\n` +
    `This is NOT a "the schedule is healthy" signal — it means the check could not evaluate ` +
    `\`${WORKFLOW}\`'s recent runs at all. Investigate scripts/watchdog/routine-vault-run-check.mjs ` +
    `and the \`gh\` calls it makes before assuming anything about the Vault Run's own health.\n`
  );
}

async function main() {
  const argv = process.argv.slice(2);
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i === -1 ? undefined : argv[i + 1];
  };
  const repo = arg('--repo') ?? process.env.REPO ?? process.env.GITHUB_REPOSITORY;
  // Twice the lookback and a little more: up to every other run is a no-op cron.
  const result = evaluate({ runs: await loadRuns({ repo, limit: LOOKBACK * 2 + 2 }) });
  console.log(`routine-vault-run-check: ${result.status} — ${result.reason}`);

  const alertFile = arg('--alert-body');
  if (alertFile) writeFileSync(alertFile, renderBody(result));

  return result.status === 'failing' || result.status === 'missed-schedule' || result.status === 'no-data' ? 1 : 0;
}

const invokedDirectly =
  process.argv[1] && process.argv[1].split(/[\\/]/).pop() === 'routine-vault-run-check.mjs';
if (invokedDirectly) {
  runMain(async () => {
    try {
      return await main();
    } catch (e) {
      console.error(`\u2717 routine-vault-run check could not run: ${e.message}`);
      const argv = process.argv.slice(2);
      const i = argv.indexOf('--alert-body');
      const alertFile = i === -1 ? undefined : argv[i + 1];
      if (alertFile) writeFileSync(alertFile, renderErrorBody(e.message));
      return 2;
    }
  }, { name: 'routine-vault-run-check' });
}

