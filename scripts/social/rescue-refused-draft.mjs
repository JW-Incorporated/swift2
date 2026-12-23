#!/usr/bin/env node
// Same-day rescue for a refused daily draft (docs/decisions.md 2026-12-02).
//
// When social-draft-judge.yml's judge still scores a caption below 4 after its one rewrite, nothing
// moved: the PR sat open and "filled", Tree did not run again until tomorrow, and the day's post was
// lost (PRs #7272 and #7291, 2026-12-02). This closes that PR with a `retired:` comment carrying a
// machine marker and dispatches routine-tree-daily-draft.yml ONCE, so Tree redrafts the beat today
// with the judge's reasons in `refusedToday`. It never merges, approves, stamps, writes a judge
// record, touches social/queue/** on main, or dispatches the poster or the approve workflow.
//
// Since docs/decisions.md 2026-12-23 it is the last step of the same-day rescue for two lanes, and says so for the rest:
//   daily   tree/draft/<date>: as above, now also when the peer review held the post as a repeat (Tree drafts another story);
//   reel    tree/draft/reel-<id> made by the reel planner: when new words cannot mend it (lib/rescue-plan.mjs remedyOf says
//           `replace`: a repeat, the film itself, or still held after its rewrites) the PR is closed with a `replaced:`
//           marker and social-reel-planner.yml is dispatched once (mode make), which makes the next piece of its plan.
//           The same when the run that picked a held reel up again could make no rewrite at all (--last): the sweep
//           starts no other run for that commit, so waiting would leave the reel held until its deadline;
//   others  (an event pair, a carousel, a story, a reel made by hand): nothing can make another one the same day. The
//           refusal says so; the held-back line in the approval channel has already named the check and the reason.
//
// Bounds: one rescue per UTC day (the marker on a closed tree/draft PR), SOCIAL_FREEZE, the
// SOCIAL_RESCUE_ENABLED switch (on unless exactly "false"), a 21:00Z cut-off, scheduledAt today or
// tomorrow, a Tree-authored open social-draft PR on a daily tree/draft/<date> branch (never an event draft), and a SIGNED below-bar judge
// record on its head. A rescue draft that is refused too is left open exactly as before.
//
//   node scripts/social/rescue-refused-draft.mjs --pr N [--repo O/N] [--summary file]... [--last] [--apply]
// Env: FREEZE (vars.SOCIAL_FREEZE), RESCUE_ENABLED (vars.SOCIAL_RESCUE_ENABLED), GH_TOKEN for gh.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { TREE_PR_AUTHORS } from './tree-approve-gate.mjs';
import { toDraftPr, readPrQueueItems, DRAFT_LABEL } from './lib/draft-prs.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, JUDGE_MODEL, bodyHash } from './lib/judge-rubric.mjs';
import { plannerMade } from './lib/made-by.mjs';
import { isReelItem } from './lib/reel-item.mjs';
import { RESCUE_WORKFLOW, REEL_WORKFLOW, isDailyDraftRef, isReelDraftRef, replaceMarker, replacedOn, rescueMarker, rescuedOn, sanitize } from './lib/rescue-marker.mjs';
import { heldAsRepeat, remedyOf } from './lib/rescue-plan.mjs';
import { peerHoldName, peerHolds } from './lib/rewrite-reasons.mjs';
import { judgeComments, reasonsFromComments } from './rescue-state.mjs';

export const CUTOFF_HOUR_UTC = 21;
const DAY_MS = 86_400_000;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const json = (text) => JSON.parse(text);
const firstLine = (err) => String(err.message).split('\n')[0];

/** vars.SOCIAL_FREEZE the way social-tree-approve.yml reads it: any non-empty value but "false"/"0". */
export const freezeActive = (value) => Boolean(value) && value !== 'false' && value !== '0';

/**
 * Queue items whose judge record (this model, bound to the current body) holds a score below the bar, or whose peer
 * review held them back as not engaging, not in a fan's voice or not specific enough (lib/rewrite-reasons.mjs): #7897 passed every score
 * after its rewrite, was held on engaging, and nothing redrafted it. A post held as a repeat of another one counts too
 * since 2026-12-23: the redraft is told which post it repeated (`refusedToday`), so Tree takes another story.
 */
