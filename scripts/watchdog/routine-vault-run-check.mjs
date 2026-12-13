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
// WHAT IT WATCHES: every run on main that did any work, whoever started it.
// The home clock starts the daily run by workflow_dispatch, and GitHub's late
// cron is a backup that usually finds the day done and exits green without
// working (scripts/vault/run-guard.mjs). ../vault/run-history.mjs says which runs
// worked and which finished their day. Two separate signals:
//   1. A missed day: no run finished the 16:07-to-16:07 UTC slot, judged
//      MISSED_AFTER_HOURS into it. A run's colour plays no part: a red run may
//      have published, and a green one may have skipped its agents.
//   2. A red run: any of the last N working runs failed (until the 2 newest
//      succeed), even when its day was done.
// A start the guard turned away, or whose guard broke, is neither; if that cost
// the day, signal 1 says so.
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
import { loadRuns, slotOf, slotStart, WORKFLOW } from '../vault/run-history.mjs';

export { WORKFLOW };
// How many of the most recent daily runs to look back across for a
// failure. Small on purpose: this answers "is the daily run healthy right now",
// not "audit the whole history" — that's what docs/agents/vault-run-plan.md
// is for.
export const LOOKBACK = 5;
// Failures in the window stop counting once this many of the newest daily
// runs have all succeeded, so the alert closes itself after recovery.
export const RECOVERY_STREAK = 2;
// How far into a 16:07 UTC slot an unfinished day counts as missed. The daily check
// runs at 14:35 UTC, 22.5h in; GitHub's cron has arrived as late as 21.7h in.
export const MISSED_AFTER_HOURS = 22;

const line = (r) => `- ${r.startedAt}: \`${r.conclusion}\`${r.done ? ', day finished' : ''} — ${r.url || ''}`;

/**
 * Evaluate cadence health. Pure: takes run-history rows in any order.
 *
 * @param {{runs: Array<{id?: number, conclusion?: string, startedAt: string, done?: boolean,
 *   work?: boolean, url?: string}>, now?: Date|string}} args
 */
export function evaluate({ runs, now = new Date() }) {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const daily = (runs || [])
    .filter((r) => r.work !== false)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

  if (daily.length === 0) {
    return {
      status: 'no-data',
      // Alarms (not a silent close): "never ran" is exactly what this
      // check exists to catch, not a reason to assume health.
      reason: `No daily run of \`${WORKFLOW}\` is on record, so there is no evidence the Vault Run works.`,
    };
  }

  const newest = daily[0];
  const due = slotOf(nowMs - MISSED_AFTER_HOURS * 3_600_000);
  const dueRuns = daily.filter((r) => slotOf(Date.parse(r.startedAt)) === due);
  const done = dueRuns.some((r) => r.done);
  if (!done && !dueRuns.some((r) => !r.conclusion)) {
    const day = new Date(slotStart(due)).toISOString().slice(0, 16).replace('T', ' ');
    const tried = dueRuns.length
      ? `It was tried, but no run published or finished with nothing to publish (agents paused, out of quota, or failed):\n${dueRuns.map(line).join('\n')}`
      : 'No run worked on it: the clock start and the backup cron were both missed or turned away.';
    return {
      status: 'missed-schedule',
      reason: `The day that opened ${day} UTC was not finished by any run. ${tried}`,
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
      reason: `The ${RECOVERY_STREAK} most recent daily run(s) of \`${WORKFLOW}\` succeeded (newest: ${newest.startedAt}), so the ${failures.length} earlier failure(s) among the last ${recent.length} no longer count. No missed day.`,
    };
  }

  if (failures.length > 0) {
    const lines = failures.map(line).join('\n');
    const lastSuccess = recent.find((r) => r.conclusion === 'success');
    const lastSuccessText = lastSuccess
      ? `The last success was ${lastSuccess.startedAt}.`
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
    reason: `The last ${recent.length} daily run(s) of \`${WORKFLOW}\` all succeeded (newest: ${newest.startedAt}). No missed day.`,
  };
}

function renderBody(result) {
  const heading = {
    healthy: 'The Vault Run is running daily and succeeding.',
    failing: 'A daily Vault Run failed.',
    'missed-schedule': 'A day of the Vault Run was not finished.',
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

