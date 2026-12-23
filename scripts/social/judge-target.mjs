#!/usr/bin/env node
// judge-target — which PR the independent social judge (.github/workflows/
// social-draft-judge.yml) may run on, and which open Tree drafts still need it.
//
// WHY. Since 2026-12-02 GitHub refuses to start `pull_request_target` runs on
// this public repo (#7355: startup_failure, observed on auto-merge-content.yml
// from 22:46 UTC; inferred for the judge, which has had no pull request event
// since), and that trigger was the judge's only entry point. Without a judge record social-tree-approve.yml refuses a
// draft, so nothing posts. The judge can now also start from a trusted
// `workflow_dispatch` with a PR number; this script is the gate both entry
// points share (`resolve`) and the sweep that finds drafts nobody judged
// (`sweep`, run by social-judge-sweep.yml on the 5-minute clock).
//
// Read-only: every PR fact comes from the API as DATA (queue files are read
// through the contents API, never checked out or executed). The only writes are
// `sweep --dispatch`'s: it adds the social-draft label to a Tree draft holding queue
// files that lacks it (#7394; social-approval-notify.yml cannot start either), and
// dispatches social-draft-judge.yml on main.
//
// resolve: node judge-target.mjs resolve --pr N --repo OWNER/NAME
//          (EVENT_NAME / TRIGGERING_ACTOR from the env gate a workflow_dispatch)
// sweep:   node judge-target.mjs sweep --repo OWNER/NAME [--dispatch]
// others:  node judge-target.mjs others --pr N --repo OWNER/NAME --out FILE   (read-only)
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DRAFT_LABEL } from './lib/draft-prs.mjs';
import { bodyHash } from './lib/judge-rubric.mjs';
import { MAX_APPROVE_ATTEMPTS, failedAttempts, isMachineryCommit, isStampRevert } from './lib/machinery-commits.mjs';
import { judgedContent, strictReview } from './lib/reel-item.mjs';
import { needsRescue } from './lib/rescue-plan.mjs';
import { TREE_COMMIT_AUTHORS, TREE_PR_AUTHORS, buildMeta, ghApiJson, isTreeDraftRef, normalizePrNumber } from './tree-approve-gate.mjs';

export const JUDGE_WORKFLOW = 'social-draft-judge.yml';
/** Who may start a judge run by dispatch: the owner/Tree login, and this repo's own token (the sweep). */
export const JUDGE_DISPATCHERS = ['sffan15-sys', 'github-actions[bot]'];
export const MAX_DISPATCHES = 3;
// Which head commits are the machinery's own: one rule, shared with approve-retry.mjs.
export { MACHINERY_EMAIL, MACHINERY_SUBJECT_RE, POLL_STAMP_EMAIL, POLL_STAMP_SUBJECT_RE, STAMP_REVERT_SUBJECT_RE, isMachineryCommit } from './lib/machinery-commits.mjs';

export const QUEUE_RE = /^social\/queue\/[A-Za-z0-9][A-Za-z0-9._-]*\.json$/;

/**
 * May the judge run on this PR? Never ok on doubt: any failed requirement is `ok: false` with a
 * reason code; an API failure is also `error: true` (an operational error, not a verdict).
 */
export function resolveTarget({ repo, pr, event = '', actor = '', ghApi = ghApiJson }) {
  const no = (reason, extra = {}) => ({ ok: false, reason, pr: '', headRef: '', headSha: '', ...extra });
  let n;
  try {
    n = normalizePrNumber(pr);
  } catch {
    return no('bad-pr-number');
  }
  if (event === 'workflow_dispatch' && !JUDGE_DISPATCHERS.includes(actor)) return no('dispatcher-not-allowed', { pr: n });
  // buildMeta's merge base is not needed here, so its compare call is answered locally.
  const api = (p) => (p.includes('/compare/') ? {} : ghApi(p));
  let meta;
  try {
    meta = buildMeta({ repo, pr: n, ghApi: api });
  } catch (err) {
    return no('api-error', { pr: n, error: true, detail: String(err?.message ?? err) });
  }
  const m = meta.pr;
  const authors = Array.isArray(meta.commitAuthors) ? meta.commitAuthors : [];
  const reason =
    m.state !== 'open' ? 'not-open'
    : m.base !== 'main' ? 'wrong-base'
    : m.cross !== false ? 'cross-repo'
    : !isTreeDraftRef(m.headRef) ? 'not-draft-ref'
    : !/^[0-9a-f]{40}$/.test(m.headSha ?? '') ? 'bad-head-sha'
    : !TREE_PR_AUTHORS.includes(m.author) ? 'author-not-allowed'
    : authors.length === 0 ? 'no-commits'
    : authors.some((a) => !TREE_COMMIT_AUTHORS.includes(a)) ? 'commit-author-not-allowed'
    : '';
  if (reason) return no(reason, { pr: n });
  return { ok: true, reason: 'eligible', pr: n, headRef: m.headRef, headSha: m.headSha };
}