export function refusedItems(items) {
  const out = [];
  for (const { path: file, data } of items) {
    const judge = data?.critique?.judge;
    // The rescue job holds no SOCIAL_JUDGE_KEY and cannot verify the HMAC: a non-empty `sig` (the sign step ran with the key) is the check, an unsigned record is never a refusal.
    if (!judge || typeof judge.sig !== 'string' || judge.sig === '' || judge.model !== JUDGE_MODEL || judge.bodyHash !== bodyHash(data.body)) continue;
    const below = JUDGE_DIMENSIONS.filter((d) => Number.isInteger(judge.scores?.[d]) && judge.scores[d] < JUDGE_MIN_SCORE);
    const held = peerHolds(data);
    const repeat = heldAsRepeat(data);
    if (below.length === 0 && held.length === 0 && !repeat) continue;
    out.push({ file: path.basename(file), campaign: data.campaign, platform: data.platform, scheduledAt: data.scheduledAt, below: [...below.map((d) => `${d} ${judge.scores[d]}`), ...held.map(peerHoldName), ...(repeat ? ['peer review duplicate (take another story)'] : [])] });
  }
  return out;
}

/** The judge's `below 4 — dim: reason | …` line per draft file, and the peer review's `held back: …` line after it, read from its summaries (later passes win). */
export function reasonsByFile(texts) {
  const map = new Map();
  for (const text of texts) {
    let file = null;
    const seen = new Set(); // files with a reason from THIS summary, so a later pass replaces an earlier one whole
    for (const line of text.split('\n')) {
      const f = /^- `([^`]+)`/.exec(line);
      if (f) {
        file = f[1];
        seen.delete(file);
      }
      const b = /^\s+- below 4 — (.*)$/.exec(line) ?? /^\s+- peer review: (held back: .*)$/.exec(line);
      if (b && file) {
        map.set(file, seen.has(file) ? `${map.get(file)} | ${b[1]}` : b[1]);
        seen.add(file);
      }
    }
  }
  return map;
}

export function closeComment(day, refused, reasons) {
  const lines = refused.map((r) => {
    const why = reasons.get(r.file);
    return `- campaign ${sanitize(r.campaign, 120)} (${sanitize(r.platform, 20)}, scheduledAt ${sanitize(r.scheduledAt, 40)}) — below 4: ${r.below.join(', ')}.${why ? ` Judge: ${sanitize(why, 300)}` : ''}`;
  });
  return [
    rescueMarker(day),
    "The independent judge still refused the caption after its rewrites (a score below 4, or the peer review held it back as not engaging, not in a fan's voice or not specific enough), or held the post as a repeat of another one, so this draft is closed unmerged and today's draft run is started once more (one rescue per UTC day). Housekeeping, not a rejection: nothing was approved, merged or posted.",
    ...lines,
  ].join('\n');
}

/**
 * A planner's reel that new words cannot mend: `{ held: [{ file, id, cause, why }] }`, or `{ refuse }`. `summaries` are
 * the judge's own summaries of this run; its reasons tell a hold on the film from one on the words. `last`: this run
 * picked the held draft up again and pushed nothing, and no other run comes for this commit; a rewrite that was still
 * open is then one nobody will make, and the reel is replaced like any other that new words did not mend.
 */
export function reelPlan(items, summaries = [], { last = false } = {}) {
  if (items.length === 0 || items.some(({ data }) => !data || typeof data !== 'object')) return { refuse: 'the queue file of this reel cannot be read on the PR head' };
  const detail = reasonsFromComments(summaries);
  const rows = items
    .map(({ path: file, data }) => ({ file: path.basename(file), id: data?.reelId, ...remedyOf(data, { reasons: detail[path.basename(file)]?.reasons ?? {} }) }))
    .map((r) => (last && r.remedy === 'rewrite' ? { ...r, remedy: 'replace', cause: 'no-rewrite-made', why: `no rewrite could be made (${r.why})` } : r));
  if (rows.some((r) => r.remedy === 'rewrite')) return { refuse: 'a rewrite can still answer the hold; the judge sweep picks this draft up again' };
  if (!items.every(({ data }) => isReelItem(data) && plannerMade(data))) return { refuse: 'this reel was made by hand (the series), and nothing can make another one the same day; it stays held and the held-back line names why' };
  const held = rows.filter((r) => r.remedy === 'replace');
  return held.length ? { held } : { refuse: 'no signed judge record on the PR head holds this reel (a judge that did not finish is not a refusal)' };
}

export function replaceComment(day, held) {
  return [
    replaceMarker(day),
    'The independent judge held this reel and new words did not mend it (a repeat of another post, the film itself, still held after its tries at a rewrite, or no rewrite could be made), so this draft is closed unmerged and the reel planner is started once more today, to make the next piece of its plan (one replacement per UTC day). This piece does not come back. Housekeeping, not a rejection by a person:',
    ...held.map((h) => `- ${sanitize(h.id, 120)}: ${sanitize(h.cause, 30)}${h.why ? `. Judge: ${sanitize(h.why, 300)}` : ''}`),
  ].join('\n');
}

const refuse = (reason) => ({ action: 'refuse', reason });

/** The judge's earlier comments on the PR, or none when they cannot be read. */
function earlierReasons(runGh, repo, pr) {
  try {
    return judgeComments({ repo, pr, gh: runGh });
  } catch {
    return [];
  }
}

function readPr(runGh, repo, pr) {
  const view = json(runGh(['api', `repos/${repo}/pulls/${pr}`]));
  const files = json(runGh(['api', `repos/${repo}/pulls/${pr}/files?per_page=100`]));
  const draft = toDraftPr({ number: view.number, headRefOid: view.head?.sha, state: view.state === 'open' ? 'OPEN' : 'CLOSED', labels: view.labels, files: files.map((f) => ({ path: f.filename })) });
  return { draft, open: view.state === 'open' && view.merged !== true, headRef: view.head?.ref, author: view.user?.login, sameRepo: Boolean(view.head?.repo) && view.head.repo.full_name === view.base?.repo?.full_name };
}

const eligibility = (p) => {
  if (!p.open) return 'the PR is not open';
  if (!isDailyDraftRef(p.headRef) && !isReelDraftRef(p.headRef)) return `head branch "${p.headRef}" is not a daily tree/draft/<date> branch (event drafts are never rescued) and not a planner's reel: nothing can make another one the same day, so it stays held and the held-back line names why`;
  if (!p.sameRepo) return 'the head branch is not in this repository';
  if (!p.draft.labels.includes(DRAFT_LABEL)) return `the PR does not carry the ${DRAFT_LABEL} label`;
  if (p.draft.labels.includes('hold')) return 'the PR carries the hold label';
  if (!TREE_PR_AUTHORS.includes(p.author)) return `PR author "${p.author}" is not a Tree identity`;
  return null;
};

