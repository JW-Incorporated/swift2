#!/usr/bin/env node
// The heads-up with the veto, sent by social-tree-approve.yml itself right before the merge (docs/decisions.md
// 2026-12-17): "passed peer review, posts at <time>; reply or ❌ to stop it". The merge waits on this step, so a
// draft can never merge, and so never post, without the owner having been told. Any doubt is a hold: a missing
// webhook, a post that cannot be built, a message Discord did not take, or a draft without a passing peer-review
// stamp exits 1, and the workflow then removes the stamp instead of merging.
//
// A run whose stamps are all `tree-auto` (no SOCIAL_JUDGE_KEY, the rollout path) needs no heads-up: exit 0.
// Reads the stamped queue files from main's checkout (written there by the workflow, data only).
//
// --owner-waits <file …> (used by social-draft-judge.yml) prints owner-waits=true when a judged piece still
// waits for the owner himself (a claim backed by quotes, or a hand-made exception reel): those get his
// approval message from social-approval-notify.yml, because the approval run stamps nothing for them.
//
// Usage: SOCIAL_APPROVAL_WEBHOOK_URL=… node scripts/social/peer-heads-up.mjs --pr N --head SHA --repo OWNER/NAME
//          [--facebook-crosspost true|false] <social/queue/file.json …>
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildApprovalPrompt, sendApprovalPrompt } from './approval-prompt.mjs';
import { groupPosts, headsUpLine } from './lib/approval-post.mjs';
import { isPeerReviewStamp } from './lib/peer-veto.mjs';
import { ownerOnlyReel } from './lib/owner-only-reels.mjs';
import { hasOwnLane } from './lib/reel-item.mjs';
import { loadVideoLibrary } from './lib/video-library.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SAFE_FILE_RE = /^social\/queue\/[A-Za-z0-9][A-Za-z0-9._-]*\.json$/;

/**
 * Builds and sends the heads-up for `files` at `headSha`. Returns `{ ok: true, sent, skipped? }` or `{ ok: false, reason }`.
 * `send` / `build` / `readFile` are injectable for tests.
 */
export async function sendHeadsUp(files, { pr, headSha, repo, webhook, facebookCrosspost = false, root = ROOT, readFile = (p) => readFileSync(p, 'utf8'), build = buildApprovalPrompt, send = sendApprovalPrompt, videos = [] }) {
  const hold = (reason) => ({ ok: false, reason: `no heads-up, so the draft is held: ${reason}` });
  if (!Number.isInteger(pr) || pr <= 0) return hold(`"${pr}" is not a PR number`);
  if (!/^[0-9a-f]{40}$/.test(String(headSha))) return hold('the head is not a full commit id');
  if (!files.length) return hold('no queue files given');
  const drafts = [];
  for (const file of files) {
    if (!SAFE_FILE_RE.test(file)) return hold(`"${file}" is not a plain social/queue/*.json path`);
    drafts.push({ file, ...JSON.parse(readFile(path.join(root, file))) });
  }
  const peer = drafts.filter(isPeerReviewStamp);
  if (peer.length === 0) return { ok: true, sent: 0, skipped: 'no peer-review stamp in this run (tree-auto rollout); no heads-up needed' };
  if (peer.length !== drafts.length) return hold('only some of the drafts carry a peer-review stamp');
  const failing = drafts.filter((d) => !headsUpLine([d]));
  if (failing.length) return hold(`${failing.map((d) => d.file).join(', ')} did not pass peer review`);
  if (!webhook) return hold('SOCIAL_APPROVAL_WEBHOOK_URL is not set');
  const messages = build({ number: String(pr), url: `https://github.com/${repo}/pull/${pr}` }, drafts, { headSha, repo, facebookCrosspost, videos });
  const expected = groupPosts(drafts.filter((d) => !hasOwnLane(d))).length + drafts.filter(hasOwnLane).length;
  if (messages.skipped?.length || messages.length !== expected) return hold(`only ${messages.length} of ${expected} message(s) could be built`);
  const result = await send(messages, { webhook });
  if (result.status !== 'delivered' || result.delivered.length !== messages.length) {
    return hold(`Discord took ${result.delivered?.length ?? 0} of ${messages.length} message(s)${result.failed?.length ? `: ${result.failed.map((f) => f.error).join('; ')}` : ''}`);
  }
  return { ok: true, sent: result.delivered.length };
}

/** True when one of these pieces is approved by the owner only, so it needs his message, not a heads-up. */
export const ownerWaits = (items) => items.some((item) => hasOwnLane(item) && (item.claims !== undefined || ownerOnlyReel(item)));

function arg(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
}

export async function runCli(argv, { env = process.env, log = console.log, error = console.error, sendImpl = sendHeadsUp } = {}) {
  const valued = new Set(['--pr', '--head', '--repo', '--facebook-crosspost']);
  const files = argv.filter((a, i) => !a.startsWith('--') && !valued.has(argv[i - 1]));
  if (argv.includes('--owner-waits')) {
    log(`owner-waits=${ownerWaits(files.map((f) => JSON.parse(readFileSync(f, 'utf8'))))}`);
    return 0;
  }
  let videos = [];
  try {
    videos = loadVideoLibrary(ROOT);
  } catch {
    // only the length on a video's line is lost
  }
  const r = await sendImpl(files, { pr: Number(arg(argv, 'pr')), headSha: arg(argv, 'head'), repo: arg(argv, 'repo') ?? '', webhook: env.SOCIAL_APPROVAL_WEBHOOK_URL ?? '', facebookCrosspost: arg(argv, 'facebook-crosspost') === 'true', videos });
  if (!r.ok) {
    error(`::error::peer-heads-up: ${r.reason}`);
    return 1;
  }
  log(`peer-heads-up: ${r.skipped ?? `${r.sent} heads-up message(s) delivered`}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(`::error::peer-heads-up: no heads-up, so the draft is held: ${err.message}`);
      process.exit(1);
    },
  );
}
