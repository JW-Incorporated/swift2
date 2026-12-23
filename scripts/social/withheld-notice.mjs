#!/usr/bin/env node
// Says so when a reel, a carousel or a story waits and the owner gets no message to approve (docs/social/reels.md, step 1).
// The message comes after the judge, so a piece the judge refused, never scored or may not score
// would otherwise sit there in silence. Once per piece, reason and wording: one PR comment
// that marks it as said, then one line in the approval channel. A PR that takes no comment (a locked
// one) gets no line either, or the line would come back every 15 minutes. When the channel does not
// take the line the comment is removed again, so the next run says both.
//
// The same for a piece that was approved and went nowhere: its PR is still open, or it was given up unposted.
//
// And, run by social-draft-judge.yml right after a judge pass that leaves a draft refused (--held), one
// "held back: <check>, <why>" line per post that failed the peer review (lib/peer-review.mjs): the same
// run's rescue closes that PR at once, so the sweep below would never see it.
//
// Run by social-approval-poll.yml, in a job of its own. Reads PR files through the API as data.
// Never approves, judges, stamps, merges or posts.
//   node scripts/social/withheld-notice.mjs --repo OWNER/NAME
// Env: GH_TOKEN, SOCIAL_APPROVAL_WEBHOOK_URL.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { hasCurrentJudgeRecord, listPages, QUEUE_RE, readQueueItem, resolveTarget } from './judge-target.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE } from './lib/judge-rubric.mjs';
import { heldBackLine } from './lib/peer-review.mjs';
import { hasOwnLane, judgedContent, reelDeadline, reelRecordName, strictReview } from './lib/reel-item.mjs';
import { REEL_PLAN_ACCEPTED } from './lib/reel-policy.mjs';
import { afterHold } from './lib/rescue-plan.mjs';
import { lateStory } from './lib/story-lead.mjs';
import { ghApiJson } from './tree-approve-gate.mjs';

/** Two judge runs, each started by a 14-minute sweep and allowed 20 minutes, fit in this. */
export const WAIT_MINUTES = 90;
/** Only a comment by the workflow's own token marks something as said: anybody may comment on a public repo. */
export const NOTICE_AUTHOR = 'github-actions[bot]';
/** An older failure is history, and main keeps its record for good. */
const UNSENT_DAYS = 7;
const MARKER_RE = /<!-- social-withheld: ([0-9a-f]{16}) -->/g;

/** Why this piece has no message that could be approved, and what to do about it; null when nothing holds it back. */
export function withheldReason(item, { pr, target, now, planAccepted = REEL_PLAN_ACCEPTED }) {
  if (now >= reelDeadline(item)) return null; // over: nobody can do anything about it any more
  if (!planAccepted) return { code: 'plan', why: 'the owner has not accepted the plan for this format', next: 'wait for his yes (docs/social/reels.md) or close the PR' };
  const late = lateStory(item, now);
  if (late) return { code: 'late', why: late, next: 'close the PR; this day gets no story' };
  if (hasCurrentJudgeRecord(item)) {
    const low = JUDGE_DIMENSIONS.filter((d) => !(item.critique.judge.scores?.[d] >= JUDGE_MIN_SCORE));
    if (low.length === 0) return null;
    return { code: 'scores', why: `the judge scored it too low (${low.join(', ')} below ${JUDGE_MIN_SCORE})`, next: 'change it and push, then it is scored again, or close the PR' };
  }
  if (!target.ok) return { code: 'not-covered', why: `the judge does not take this PR (${target.reason})`, next: 'open the piece again on a tree/draft/ branch from Tree\'s account' };
  return { code: 'never-judged', why: 'the judge has not scored it', next: `look at the runs of social-draft-judge.yml, then start it again: gh workflow run social-draft-judge.yml -f pr=${pr}` };
}

