#!/usr/bin/env node
// Decides a routine's final outcome after `anthropics/claude-code-action` ran
// with `continue-on-error: true`. The action fails the step when a SUCCESSFUL
// session used more turns than --max-turns ("Claude reported a successful
// result after 42 turns, exceeding the configured maximum of 40"); that is a
// false failure. A genuine cutoff (`error_max_turns`), any error, or a missing
// result stays a failure.
//
// A failure message must name its cause. The action hides the session output
// ("full output hidden for security"), so for a long time a failing routine
// logged only `subtype=success is_error=true` — unreadable, and routine-failure
// issues inherited that dead end (issue #5281: six identical failures nobody
// could diagnose). The terminal result message carries the reason; this script
// surfaces it, redacted and truncated, and names the two shapes that are not
// code defects: an exhausted plan-usage window and a session that failed before
// its first API call.
//
// Three plan caps produce that shape, and all are capacity, not defects: the
// weekly window ("You've hit your weekly limit · resets 11pm (UTC)"), the
// five-hour session window ("You've hit your session limit · resets 6:30pm
// (UTC)") and the org monthly spend cap ("You've hit your org's monthly spend
// limit · ask your admin to raise it at … · your weekly limit resets 11pm
// (UTC)"). Recognising only the weekly wording made every session-cap run red
// and filed a routine-failure issue for it (issue #5899); the spend wording was
// still unrecognised and did the same to four days of Vault Run judgment jobs
// (issue #6375), which cost a Marjorie and an ops-fix run each chasing a
// non-existent code bug. Only the weekly cap pauses the fleet through the
// `claude-weekly-limit` issue; a session cap is over in hours and a spend cap
// clears when the org's window rolls or an admin raises it, so both pass with a
// warning and the next scheduled run picks the work up. A passed cap also writes
// `session=limited` to GITHUB_OUTPUT, so a caller of routine-template.yml can tell
// a session that was cut off from one that finished.
import { appendFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Redacted before anything reaches a (public) Actions log or a filed issue.
const TOKENISH =
  /(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{8,}|eyJ[A-Za-z0-9_-]{10,}|[A-Fa-f0-9]{32,}|[A-Za-z0-9+/]{40,}={0,2})/g;
const DETAIL_MAX = 240;
// Each cap's own window, used only when its reset time will not parse.
const LIMIT_FALLBACK_HOURS = { weekly: 6, session: 5, spend: 6 };
const PLAN_LIMIT = /you(?:'|’)ve hit your (weekly|session) limit\s*(?:[-–—·?]\s*)?resets\s+(.+)$/i;
// The org spend cap names no reset of its own; it trails the account's weekly
// one ("· your weekly limit resets 11pm (UTC)"), which is the only datum on
// offer and is what the cap in fact cleared on (#6375). Matched BEFORE
// PLAN_LIMIT so a spend cap can never be read as the weekly cap that pauses
// the fleet.
const SPEND_LIMIT = /you(?:'|’)ve hit your (?:org(?:anization|anisation)?(?:'|’)s )?monthly spend limit/i;
const SPEND_RESET_HINT = /your (?:weekly|session) limit resets\s+(.+?)\s*$/i;
const WEEKLY_LIMIT_LABEL = 'claude-weekly-limit';

function asDate(value) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseLimitReset(text, now) {
  const iso = text.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z)$/i);
  if (iso) return asDate(iso[1]);

  const utcTime = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*\((?:UTC|GMT)\)$/i);
  if (!utcTime) return null;
  let hour = Number(utcTime[1]) % 12;
  if (utcTime[3].toLowerCase() === 'pm') hour += 12;
  const minute = Number(utcTime[2] ?? 0);
  if (hour > 23 || minute > 59) return null;
  const reset = new Date(now);
  reset.setUTCHours(hour, minute, 0, 0);
  if (reset <= now) reset.setUTCDate(reset.getUTCDate() + 1);
  return reset;
}

/** Pure: a terminal result message -> a one-line, redacted reason, or null. */
export function resultDetail(result) {
  const raw =
    typeof result?.result === 'string'
      ? result.result
      : typeof result?.error === 'string'
        ? result.error
        : typeof result?.error?.message === 'string'
          ? result.error.message
          : '';
  const text = raw.replace(TOKENISH, '[redacted]').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > DETAIL_MAX ? `${text.slice(0, DETAIL_MAX)}…` : text;
}