/**
 * Decides (and, with `apply`, performs) one rescue. `runGh(args) -> stdout` is injected. Returns
 * `{ action: 'rescue' | 'refuse', reason?, body?, applied }`. Every refusal is a normal outcome.
 */
export function rescue(runGh, { repo, pr, nowMs, freeze = '', enabled = '', summaries = [], apply = false, last = false }) {
  const day = utcDay(nowMs);
  if (enabled === 'false') return refuse('SOCIAL_RESCUE_ENABLED is false');
  if (freezeActive(freeze)) return refuse(`SOCIAL_FREEZE is set ("${freeze}")`);
  if (new Date(nowMs).getUTCHours() >= CUTOFF_HOUR_UTC) return refuse(`after the ${CUTOFF_HOUR_UTC}:00Z cut-off, too late for a redraft to post today`);

  const first = readPr(runGh, repo, pr);
  const why = eligibility(first);
  if (why) return refuse(why);
  const reel = isReelDraftRef(first.headRef);
  const items = readPrQueueItems(runGh, repo, first.draft);
  // Each lane has its own maker, its own marker and its own one-a-day budget.
  const lane = reel
    ? { who: 'the reel planner', workflow: REEL_WORKFLOW, dispatch: ['-f', 'mode=make'], spentOn: replacedOn }
    : { who: 'Tree', workflow: RESCUE_WORKFLOW, dispatch: [], spentOn: rescuedOn };
  let body;
  if (reel) {
    // A run that picked a held draft up again judged nothing anew, so its summaries hold no reason: the judge's own
    // earlier comments do. Unreadable comments leave only the summaries, and a hold nobody can name closes nothing.
    const plan = reelPlan(items, [...earlierReasons(runGh, repo, pr), ...summaries], { last });
    if (plan.refuse) return refuse(plan.refuse);
    body = replaceComment(day, plan.held);
  } else {
    const refused = refusedItems(items);
    if (refused.length === 0) return refuse('no judge record on the PR head scores a caption below the bar, holds it back on engaging, voice or specific, or holds it as a repeat (a judge that did not finish is not a refusal)');
    const days = [day, utcDay(nowMs + DAY_MS)];
    const stray = refused.find((r) => !Number.isFinite(Date.parse(r.scheduledAt)) || !days.includes(utcDay(Date.parse(r.scheduledAt))));
    if (stray) return refuse(`scheduledAt ${JSON.stringify(stray.scheduledAt)} is not today or tomorrow`);
    body = closeComment(day, refused, reasonsByFile(summaries));
  }

  // `gh pr list` returns the 30 newest social-draft PRs; a day closes a handful, so today's rescue marker is always inside it.
  const closed = json(runGh(['pr', 'list', '--repo', repo, '--state', 'closed', '--label', DRAFT_LABEL, '--search', `is:unmerged closed:>=${day}`, '--limit', '30', '--json', 'number,closedAt,headRefName,comments']));
  const spent = lane.spentOn(closed, day);
  if (spent.length > 0) return refuse(`today's rescue is already spent (PR #${spent[0].number}); this draft stays open as today`);

  if (!apply) return { action: 'rescue', body, applied: false };
  const fresh = readPr(runGh, repo, pr);
  if (eligibility(fresh) || fresh.draft.headRefOid !== first.draft.headRefOid) return refuse('the PR changed while the rescue was being decided');
  runGh(['pr', 'close', String(pr), '--repo', repo, '--comment', body]);
  const warnings = [];
  // The redraft reuses the branch name tree/draft/<date>; nothing says it tolerates a leftover remote branch, so the branch goes BEFORE the dispatch.
  const branch = first.headRef;
  try {
    runGh(['api', '--method', 'DELETE', `repos/${repo}/git/refs/heads/${branch}`]);
  } catch (err) {
    if (!branchGone(runGh, repo, branch)) {
      throw new Error(`PR #${pr} closed, branch ${branch} NOT deleted (${firstLine(err)}), ${lane.who} NOT dispatched — delete the branch, then dispatch ${lane.workflow} manually`, { cause: err });
    }
    warnings.push(`deleting ${branch} reported an error but the branch is gone`);
  }
  try {
    runGh(['workflow', 'run', lane.workflow, '--repo', repo, '--ref', 'main', ...lane.dispatch]);
  } catch (err) {
    throw new Error(`PR #${pr} closed, ${lane.who} NOT dispatched — dispatch ${lane.workflow} manually (${firstLine(err)})`, { cause: err });
  }
  return { action: 'rescue', body, applied: true, warnings, started: lane.workflow };
}