/** Approved, and the PR is still open after the wait, or its time ran out first. */
const unmerged = (item, now) =>
  now >= reelDeadline(item)
    ? { code: 'unmerged', why: 'it was approved, but its PR was not merged in time, so it is never sent', next: 'close the PR, and see in its checks what held it' }
    : { code: 'unmerged', why: 'it was approved, but its PR is not merged', next: 'look at the checks of this PR; once they are green it merges by itself' };

/** A new wording or another reason is said again; a mere branch update is not. */
const keyOf = (file, code, item) => createHash('sha256').update(JSON.stringify([file, code, judgedContent(item)])).digest('hex').slice(0, 16);

/** The pieces of one open PR that have waited long enough and were not named yet. */
export function withheldIn({ repo, pr, ghApi, now, planAccepted }) {
  const files = listPages(ghApi, `repos/${repo}/pulls/${pr.number}/files`).filter((f) => f?.status !== 'removed' && QUEUE_RE.test(f?.filename ?? '')).map((f) => f.filename);
  const items = files.map((file) => ({ file, item: readQueueItem(ghApi, repo, file, pr.head.sha) })).filter(({ item }) => hasOwnLane(item));
  if (items.length === 0) return [];
  // The author writes this date, so one in the future must not buy silence.
  const age = now - Date.parse(ghApi(`repos/${repo}/commits/${pr.head.sha}`)?.commit?.committer?.date ?? '');
  const waiting = age >= 0 && age < WAIT_MINUTES * 60_000;
  if (waiting && !items.some(({ item }) => item.approval && now >= reelDeadline(item))) return [];
  const target = resolveTarget({ repo, pr: String(pr.number), ghApi });
  if (target.error) throw new Error(target.detail);
  const held = items.map(({ file, item }) => ({ file, item, reason: item.approval ? unmerged(item, now) : waiting ? null : withheldReason(item, { pr: pr.number, target, now, planAccepted }) })).filter((h) => h.reason);
  if (held.length === 0) return [];
  return notSaid({ repo, pr: pr.number, ghApi, held: held.map(({ file, item, reason }) => ({ name: file.slice('social/queue/'.length, -'.json'.length), key: keyOf(file, reason.code, item), ...reason })) });
}

function notSaid({ repo, pr, ghApi, held }) {
  const said = new Set(listPages(ghApi, `repos/${repo}/issues/${pr}/comments`)
    .filter((c) => c?.user?.login === NOTICE_AUTHOR)
    .flatMap((c) => [...String(c.body ?? '').matchAll(MARKER_RE)].map((m) => m[1])));
  return held.filter((h) => !said.has(h.key));
}

/**
 * Approved and merged, but not sent: given up on a platform, or still queued after its time (the poster did not run).
 * Read from the checkout, with the poster's newest records laid over it. A Map from the PR that brought the piece to its pieces.
 */