/** Pure: a plan-limit result -> { kind, ...bounded reset record }, or null. */
export function planLimitInfo(result, { now = new Date() } = {}) {
  const detail = resultDetail(result) ?? '';
  const spend = SPEND_LIMIT.test(detail);
  const match = spend ? detail.match(SPEND_RESET_HINT) : detail.match(PLAN_LIMIT);
  if (!spend && !match) return null;
  const kind = spend ? 'spend' : match[1].toLowerCase();
  const detectedAt = asDate(now) ?? new Date();
  const resetText = spend ? match?.[1] : match[2];
  const parsedReset = resetText ? parseLimitReset(resetText.trim(), detectedAt) : null;
  const reset =
    parsedReset ?? new Date(detectedAt.getTime() + LIMIT_FALLBACK_HOURS[kind] * 60 * 60 * 1000);
  return {
    kind,
    detectedAt: detectedAt.toISOString(),
    resetAt: reset.toISOString(),
    parsed: Boolean(parsedReset),
  };
}

/**
 * Pure: a WEEKLY-limit result -> a bounded reset record, or null. Session caps
 * are deliberately excluded: they reset in hours and must never write the
 * `claude-weekly-limit` issue, which pauses every non-content routine.
 */
export function weeklyLimitInfo(result, options) {
  const info = planLimitInfo(result, options);
  if (info?.kind !== 'weekly') return null;
  return { detectedAt: info.detectedAt, resetAt: info.resetAt, parsed: info.parsed };
}

/** Pure: a terminal result message -> a note on why it is not a code defect, or null. */
export function failureHint(result, options) {
  const detail = resultDetail(result) ?? '';
  const planLimit = planLimitInfo(result, options);
  if (planLimit) {
    const fallback = planLimit.parsed
      ? ''
      : ` (safe ${LIMIT_FALLBACK_HOURS[planLimit.kind]}-hour fallback)`;
    if (planLimit.kind === 'spend') {
      return `the org monthly spend cap is exhausted (not this routine's code) — an admin raises it at https://claude.ai/admin-settings/usage, or it clears with the account's window, hinted ${planLimit.resetAt}${fallback}; the next scheduled run recovers`;
    }
    const window = planLimit.kind === 'session' ? ' (five-hour session window)' : '';
    return `plan usage for this account is exhausted${window}, resets ${planLimit.resetAt}${fallback} — transient, not a code defect`;
  }
  const limit = detail.match(/usage limit reached\|?(\d{10,13})?/i);
  if (limit) {
    const stamp = Number(limit[1]);
    const resets =
      Number.isFinite(stamp) && stamp > 0 ? new Date(stamp < 1e12 ? stamp * 1000 : stamp) : null;
    const when =
      resets && !Number.isNaN(resets.getTime()) ? `, resets ${resets.toISOString()}` : '';
    return `plan usage for this account is exhausted${when} — transient, not a code defect; the next scheduled run recovers`;
  }
  const noTurns =
    Number(result?.num_turns ?? 0) <= 1 &&
    Number(result?.total_cost_usd ?? 0) === 0 &&
    Object.keys(result?.modelUsage ?? {}).length === 0;
  if (noTurns && !detail) {
    return 'no model turns ran and nothing was billed — the session failed before its first API call (auth, usage limit, or a rejected CLI argument)';
  }
  return null;
}

const BOT_ACTOR = /(?:\[bot\]$|^github-actions$|^claude$)/;

/**
 * Pure: the step env -> a one-line cause for a MISSING execution file, the
 * shape where the action died in its own preflight and the session never
 * started. Nothing is read from the step log, so nothing unredacted can leak.
 *
 * Issue #7514: routine-austin-build was dispatched by `github-actions[bot]`
 * (routine-marjorie-brief's start-build-desk job) and claude-code-action
 * refused it — "Workflow initiated by non-human actor" — unless the caller
 * sets `allowed_bots`. The run died two seconds in and this script said only
 * "no execution file", so the cause lived in the step log and nowhere a
 * failure report would find it. The bot-actor shape is now named outright;
 * every other shape gets the list of what produces it and where to look.
 */
