// A green model invocation is not evidence that the intake bridge ran.
// Check its durable, run-specific receipt on the existing shared log.
//
// When the session leaves NO receipt at all (run 47158407992: the model step
// ended `success`, `is_error: false`, 20 of 40 turns, 0 permission denials, and
// still filed nothing and commented nowhere), this check used to report only
// the absence — with a hint pointing at the digest read, which is the wrong
// layer. So it now writes the blocked receipt itself, naming which layer
// actually dropped it, and still fails the run.
import { findToken, ghApi, httpsRequest } from '../lib/gh.mjs';
import { runMain } from '../lib/cli.mjs';

const LOG_ISSUE = 502;
const RECEIPT_AUTHORS = new Set(['github-actions[bot]', 'claude[bot]']);

// The line that marks a receipt as the workflow's own, written because the
// session left none. A model-written receipt never carries it, and no
// workflow-written one is ever counted as a model receipt.
export const WORKFLOW_RECEIPT_LINE = 'receipt-written-by: workflow';

// `Run ${{ inputs.routine_name }}` in routine-template.yml, with this
// workflow's own routine_name. Matched loosely so a prefix is enough.
const MODEL_STEP_RE = /^Run News Triage/;

function attemptMarker({ runId, attempt, startedAt }) {
  if (!/^\d+$/.test(String(runId)) || !/^\d+$/.test(String(attempt))) {
    throw new Error('A numeric run ID and attempt are required');
  }
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) throw new Error('A valid run start time is required');
  return { marker: `news-triage-run: ${runId}/${attempt}`, start };
}

/** Trimmed lines of a comment this attempt could have authored, else null. */
function receiptLines(comment, start) {
  if (!RECEIPT_AUTHORS.has(comment.user?.login)) return null;
  const created = Date.parse(comment.created_at);
  if (!Number.isFinite(created) || created < start) return null;
  return String(comment.body ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim());
}

function receiptFinder(matches) {
  return (comments, context) => {
    const { marker, start } = attemptMarker(context);
    return comments.find((comment) => {
      const lines = receiptLines(comment, start);
      return Boolean(lines) && lines.includes(marker) && matches(lines);
    });
  };
}

function modelReceiptFinder(outcome) {
  return receiptFinder(
    (lines) =>
      !lines.includes(WORKFLOW_RECEIPT_LINE) &&
      lines.some((line) => /^consumed-snapshot: \S+\.md$/.test(line)) &&
      lines.some((line) => /^stories-reviewed: \d+$/.test(line)) &&
      lines.some((line) => outcome.test(line)),
  );
}

/** A receipt proving triage completed: outcome `filed` or `no-items`. */
export const findReceipt = modelReceiptFinder(/^triage-outcome: (filed|no-items)$/);

// `blocked` is a real receipt the prompt tells the model to write when it
// cannot read or verify the digest, and the run must stay red for it — the
// data upstream is broken. But it is NOT a silent exit, and reporting it as
// "left no completed receipt" sends triage of the failure at the wrong layer
// (issue #7283: 12 days of a dead news-worker source read as a missing
// receipt). Name it for what it is instead.
export const findBlockedReceipt = modelReceiptFinder(/^triage-outcome: blocked$/);

/** The receipt this check wrote for an attempt whose session left none. */
export const findWorkflowReceipt = receiptFinder((lines) => lines.includes(WORKFLOW_RECEIPT_LINE));

/**
 * Which layer dropped the receipt, read from the run's own job steps — the
 * only evidence that survives the session (the transcript does not).
 * `writeReceipt` is false when no triage ran at all, so a paused or
 * re-run-only attempt never posts a receipt for work nobody attempted.
 */
export function diagnoseMissingReceipt(jobs) {
  const list = Array.isArray(jobs) ? jobs : [];
  const job = list.find((entry) => /run-routine$/.test(String(entry?.name ?? ''))) ?? list[0];
  if (!job) {
    return {
      writeReceipt: false,
      cause: 'This attempt exposed no routine job, so the layer that dropped the receipt is unknown — check the run itself.',
    };
  }
  const step = (job.steps ?? []).find((entry) => MODEL_STEP_RE.test(String(entry?.name ?? '')));
  if (!step) {
    return {
      writeReceipt: false,
      cause: `The \`${job.name}\` job ended \`${job.conclusion}\` and exposed no News Triage session step, so the layer that dropped the receipt is unknown.`,
    };
  }
  if (step.conclusion === 'skipped') {
    return {
      writeReceipt: false,
      cause: 'The session never started — the pause/weekly-limit guard skipped it (`scripts/routines/limit-gate.mjs`), so no triage ran to receipt. Check `ROUTINES_PAUSED` and the weekly limit, not the digest.',
    };
  }
  if (step.conclusion === 'success') {
    return {
      writeReceipt: true,
      cause:
        'The session ended `success` and still posted nothing: a silent exit inside the session — not an upstream digest failure, and not a bug in this check. ' +
        'The transcript is not retained (`routine-template.yml` runs claude-code-action with `show_full_output: false` and never uploads `claude-execution-output.json`), ' +
        'so the model-side reason cannot be recovered after the fact; re-dispatch `routine-news-triage.yml` to reproduce it.',
    };
  }
  return {
    writeReceipt: true,
    cause: `The session step ended \`${step.conclusion}\`, so the session failed before it could write a receipt — triage that step's log, not the digest.`,
  };
}

export async function causeOfMissingReceipt({ repo, runId, attempt, api = ghApi }) {
  try {
    const payload = await api(
      `/repos/${repo}/actions/runs/${runId}/attempts/${attempt}/jobs?per_page=100`,
    );
    return diagnoseMissingReceipt(payload?.jobs);
  } catch (error) {
    return {
      writeReceipt: false,
      cause: `This attempt's job steps could not be read (${error.message}), so the layer that dropped the receipt is unknown.`,
    };
  }
}