export function listPages(ghApi, base, maxPages = 30) {
  const rows = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const batch = ghApi(`${base}${base.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error(`unexpected response from ${base}`);
    rows.push(...batch);
    if (batch.length < 100) return rows;
  }
  throw new Error(`more than ${maxPages * 100} rows from ${base}`);
}

/**
 * A claim or hand-made piece (strictReview) whose judge record has no facts check: judged before the strict bar
 * (docs/decisions.md 2026-12-21), so it counts as not judged. Once the judge writes `review.facts` (supported or
 * not) this is false, so a re-judged draft is never swept again.
 */
export const needsFactsJudge = (item) => Boolean(item) && !item.approval && strictReview(item) && !item?.critique?.judge?.review?.facts;
/** Only our own judge commit may be judged on top of, and only for that: never a stamp (#7853). */
const JUDGE_COMMIT_RE = /^social: (independent judge scores|judge rewrite) /;

/** True when the draft carries a judge record for its CURRENT body (the bodyHash judge-drafts.mjs writes). Other callers (approval-prompt.mjs) rely on exactly this; the sweep adds needsFactsJudge. */
export function hasCurrentJudgeRecord(item) {
  const judge = item?.critique?.judge;
  return Boolean(judge) && typeof judge === 'object' && judge.bodyHash === bodyHash(judgedContent(item));
}

export function readQueueItem(ghApi, repo, file, sha) {
  try {
    const res = ghApi(`repos/${repo}/contents/${file}?ref=${sha}`);
    return JSON.parse(Buffer.from(String(res?.content ?? ''), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

/** The run-name social-draft-judge.yml gives a dispatched judge run (pinned against the workflow text). */
export function judgeRunTitle(pr) {
  return `social-draft-judge pr=${pr}`;
}

/**
 * The judge runs that count for this PR's head: created after the head commit, not a
 * pull_request_target `startup_failure` (the blocked start, #7355), and either a dispatch titled
 * for this PR or a pull_request_target run on this PR's head branch. Calibration runs and runs
 * for other PRs never count. A dispatched run that fails to start counts as a failed attempt,
 * so the two-runs-per-head cap holds.
 */
export function runsForHead(judgeRuns, { pr, headRef, committedAt }) {
  return judgeRuns.filter(
    (run) =>
      !(run?.event === 'pull_request_target' && run?.conclusion === 'startup_failure') &&
      Date.parse(run?.created_at ?? '') > committedAt &&
      ((run?.event === 'workflow_dispatch' && run?.display_title === judgeRunTitle(pr)) ||
        (run?.event === 'pull_request_target' && run?.head_branch === headRef)),
  );
}

/**
 * Does this PR need a judge run? `resolve` passes; the head commit is not the machinery's own; a
 * changed queue file lacks a current judge record; and of the runs that count for this head
 * (runsForHead): none is still running, and there is none, or exactly one that ended in failure,
 * cancelled or timed_out (one retry; never more than two judge runs per head commit).
 * A stamp-revert head is the one machinery head that still needs the judge: nothing is judged on it, but that run
 * alone sends approval again or says the draft is held (approve-retry.mjs). Cancelled, it stranded the draft
 * (PR #7964, run 50962684620), so the same run cap covers it: none running or succeeded, two in all.
 * `rescue` (docs/decisions.md 2026-12-23): our own judge commit is also taken when a file on it holds a held verdict that
 * a rewrite can still answer, on a piece that can still go out at `now` (lib/rescue-plan.mjs). That run rewrites and judges only what it changed; the same run cap holds.
 */
export function decidePr({ repo, pr, ghApi = ghApiJson, judgeRuns = [], rescue = true, now = Date.now() }) {
  let draft = false;
  const skip = (reason, n = pr) => ({ pr: String(n), decision: 'skip', reason, draft });
  const r = resolveTarget({ repo, pr, ghApi });
  if (!r.ok) return { ...skip(r.reason, r.pr || pr), error: Boolean(r.error) };
  const head = ghApi(`repos/${repo}/commits/${r.headSha}`);
  const subject = String(head?.commit?.message ?? '').split('\n')[0];
  const files = listPages(ghApi, `repos/${repo}/pulls/${r.pr}/files`)
    .filter((f) => f?.status !== 'removed' && QUEUE_RE.test(f?.filename ?? ''))
    .map((f) => f.filename);
  draft = files.length > 0;
  const items = files.map((f) => readQueueItem(ghApi, repo, f, r.headSha));
  // The one exception to the machinery-head skip: a strict piece judged before the facts check existed (social-draft-judge.yml allows it too).
  const machinery = isMachineryCommit({ email: head?.commit?.author?.email, subject });
  const reverted = isStampRevert(head);
  // Only on our own judge commit: on any other head the judge would score the held words a second time.
  const mend = rescue && machinery && JUDGE_COMMIT_RE.test(subject) ? files.filter((f, i) => needsRescue(items[i], { now })) : [];
  if (machinery && !reverted && !(JUDGE_COMMIT_RE.test(subject) && (items.some(needsFactsJudge) || mend.length > 0))) return skip('machinery-head', r.pr);
  if (files.length === 0) return skip('no-queue-files', r.pr);
  const unjudged = files.filter((f, i) => !hasCurrentJudgeRecord(items[i]) || needsFactsJudge(items[i]));
  if (!reverted && unjudged.length === 0 && mend.length === 0) return skip('already-judged', r.pr);
  const committedAt = Date.parse(head?.commit?.committer?.date ?? '');
  if (!Number.isFinite(committedAt)) return skip('no-commit-date', r.pr);
  const counted = runsForHead(judgeRuns, { pr: r.pr, headRef: r.headRef, committedAt });
  if (counted.some((run) => run?.status !== 'completed')) return skip('judge-in-flight', r.pr);
  if (counted.length >= 2) return skip('judge-attempts-spent', r.pr);
  if (counted.length === 1 && ['success', 'skipped'].includes(counted[0]?.conclusion)) return skip('judge-ran-after-head', r.pr);
  if (!reverted) return { pr: r.pr, decision: 'needs-judge', reason: unjudged.length ? `unjudged=${unjudged.length}` : `rescue=${mend.length}`, draft };
  const attempts = failedAttempts(listPages(ghApi, `repos/${repo}/pulls/${r.pr}/commits`));
  return { pr: r.pr, decision: 'needs-judge', reason: `${attempts < MAX_APPROVE_ATTEMPTS ? 'approve-retry' : 'approve-held'} attempts=${attempts}/${MAX_APPROVE_ATTEMPTS}`, draft };
}

const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/**
 * One line per open Tree draft PR; with `dispatch`, labels each one decidePr marks `draft` that
 * lacks DRAFT_LABEL (a failure is a warning), then starts the judge for at most MAX_DISPATCHES.
 */
export function sweep({ repo, dispatch = false, ghApi = ghApiJson, gh = runGh, log = console.log, rescue = true, now = Date.now() }) {
  const open = listPages(ghApi, `repos/${repo}/pulls?state=open`).filter((p) => isTreeDraftRef(p?.head?.ref));
  const result = { decisions: [], labelled: [], dispatched: [], errors: 0 };
  if (open.length === 0) {
    log('judge-target: no open Tree draft PRs');
    return result;
  }
  const judgeRuns = ghApi(`repos/${repo}/actions/workflows/${JUDGE_WORKFLOW}/runs?per_page=50`)?.workflow_runs ?? [];
  for (const p of open) {
    let d;
    try {
      d = decidePr({ repo, pr: String(p.number), ghApi, judgeRuns, rescue, now });
    } catch (err) {
      d = { pr: String(p.number), decision: 'skip', reason: 'api-error', error: true, detail: String(err?.message ?? err) };
    }
    if (d.error) result.errors += 1;
    result.decisions.push(d);
    if (d.draft && !(p.labels ?? []).some((l) => l?.name === DRAFT_LABEL)) {
      if (!dispatch) {
        log(`#${d.pr} would-label ${DRAFT_LABEL}`);
      } else {
        try {
          gh(['pr', 'edit', d.pr, '--repo', repo, '--add-label', DRAFT_LABEL]);
          result.labelled.push(d.pr);
          log(`#${d.pr} labelled ${DRAFT_LABEL}`);
        } catch (err) {
          log(`::warning::#${d.pr} label failed: ${String(err?.message ?? err).split('\n')[0]}`);
        }
      }
    }
    if (d.decision !== 'needs-judge') {
      log(`#${d.pr} skip ${d.reason}`);
      continue;
    }
    if (!dispatch) {
      log(`#${d.pr} would-dispatch ${d.reason}`);
      continue;
    }
    if (result.dispatched.length >= MAX_DISPATCHES) {
      log(`#${d.pr} deferred cap=${MAX_DISPATCHES}`);
      continue;
    }
    try {
      gh(['workflow', 'run', JUDGE_WORKFLOW, '--ref', 'main', '-f', `pr=${d.pr}`]);
      result.dispatched.push(d.pr);
      log(`#${d.pr} dispatched ${d.reason}`);
    } catch (err) {
      result.errors += 1;
      log(`::warning::#${d.pr} dispatch failed: ${String(err?.message ?? err).split('\n')[0]}`);
    }
  }
  return result;
}