export function missingExecutionFileCause(env = process.env) {
  const actor = String(env.GITHUB_TRIGGERING_ACTOR || env.GITHUB_ACTOR || '').trim();
  const routine = String(env.ROUTINE_NAME || '').trim();
  const step = routine ? `the "Run ${routine}" step log` : "the Claude step's log";
  if (actor && BOT_ACTOR.test(actor)) {
    return `the Claude step wrote no session log and this run was started by the bot actor "${actor}" — claude-code-action refuses a bot-started run unless the calling workflow sets \`allowed_bots\` (routine-template.yml input); confirm in ${step}`;
  }
  return `the Claude step wrote no session log, so it failed before its first API call — auth (CLAUDE_CODE_OAUTH_TOKEN), a rejected CLI argument, a refused actor, or an upstream outage; the action's own error line is in ${step}`;
}

/** Pure: execution-log JSON text (or null) -> { pass, message }, plus `limited` when a plan cap cut the session off. */
export function decideOutcome(rawLog, { env = process.env, maxTurns, now, stepOutcome } = {}) {
  if (stepOutcome === 'success') return { pass: true, message: null };
  if (rawLog == null) {
    const cause = missingExecutionFileCause(env);
    return {
      pass: false,
      message: `no execution file — treating the routine step as failed · cause: ${cause}`,
      summary: cause,
    };
  }
  let log;
  try {
    log = JSON.parse(rawLog);
  } catch {
    return {
      pass: false,
      message: 'execution file is not valid JSON — treating the routine step as failed',
    };
  }
  let result = null;
  if (Array.isArray(log)) {
    for (let i = log.length - 1; i >= 0; i -= 1) {
      if (log[i] && log[i].type === 'result') {
        result = log[i];
        break;
      }
    }
  }
  if (!result)
    return {
      pass: false,
      message: 'no terminal result message — treating the routine step as failed',
    };
  const planLimit = result.is_error === true ? planLimitInfo(result, { now }) : null;
  if (planLimit) {
    return {
      pass: true,
      limited: true,
      message: failureHint(result, { now }),
      // Only the weekly cap pauses the fleet; a session cap just warns.
      ...(planLimit.kind === 'weekly' ? { weeklyLimit: weeklyLimitInfo(result, { now }) } : {}),
    };
  }
  if (result.subtype === 'success' && result.is_error === false) {
    if (!(Number(result.num_turns) > Number(maxTurns))) {
      return {
        pass: false,
        message: `action failed but the session was not over its turn cap (turns ${result.num_turns ?? 'unknown'}, cap ${maxTurns ?? 'unknown'}) — routine step failed`,
      };
    }
    return {
      pass: true,
      message: `session used ${result.num_turns ?? 'unknown'} turns (cap ${maxTurns ?? 'unknown'}) — consider raising max_turns`,
    };
  }
  const parts = [
    `session result subtype=${result.subtype ?? 'unknown'} is_error=${result.is_error ?? 'unknown'} — routine step failed`,
  ];
  const detail = resultDetail(result);
  if (detail) parts.push(`reason: ${detail}`);
  const hint = failureHint(result);
  if (hint) parts.push(hint);
  return { pass: false, message: parts.join(' · ') };
}

export function weeklyLimitIssueBody({ detectedAt, parsed, resetAt, backupResetAt, existingBody }) {
  if (backupResetAt && existingBody) {
    return String(existingBody).replace(/^claude-weekly-limit-reset-backup:.*\r?\n?/im, '')
      .replace(/^claude-weekly-limit-reset:.*$/im, `$&\nclaude-weekly-limit-reset-backup: ${backupResetAt}`);
  }
  const priorBackupReset = String(existingBody ?? '').match(/^claude-weekly-limit-reset-backup:\s*(.+)$/im)?.[1];
  return ['<!-- claude-weekly-limit -->', `claude-weekly-limit-reset: ${resetAt}`, ...(backupResetAt || priorBackupReset ? [`claude-weekly-limit-reset-backup: ${backupResetAt ?? priorBackupReset}`] : []), `claude-weekly-limit-detected: ${detectedAt}`, `claude-weekly-limit-parse: ${parsed ? 'exact' : 'fallback-6h'}`, '', 'Claude routines reached the shared weekly plan limit. This issue is updated in place.'].join('\n');
}

export function dedupeWeeklyLimitIssues(issues) {
  const unique = new Map();
  for (const issue of issues) {
    if (!issue.pull_request) unique.set(issue.number, issue);
  }
  const [keeper, ...duplicates] = [...unique.values()].sort((a, b) => a.number - b.number);
  return { keeper, duplicates };
}