/**
 * Deliberately carries no `consumed-snapshot` or `stories-reviewed` line, so
 * it can never be mistaken for proof that triage ran, and `triage-outcome:
 * blocked`, so the run stays red.
 */
export function blockedReceiptBody({ repo, runId, attempt, cause, now = new Date() }) {
  return [
    `**News Triage run — ${now.toISOString().slice(0, 10)} — no receipt from the session (written by the workflow)**`,
    '',
    `news-triage-run: ${runId}/${attempt}`,
    'triage-outcome: blocked',
    WORKFLOW_RECEIPT_LINE,
    '',
    `The session left no receipt of its own, so \`verify-receipt\` wrote this one. ${cause}`,
    '',
    `Run: https://github.com/${repo}/actions/runs/${runId}/attempts/${attempt}`,
    '',
    'This records the failure; it does not clear it. The run stays RED, and nothing here counts as triage — the next healthy run writes its own `filed`/`no-items` receipt.',
  ].join('\n');
}

export async function postLogComment({
  repo,
  issue = LOG_ISSUE,
  body,
  token = findToken(),
  request = httpsRequest,
}) {
  if (!token) throw new Error('no GH_TOKEN/GITHUB_TOKEN in this job');
  const response = await request(`https://api.github.com/repos/${repo}/issues/${issue}/comments`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'user-agent': 'swift2-news-triage',
      'x-github-api-version': '2022-11-28',
    },
    body: JSON.stringify({ body }),
  });
  const text = response.text ?? '';
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`POST /issues/${issue}/comments → ${response.status} ${text.slice(0, 200)}`);
  }
  return text ? JSON.parse(text) : null;
}

export async function classifyAttempt({ repo, runId, attempt, api = ghApi }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error('A repository is required');
  if (!/^\d+$/.test(String(runId)) || !/^\d+$/.test(String(attempt))) {
    throw new Error('A numeric run ID and attempt are required');
  }
  const run = await api(`/repos/${repo}/actions/runs/${runId}/attempts/${attempt}`);
  const startedAt = run.run_started_at;
  if (!Number.isFinite(Date.parse(startedAt))) throw new Error('Run start time unavailable');
  const context = { runId, attempt, startedAt };
  // `since` filters updated_at. findReceipt separately requires created_at,
  // so editing an old receipt can never satisfy a new invocation.
  let blocked;
  let workflow;
  for (let page = 1; page <= 20; page++) {
    const comments = await api(
      `/repos/${repo}/issues/${LOG_ISSUE}/comments?since=${encodeURIComponent(startedAt)}&per_page=100&page=${page}`,
    );
    if (!Array.isArray(comments)) throw new Error('Invalid comments response');
    const receipt = findReceipt(comments, context);
    if (receipt) return { status: 'complete', receipt, startedAt };
    blocked ??= findBlockedReceipt(comments, context);
    workflow ??= findWorkflowReceipt(comments, context);
    if (comments.length < 100) break;
  }
  if (blocked) return { status: 'blocked', receipt: blocked, startedAt };
  if (workflow) return { status: 'workflow-blocked', receipt: workflow, startedAt };
  return { status: 'missing', startedAt };
}

export function receiptFailureMessage({ status, receipt, cause }, { runId, attempt }) {
  if (status === 'blocked') {
    return `News Triage ${runId}/${attempt} reported triage-outcome: blocked — it ran but could not read or verify the digest (${receipt.html_url}). Fix the upstream digest (news-worker ingest / news-digest snapshots), not this run.`;
  }
  if (status === 'workflow-blocked') {
    return `News Triage ${runId}/${attempt} left no receipt of its own and the workflow wrote a blocked one naming the cause (${receipt.html_url}). Triage the session that produced no receipt, not the digest.`;
  }
  return (
    `News Triage ${runId}/${attempt} left no completed receipt on #${LOG_ISSUE}. ` +
    (cause ??
      'Check the digest read, issue filing and run-log delivery; Claude success alone does not prove triage ran.')
  );
}

export async function verifyReceipt({ repo, runId, attempt, api = ghApi }) {
  const result = await classifyAttempt({ repo, runId, attempt, api });
  if (result.status === 'complete') return result.receipt;
  throw new Error(receiptFailureMessage(result, { runId, attempt }));
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'check-triage-receipt.mjs') {
  runMain(async () => {
    const repo = process.env.GITHUB_REPOSITORY;
    const runId = process.env.GITHUB_RUN_ID;
    const attempt = process.env.GITHUB_RUN_ATTEMPT;
    const result = await classifyAttempt({ repo, runId, attempt });
    if (result.status === 'complete') {
      console.log(`News Triage receipt verified: ${result.receipt.html_url}`);
      return;
    }
    if (result.status === 'missing') {
      const { cause, writeReceipt } = await causeOfMissingReceipt({ repo, runId, attempt });
      result.cause = cause;
      if (writeReceipt) {
        try {
          const posted = await postLogComment({
            repo,
            body: blockedReceiptBody({ repo, runId, attempt, cause }),
          });
          console.log(
            `::warning::No session receipt; wrote a blocked one on #${LOG_ISSUE}: ${posted?.html_url ?? '(posted, no url returned)'}`,
          );
        } catch (error) {
          console.log(
            `::warning::No session receipt, and the blocked receipt could not be written on #${LOG_ISSUE}: ${error.message}`,
          );
        }
      }
    }
    throw new Error(receiptFailureMessage(result, { runId, attempt }));
  });
}