/**
 * The drafts of every OTHER open Tree draft PR, at its head, as `[{ name, item }]`: what the peer review's
 * duplicate check (lib/peer-review.mjs) compares against besides main. A PR whose files cannot be read throws.
 */
export function otherDrafts({ repo, pr, ghApi = ghApiJson }) {
  const open = listPages(ghApi, `repos/${repo}/pulls?state=open`).filter((p) => isTreeDraftRef(p?.head?.ref) && String(p.number) !== String(pr));
  const out = [];
  for (const p of open) {
    const files = listPages(ghApi, `repos/${repo}/pulls/${p.number}/files`).filter((f) => f?.status !== 'removed' && QUEUE_RE.test(f?.filename ?? ''));
    for (const f of files) {
      const item = readQueueItem(ghApi, repo, f.filename, p.head.sha);
      if (item) out.push({ name: path.basename(f.filename, '.json'), item });
    }
  }
  return out;
}

/** The `resolve` step outputs, as appended to $GITHUB_OUTPUT. */
export function formatOutputs(r) {
  return `ok=${r.ok}\npr=${r.pr}\nhead_ref=${r.headRef}\nhead_sha=${r.headSha}\nreason=${r.reason}\n`;
}

function arg(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

async function main(argv) {
  const mode = argv[0];
  const repo = arg(argv, 'repo') ?? '';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !['resolve', 'sweep', 'others', 'needs-facts'].includes(mode)) {
    console.error('usage: judge-target.mjs resolve --pr N --repo OWNER/NAME | sweep --repo OWNER/NAME [--dispatch]');
    return 2;
  }
  if (mode === 'resolve') {
    const r = resolveTarget({ repo, pr: arg(argv, 'pr') ?? '', event: process.env.EVENT_NAME ?? '', actor: process.env.TRIGGERING_ACTOR ?? '' });
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, formatOutputs(r));
    }
    console.log(`judge-target: pr=${r.pr || '-'} ok=${r.ok} reason=${r.reason}${r.ok ? ` head_ref=${r.headRef} head_sha=${r.headSha}` : ''}`);
    if (r.error) console.error(`::error::judge-target: ${r.detail}`);
    return r.error ? 1 : 0;
  }
  if (mode === 'needs-facts') {
    // Queue files read from the PR head as data: prints needs-facts=true when one is a strict piece with no facts check.
    const items = argv.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--repo').map((f) => JSON.parse(readFileSync(f, 'utf8')));
    console.log(`needs-facts=${items.some(needsFactsJudge)}`);
    return 0;
  }
  if (mode === 'others') {
    const out = arg(argv, 'out');
    if (!out) throw new Error('others needs --out <file>');
    const drafts = otherDrafts({ repo, pr: normalizePrNumber(arg(argv, 'pr') ?? '') });
    writeFileSync(out, JSON.stringify(drafts));
    console.log(`judge-target: ${drafts.length} draft(s) in other open draft PRs`);
    return 0;
  }
  // vars.SOCIAL_RESCUE_ENABLED, as the rescue job reads it: only exactly "false" switches the pick-up of held drafts off.
  const res = sweep({ repo, dispatch: argv.includes('--dispatch'), rescue: process.env.RESCUE_ENABLED !== 'false' });
  return res.errors > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`::error::judge-target: ${err.message}`);
      process.exit(1);
    },
  );
}