export function unsentIn({ root, now }) {
  const read = (dir) => {
    const full = path.join(root, 'social', dir);
    return (existsSync(full) ? readdirSync(full) : []).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.slice(0, -5), item: JSON.parse(readFileSync(path.join(full, f), 'utf8')) })).filter(({ item }) => hasOwnLane(item) && Number.isInteger(item.approval?.pr));
  };
  const failed = read('failed').filter(({ item }) => now - Date.parse(item.failedAt) < UNSENT_DAYS * 86_400_000);
  const done = (name, platform) => ['posted', 'failed'].some((dir) => existsSync(path.join(root, 'social', dir, reelRecordName(name, platform))));
  const stuck = read('queue').filter(({ name, item }) => now - reelDeadline(item) > WAIT_MINUTES * 60_000 && item.targets.some((t) => !done(name, t)));
  const all = [
    ...failed.map(({ name, item }) => ({ name, item, why: `it was approved, but ${item.unconfirmed ? 'nobody can tell whether it is live' : 'not sent'} on ${item.platform}: ${String(item.lastError).replace(/[`\s]+/g, ' ').slice(0, 200)}`, next: 'it is not sent again by itself; look at the account and at the last runs of social-poster.yml' })),
    ...stuck.map(({ name, item }) => ({ name, item, why: 'it was approved, but its time passed while it was still in the queue', next: 'look at the last runs of social-poster.yml' })),
  ];
  const byPr = new Map();
  for (const { name, item, why, next } of all) byPr.set(item.approval.pr, [...(byPr.get(item.approval.pr) ?? []), { name, key: keyOf(name, 'unsent', item), code: 'unsent', why, next }]);
  return byPr;
}

const WENT_NOWHERE = ['unmerged', 'unsent'];
// No embed, and a last line of its own kind: the poll binds a ✅ by the first and the last line of our messages,
// and a "notice:" line would keep its own notice for this PR quiet for a day.
export const channelLine = (repo, pr, held) =>
  `${held.some((h) => WENT_NOWHERE.includes(h.code)) ? 'Not posted' : 'No approval message for'} ${held.length === 1 ? `\`${held[0].name}\`` : `${held.length} pieces`} in PR #${pr}: ${[...new Set(held.map((h) => h.why))].join('; ')}. Next step in the PR: <https://github.com/${repo}/pull/${pr}>\nwaiting: PR #${pr}`;
export const commentBody = (held) =>
  [held.some((h) => WENT_NOWHERE.includes(h.code)) ? 'These pieces did not go out:' : 'These pieces cannot be approved yet, and no message for them is on its way:', '', ...held.map((h) => `- \`${h.name}\`: ${h.why}. Next: ${h.next}.`), '', ...held.map((h) => `<!-- social-withheld: ${h.key} -->`)].join('\n');

/** A photo post the judge scored under the bar while the peer review found nothing: said here, because the 90-minute notice above only knows the pieces with a lane of their own. */
const scoredDown = (item) => {
  const { scores } = item.critique.judge;
  const low = hasOwnLane(item) || !scores ? [] : JUDGE_DIMENSIONS.filter((d) => !(scores[d] >= JUDGE_MIN_SCORE));
  return low.length ? `held back: scores, ${low.map((d) => `${d} ${Number.isInteger(scores[d]) ? scores[d] : '?'}`).join(', ')}, needs ${JUDGE_MIN_SCORE}` : null;
};

/**
 * One channel line per post (a campaign pair counts once) whose signed judge record failed the peer review or the
 * scores, and what the same-day rescue does with it next (docs/decisions.md 2026-12-23). `drafts` =
 * `[{ name, item, reasons? }]`; `last`: this run picked the held draft up again and changed nothing.
 */
export function heldBackLines(repo, pr, drafts, { last = false } = {}) {
  const seen = new Set();
  const lines = [];
  for (const { name, item, reasons } of drafts) {
    const judge = item?.critique?.judge;
    const held = judge?.review ? (heldBackLine(judge, { strict: strictReview(item) }) ?? scoredDown(item)) : null;
    const post = item?.campaign || name;
    if (!held || seen.has(post)) continue;
    seen.add(post);
    const next = afterHold(item, { reasons, last });
    lines.push(`\`${String(name).replace(/[`\s]+/g, ' ')}\` in PR #${pr}, ${held.replace(/`+/g, ' ')}. ${next ? `${next}. ` : ''}<https://github.com/${repo}/pull/${pr}>\nwaiting: PR #${pr}`);
  }
  return lines;
}

/** Posts heldBackLines; returns how many the channel refused. */
export async function tellHeldBack({ repo, pr, drafts, webhook, last = false, fetchImpl = fetch, log = console.log }) {
  let errors = 0;
  for (const content of heldBackLines(repo, pr, drafts, { last })) {
    if (!webhook) {
      log('::warning::withheld-notice: SOCIAL_APPROVAL_WEBHOOK_URL is not set; held-back line not sent');
      return 1;
    }
    const res = await fetchImpl(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, flags: 4, allowed_mentions: { parse: [] } }) }).catch(() => ({ ok: false, status: 'nothing' }));
    if (!res.ok) {
      errors += 1;
      log(`::warning::withheld-notice: the channel answered ${res.status} for a held-back line`);
    } else log(`withheld-notice: ${content.split('\n')[0]}`);
  }
  return errors;
}

