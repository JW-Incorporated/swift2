#!/usr/bin/env node
// approve-retry: what social-draft-judge.yml does when the head of a draft PR is the commit that takes back a
// failed approval stamp.
//
// WHY. social-tree-approve.yml stamps a draft, waits for the build, sends the heads-up and merges. When any of
// that fails after the stamp is pushed it reverts the stamp, so no valid stamp sits on an unmerged branch. The
// judge used to treat that revert as a new draft: it judged the same caption again, passed it again and sent
// approval again, with nothing counting the laps. On 2026-12-22 PR #7964 went round that loop five times in an
// hour (the build wait was shorter than the build), each lap a model call and a full CI run.
//
// The judge record under a stamp revert is still the signed one for this body, so nothing is judged again.
// Approval is sent again, at most MAX_APPROVE_ATTEMPTS times in a row; past that the draft is held and the
// approval channel is told once, in one line.
//
// Read-only apart from that one Discord line. It never stamps, merges or dispatches: the workflow dispatches
// social-tree-approve.yml itself when this prints retry=true.
//
//   node scripts/social/approve-retry.mjs --pr N --repo OWNER/NAME [--notify]
// Env: GH_TOKEN; SOCIAL_APPROVAL_WEBHOOK_URL (with --notify).
import { appendFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { MACHINERY_EMAIL, STAMP_REVERT_SUBJECT_RE, listPages } from './judge-target.mjs';
import { ghApiJson, normalizePrNumber } from './tree-approve-gate.mjs';

/** Approval attempts in a row that may fail after stamping before the draft is held. */
export const MAX_APPROVE_ATTEMPTS = 3;
const STAMP_SUBJECT_RE = /^social: tree-auto approval stamp /;

const subjectOf = (c) => String(c?.commit?.message ?? '').split('\n')[0];
const ours = (c) => c?.commit?.author?.email === MACHINERY_EMAIL;
export const isStampRevert = (c) => ours(c) && STAMP_REVERT_SUBJECT_RE.test(subjectOf(c));
const isStamp = (c) => ours(c) && STAMP_SUBJECT_RE.test(subjectOf(c));

/**
 * How many approval attempts in a row ended with the stamp taken back: the reverts at the tip of the branch,
 * counted back to the first commit that is neither a stamp nor its revert. A new draft commit or a new judge
 * record in between starts the count again. `commits` = the PR's commits, oldest first.
 */
export function failedAttempts(commits) {
  let n = 0;
  for (let i = commits.length - 1; i >= 0; i -= 1) {
    if (isStampRevert(commits[i])) n += 1;
    else if (!isStamp(commits[i])) break;
  }
  return n;
}

/** `{ reverted, attempts, retry }`. `reverted` is false when the head is no stamp revert: then nothing is sent. */
export function decideRetry({ repo, pr, ghApi = ghApiJson }) {
  const commits = listPages(ghApi, `repos/${repo}/pulls/${pr}/commits`);
  const reverted = commits.length > 0 && isStampRevert(commits[commits.length - 1]);
  const attempts = reverted ? failedAttempts(commits) : 0;
  return { reverted, attempts, retry: reverted && attempts < MAX_APPROVE_ATTEMPTS };
}

// The last line is the channel's "waiting:" form, like the held-back lines of withheld-notice.mjs: the poll
// binds a tick by the first and last line of our own messages, and this one must never look like a question.
export const heldLine = (repo, pr, attempts) =>
  `Not posted: PR #${pr} passed the review, but approving it failed ${attempts} times in a row (the stamp was taken back each time), so it is held. Look at its last social-tree-approve run. <https://github.com/${repo}/pull/${pr}>\nwaiting: PR #${pr}`;

/** Posts the one held line; true when the channel took it. */
export async function tellHeld({ repo, pr, attempts, webhook, fetchImpl = fetch, log = console.log }) {
  if (!webhook) {
    log('::warning::approve-retry: SOCIAL_APPROVAL_WEBHOOK_URL is not set; the held line was not sent');
    return false;
  }
  const res = await fetchImpl(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: heldLine(repo, pr, attempts), flags: 4, allowed_mentions: { parse: [] } }) }).catch(() => ({ ok: false, status: 'nothing' }));
  if (!res.ok) log(`::warning::approve-retry: the channel answered ${res.status} for the held line`);
  return Boolean(res.ok);
}

function flag(args, name) {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const repo = flag(args, '--repo') ?? '';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('usage: approve-retry.mjs --pr N --repo OWNER/NAME [--notify]');
  const pr = normalizePrNumber(flag(args, '--pr'));
  const d = decideRetry({ repo, pr });
  console.log(`approve-retry: PR #${pr} reverted=${d.reverted} attempts=${d.attempts}/${MAX_APPROVE_ATTEMPTS} retry=${d.retry}`);
  // The outputs go first: the bound holds whatever the channel answers.
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `retry=${d.retry}\nattempts=${d.attempts}\n`);
  if (!d.reverted || d.retry || !args.includes('--notify')) return 0;
  // Held and nobody told is the silent death this exists to end: a line that cannot be sent turns the run red.
  return (await tellHeld({ repo, pr, attempts: d.attempts, webhook: process.env.SOCIAL_APPROVAL_WEBHOOK_URL })) ? 0 : 1;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'approve-retry' });