export function weeklyLimitIssueUpdate(limit, issues, tokenSource) {
  const { keeper, duplicates } = dedupeWeeklyLimitIssues(issues);
  if (tokenSource === 'backup' && !keeper?.body) return { warning: 'backup token limited without a primary weekly-limit issue; leaving issue state unchanged' };
  const backupResetAt = tokenSource === 'backup' ? limit.resetAt : null;
  return { keeper, duplicates, create: !keeper, title: tokenSource === 'backup' ? keeper.title : `Claude weekly limit — resets ${limit.resetAt}`, body: weeklyLimitIssueBody({ ...limit, backupResetAt, existingBody: keeper?.body }) };
}

async function githubRequest(pathname, { body, method = 'GET', token } = {}) {
  const response = await fetch(`${process.env.GITHUB_API_URL ?? 'https://api.github.com'}${pathname}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body == null ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GitHub API ${method} ${pathname} returned ${response.status}`);
  if (response.status === 204) return null;
  return response.json();
}

async function syncWeeklyLimitIssue(limit, tokenSource) {
  const token = process.env.GH_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token || !repository) throw new Error('missing GitHub issue context');
  const base = `/repos/${repository}`;
  try {
    await githubRequest(`${base}/labels/${WEEKLY_LIMIT_LABEL}`, { token });
  } catch (error) {
    if (!String(error.message).endsWith('returned 404')) throw error;
    try {
      await githubRequest(`${base}/labels`, {
        method: 'POST',
        token,
        body: {
          name: WEEKLY_LIMIT_LABEL,
          color: 'D4C5F9',
          description: 'Claude weekly plan limit is active',
        },
      });
    } catch (createError) {
      if (!String(createError.message).endsWith('returned 422')) throw createError;
    }
  }

  const listOpen = () =>
    githubRequest(
      `${base}/issues?state=open&labels=${encodeURIComponent(WEEKLY_LIMIT_LABEL)}&per_page=100`,
      { token },
    );
  let issues = await listOpen();
  let update = weeklyLimitIssueUpdate(limit, issues, tokenSource);
  if (update.warning) return console.log(`::warning::${update.warning}`);
  const title = `Claude weekly limit — resets ${limit.resetAt}`;
  let body = update.body;
  if (issues.length === 0) {
    const created = await githubRequest(`${base}/issues`, {
      method: 'POST',
      token,
      body: { title, body, labels: [WEEKLY_LIMIT_LABEL] },
    });
    issues = [...(await listOpen()), created];
    update = weeklyLimitIssueUpdate(limit, issues, tokenSource); body = update.body;
  }
  const { keeper, duplicates } = dedupeWeeklyLimitIssues(issues);
  if (!keeper) throw new Error('weekly-limit issue was not returned after creation');
  await githubRequest(`${base}/issues/${keeper.number}`, {
    method: 'PATCH',
    token,
    body: { title: update.title, body },
  });
  for (const duplicate of duplicates) {
    await githubRequest(`${base}/issues/${duplicate.number}`, {
      method: 'PATCH',
      token,
      body: { state: 'closed', state_reason: 'duplicate' },
    });
  }
}

/** Best-effort: a one-line cause into the job summary. Never fails the step. */
async function writeStepSummary(cause) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  try {
    await appendFile(file, `**Routine step failed** — ${cause}\n`, 'utf8');
  } catch {
    console.log('::warning::could not write the failure cause to the job summary');
  }
}

async function main() {
  const stepOutcome = process.env.STEP_OUTCOME;
  const file = process.env.EXECUTION_FILE;
  let raw = null;
  if (file) {
    try {
      raw = await readFile(file, 'utf8');
    } catch {
      raw = null;
    }
  }
  const { pass, limited, message, summary, weeklyLimit } = decideOutcome(raw, {
    maxTurns: process.env.MAX_TURNS,
    stepOutcome,
  });
  // The job summary is where a failure report looks; the step log is not.
  if (summary) await writeStepSummary(summary);
  if (pass) {
    if (weeklyLimit) {
      try {
        await syncWeeklyLimitIssue(weeklyLimit, process.env.TOKEN_SOURCE);
      } catch {
        console.log('::warning::weekly limit detected, but its tracking issue could not be updated');
      }
    }
    if (message) console.log(`::warning::${message}`);
    if (limited && process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'session=limited\n', 'utf8');
    return 0;
  }
  console.log(`::error::${message}`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then((code) => {
    process.exitCode = code;
  });
}