const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** The judge's reasons of this run by queue file (`--reasons <file>`, the files rewrite-drafts.mjs takes; a later one counts). Unreadable costs the detail, never the line. */
export function reasonsIn(paths, read = (p) => readFileSync(p, 'utf8')) {
  const byFile = {};
  for (const p of paths) {
    try {
      const parsed = JSON.parse(read(p));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) Object.assign(byFile, parsed);
    } catch {
      // The line goes out without the detail.
    }
  }
  return byFile;
}

/** One PR that cannot be read or told about never hides the others; it is a warning and comes round again. */
export async function tellWithheld({ repo, webhook, ghApi = ghApiJson, gh = runGh, fetchImpl = fetch, now = Date.now(), planAccepted, root, log = console.log }) {
  let errors = 0;
  const told = [];
  const open = listPages(ghApi, `repos/${repo}/pulls?state=open&base=main`).map((pr) => [pr, () => withheldIn({ repo, pr, ghApi, now, planAccepted })]);
  const unsent = root ? [...unsentIn({ root, now })].map(([number, held]) => [{ number }, () => notSaid({ repo, pr: number, ghApi, held })]) : [];
  for (const [pr, find] of [...open, ...unsent]) {
    try {
      const held = find();
      if (held.length === 0) continue;
      if (!webhook) throw new Error('SOCIAL_APPROVAL_WEBHOOK_URL is not set');
      const stored = gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body', commentBody(held)]);
      const res = await fetchImpl(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: channelLine(repo, pr.number, held), flags: 4, allowed_mentions: { parse: [] } }) }).catch(() => ({ ok: false, status: 'nothing' }));
      if (!res.ok) {
        const id = /#issuecomment-(\d+)/.exec(stored)?.[1];
        if (id) gh(['api', '-X', 'DELETE', `repos/${repo}/issues/comments/${id}`]);
        throw new Error(`the channel answered ${res.status}`);
      }
      told.push(pr.number);
      log(`withheld-notice: PR #${pr.number}, ${held.map((h) => `${h.name} ${h.code}`).join(', ')}`);
    } catch (err) {
      errors += 1;
      log(`::warning::withheld-notice: PR #${pr.number}: ${String(err?.message ?? err).split('\n')[0]}`);
    }
  }
  return { told, errors };
}

async function main() {
  const argv = process.argv.slice(2);
  const repo = argv[argv.indexOf('--repo') + 1] ?? '';
  if (!argv.includes('--repo') || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('usage: withheld-notice.mjs --repo OWNER/NAME');
  if (argv.includes('--held')) {
    const pr = Number(argv[argv.indexOf('--pr') + 1]);
    if (!Number.isInteger(pr) || pr <= 0) throw new Error('usage: withheld-notice.mjs --repo OWNER/NAME --pr N [--last] [--reasons <file> …] --held <file.json …>');
    const files = argv.slice(argv.indexOf('--held') + 1).filter((a) => !a.startsWith('--'));
    const why = reasonsIn(argv.flatMap((a, i) => (argv[i - 1] === '--reasons' ? [a] : [])));
    const drafts = files.map((f) => ({ name: path.basename(f, '.json'), item: JSON.parse(readFileSync(f, 'utf8')), reasons: why[path.basename(f)]?.reasons }));
    return (await tellHeldBack({ repo, pr, drafts, last: argv.includes('--last'), webhook: process.env.SOCIAL_APPROVAL_WEBHOOK_URL })) > 0 ? 1 : 0;
  }
  const { errors } = await tellWithheld({ repo, webhook: process.env.SOCIAL_APPROVAL_WEBHOOK_URL, root: process.cwd() });
  return errors > 0 ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'withheld-notice' });
