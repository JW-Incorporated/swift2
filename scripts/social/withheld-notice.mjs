#!/usr/bin/env node
// Says so when a reel, a carousel or a story waits and the owner gets no message to approve (docs/social/reels.md, step 1).
// The message comes after the judge, so a piece the judge refused, never scored or may not score
// would otherwise sit there in silence. Once per piece, reason and wording: one PR comment
// that marks it as said, then one line in the approval channel. A PR that takes no comment (a locked
// one) gets no line either, or the line would come back every 15 minutes. When the channel does not
// take the line the comment is removed again, so the next run says both.
//
// Run by social-approval-poll.yml, in a job of its own. Reads PR files through the API as data.
// Never approves, judges, stamps, merges or posts.
//   node scripts/social/withheld-notice.mjs --repo OWNER/NAME
// Env: GH_TOKEN, SOCIAL_APPROVAL_WEBHOOK_URL.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { hasCurrentJudgeRecord, listPages, QUEUE_RE, readQueueItem, resolveTarget } from './judge-target.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE } from './lib/judge-rubric.mjs';
import { hasOwnLane, judgedContent, reelDeadline } from './lib/reel-item.mjs';
import { REEL_PLAN_ACCEPTED } from './lib/reel-policy.mjs';
import { lateStory } from './lib/story-lead.mjs';
import { ghApiJson } from './tree-approve-gate.mjs';

/** Two judge runs, each started by a 14-minute sweep and allowed 20 minutes, fit in this. */
export const WAIT_MINUTES = 90;
/** Only a comment by the workflow's own token marks something as said: anybody may comment on a public repo. */
export const NOTICE_AUTHOR = 'github-actions[bot]';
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

/** A new wording or another reason is said again; a mere branch update is not. */
const keyOf = (file, code, item) => createHash('sha256').update(JSON.stringify([file, code, judgedContent(item)])).digest('hex').slice(0, 16);

/** The pieces of one open PR that have waited long enough and were not named yet. */
export function withheldIn({ repo, pr, ghApi, now, planAccepted }) {
  const files = listPages(ghApi, `repos/${repo}/pulls/${pr.number}/files`).filter((f) => f?.status !== 'removed' && QUEUE_RE.test(f?.filename ?? '')).map((f) => f.filename);
  const items = files.map((file) => ({ file, item: readQueueItem(ghApi, repo, file, pr.head.sha) })).filter(({ item }) => hasOwnLane(item) && !item.approval);
  if (items.length === 0) return [];
  // The author writes this date, so one in the future must not buy silence.
  const age = now - Date.parse(ghApi(`repos/${repo}/commits/${pr.head.sha}`)?.commit?.committer?.date ?? '');
  if (age >= 0 && age < WAIT_MINUTES * 60_000) return [];
  const target = resolveTarget({ repo, pr: String(pr.number), ghApi });
  if (target.error) throw new Error(target.detail);
  const held = items.map(({ file, item }) => ({ file, item, reason: withheldReason(item, { pr: pr.number, target, now, planAccepted }) })).filter((h) => h.reason);
  if (held.length === 0) return [];
  const said = new Set(listPages(ghApi, `repos/${repo}/issues/${pr.number}/comments`)
    .filter((c) => c?.user?.login === NOTICE_AUTHOR)
    .flatMap((c) => [...String(c.body ?? '').matchAll(MARKER_RE)].map((m) => m[1])));
  return held.map(({ file, item, reason }) => ({ name: file.slice('social/queue/'.length, -'.json'.length), key: keyOf(file, reason.code, item), ...reason })).filter((h) => !said.has(h.key));
}

// No embed, and a last line of its own kind: the poll binds a ✅ by the first and the last line of our messages,
// and a "notice:" line would keep its own notice for this PR quiet for a day.
export const channelLine = (repo, pr, held) =>
  `No approval message for ${held.length === 1 ? `\`${held[0].name}\`` : `${held.length} pieces`} in PR #${pr}: ${[...new Set(held.map((h) => h.why))].join('; ')}. Next step in the PR: <https://github.com/${repo}/pull/${pr}>\nwaiting: PR #${pr}`;
export const commentBody = (held) =>
  ['These pieces cannot be approved yet, and no message for them is on its way:', '', ...held.map((h) => `- \`${h.name}\`: ${h.why}. Next: ${h.next}.`), '', ...held.map((h) => `<!-- social-withheld: ${h.key} -->`)].join('\n');

const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** One PR that cannot be read or told about never hides the others; it is a warning and comes round again. */
export async function tellWithheld({ repo, webhook, ghApi = ghApiJson, gh = runGh, fetchImpl = fetch, now = Date.now(), planAccepted, log = console.log }) {
  let errors = 0;
  const told = [];
  for (const pr of listPages(ghApi, `repos/${repo}/pulls?state=open&base=main`)) {
    try {
      const held = withheldIn({ repo, pr, ghApi, now, planAccepted });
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
  const { errors } = await tellWithheld({ repo, webhook: process.env.SOCIAL_APPROVAL_WEBHOOK_URL });
  return errors > 0 ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'withheld-notice' });