/** True only when GitHub answers 404 for the branch; any other error is "unknown", not "gone". */
function branchGone(runGh, repo, branch) {
  try {
    runGh(['api', `repos/${repo}/git/ref/heads/${branch}`]);
    return false;
  } catch (err) {
    return /404|Not Found/.test(`${err.message} ${err.stderr ?? ''}`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const flag = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  const pr = flag('--pr') ?? process.env.PR;
  if (!/^[1-9][0-9]*$/.test(pr ?? '')) throw new Error('rescue-refused-draft: a PR number is required (--pr N or env PR)');
  const run = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60_000 });
  const repo = flag('--repo') ?? process.env.REPO ?? process.env.GITHUB_REPOSITORY;
  if (!repo) throw new Error('rescue-refused-draft: a repository is required (--repo O/N or env REPO)');
  const summaries = argv.flatMap((a, i) => (argv[i - 1] === '--summary' ? [a] : [])).flatMap((f) => {
    try {
      return [readFileSync(f, 'utf8')];
    } catch {
      return [];
    }
  });
  const apply = argv.includes('--apply');
  if (apply && !process.env.GH_TOKEN) throw new Error('rescue-refused-draft: --apply needs GH_TOKEN (SOCIAL_POSTER_PAT) and it is empty — refusing to run as a silent no-op');
  const nowMs = flag('--now') ? Date.parse(flag('--now')) : Date.now();
  let result;
  try {
    result = rescue(run, { repo, pr, nowMs, freeze: process.env.FREEZE ?? '', enabled: process.env.RESCUE_ENABLED ?? '', summaries, apply, last: argv.includes('--last') });
  } catch (err) {
    console.error(`::error::${err.message}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `rescue-refused-draft: ${err.message}\n`);
    return 1;
  }
  for (const w of result.warnings ?? []) console.warn(`::warning::${w}`);
  const line = result.action === 'rescue'
    ? `rescue-refused-draft (${apply ? 'APPLIED' : 'dry run'}): PR #${pr} ${apply ? `closed unmerged, branch deleted, and ${result.started} dispatched once` : 'would be closed unmerged and its maker (the Tree daily draft, or the reel planner) dispatched once'}\n${result.body}`
    : `rescue-refused-draft: PR #${pr} left open — ${result.reason}`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
  return 0;
}

if (process.argv[1]?.endsWith('rescue-refused-draft.mjs') || isMain(import.meta.url, process.argv[1])) {
  runMain(main, { name: 'rescue-refused-draft' });
}
