#!/usr/bin/env node
// stampTreeAuto — mints the v4 `tree-auto` approval stamp: Tree posting its own
// drafts without the owner's Discord ✅. The only caller is
// .github/workflows/social-tree-approve.yml, which runs THIS file from `main`
// against a PR's queue files read as data (never PR code).
//
// The stamp does not weaken any post-time guard: the poster still verifies the
// HMAC (SOCIAL_APPROVAL_KEY, held only in the main-only `social` environment),
// the content hash, the 48h staleness rule, MAX_POSTS_PER_RUN,
// MAX_POSTS_PER_PLATFORM_PER_DAY and SOCIAL_FREEZE exactly as for a v3 stamp.
// What changes is only WHO may sign: this function, and only after the trusted
// draft-time gate (check-drafts.mjs, run over ALL the given files together so
// the campaign-pair rule sees both halves) passes. If the gate fails — or
// cannot run — nothing is written.
//
// With SOCIAL_JUDGE_KEY set, a draft the independent judge has not scored yet
// is neither stamped nor refused: the CLI exits 0 with `pending=true` in
// GITHUB_OUTPUT (the workflow then skips every later step) because
// social-draft-judge.yml dispatches approval itself once the draft clears
// (docs/decisions.md 2026-12-02). A reel ends the same way while the owner still
// approves the first ones himself (docs/social/reels.md). Every other outcome that is not a stamp
// exits 1.
//
// With SOCIAL_JUDGE_KEY set (production) the stamp is kind `peer-review` (docs/decisions.md 2026-12-17):
// every draft's signed judge record must also pass the peer review (lib/peer-review.mjs), the
// deterministic duplicate check runs again here against main's posted history and queue, and the stamp
// signs verdictHash(critique.judge). Without the key it stays the old `tree-auto` stamp (rollout).
// SOCIAL_FREEZE refuses here too, not only in the workflow.
//
// Usage: SOCIAL_APPROVAL_KEY=… node scripts/social/stamp-tree-auto.mjs \
//          --pr <number> [--message <audit text>] <social/queue/file.json …>
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkJudge } from './lib/judge-rubric.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { ownerOnlyReel } from './lib/owner-only-reels.mjs';
import { treeReelRefusal } from './lib/reel-approval.mjs';
import { hasOwnLane, reelApprovalProblem } from './lib/reel-item.mjs';
import { findDuplicate, verdictHash } from './lib/peer-review.mjs';
import { PEER_REVIEW_BY, PEER_REVIEW_KIND, TREE_AUTO_BY, TREE_AUTO_KIND, approvalStatus, contentHash, mediaDigest, signApproval } from './lib/queue.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SAFE_QUEUE_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/;

const MAX_SCHEDULE_AHEAD_MS = 48 * 60 * 60 * 1000;
const SECRETISH_ENV = /KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|^GH_|^GITHUB_PAT|PAT$/i;
export const PENDING_JUDGE_REASON = 'waiting for the judge; the judge dispatches approval when the draft clears';

/** process.env minus every credential-looking variable: check-drafts runs checkers over PR-provided data and
 * must never see the signing key or the PAT. Keeps what node/git need (PATH, HOME, RUNNER_*, ...). */
export function scrubbedEnv(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !SECRETISH_ENV.test(name)));
}

/** Runs the trusted check-drafts over `relPaths` with a scrubbed env; returns { ok, output }. The only thing the child learns about
 * the judge is the non-secret JUDGE_VERIFIED=1, set solely when this process verified the signatures itself. */
export function runCheckDrafts(relPaths, { root = ROOT, spawnImpl = spawnSync, env = process.env, judgeVerified = false } = {}) {
  const childEnv = scrubbedEnv(env);
  delete childEnv.JUDGE_VERIFIED;
  if (judgeVerified === true) childEnv.JUDGE_VERIFIED = '1';
  const result = spawnImpl(process.execPath, [path.join(HERE, 'check-drafts.mjs'), ...relPaths], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: childEnv,
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return { ok: result.status === 0 && !result.error, output };
}

/** True for a SOCIAL_FREEZE value that freezes (the poster's and the workflow's rule). */
export const isFrozen = (value) => Boolean(value) && value !== 'false' && value !== '0';

/** The records of social/posted in main's checkout. An unreadable one throws: the count must not be a guess. */
function readPosted(root) {
  const dir = path.join(root, 'social', 'posted');
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')));
}

/** Main's social/queue as `{ name, item }` (the PR's own files are written over it by the workflow). */
function readQueue(root) {
  const dir = path.join(root, 'social', 'queue');
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.slice(0, -5), item: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }));
}

/**
 * @param {string[]} files - social/queue/*.json paths (basename is what counts).
 * @param {{ pr: number, at: string, message: string, key: string, judgeKey?: string, root?: string,
 *   checkDraftsImpl?: Function, readFileImpl?: Function, writeFileImpl?: Function }} opts
 * @returns {{ ok: boolean, pending?: boolean, reason?: string, stamped: string[] }} `pending` (never with `ok`) =
 *   judge enforced and no file carries a failing record, but at least one has not been scored yet; or a reel while it is the owner's turn.
 */
export function stampTreeAuto(
  files,
  { pr, at, message = '', key, judgeKey = '', freeze = '', root = ROOT, checkDraftsImpl = runCheckDrafts, readFileImpl = readFileSync, writeFileImpl = writeFileSync, readMediaImpl, readPostedImpl = readPosted, readQueueImpl = readQueue } = {},
) {
  const refuse = (reason) => ({ ok: false, reason: `refused — ${reason}; nothing stamped`, stamped: [] });
  if (isFrozen(freeze)) return refuse(`SOCIAL_FREEZE is set ("${freeze}")`);
  if (!key) return refuse('no SOCIAL_APPROVAL_KEY available to sign with');
  if (!Number.isInteger(pr) || pr <= 0) return refuse(`"${pr}" is not a PR number`);
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return refuse(`"${at}" is not a timestamp`);
  const list = (files ?? []).filter(Boolean);
  if (list.length === 0) return refuse('no queue files given');

  const relPaths = [];
  for (const file of list) {
    const base = String(file).startsWith('social/queue/') ? String(file).slice('social/queue/'.length) : String(file);
    if (!SAFE_QUEUE_FILE_RE.test(base)) return refuse(`"${file}" is not a plain social/queue/*.json file name`);
    relPaths.push(path.posix.join('social', 'queue', base));
  }

  // Read and screen everything BEFORE the gate, then gate, then write — a
  // failure at any point leaves every file untouched.
  const items = [];
  for (const relPath of relPaths) {
    let item;
    try {
      item = JSON.parse(readFileImpl(path.join(root, relPath), 'utf8'));
    } catch (err) {
      return refuse(`${relPath} could not be read as JSON (${err.message})`);
    }
    if (!item || typeof item !== 'object' || Array.isArray(item)) return refuse(`${relPath} is not a JSON object`);
    if (item.approval !== undefined) {
      const prior = approvalStatus(item, { approvers: [], key });
      return refuse(`${relPath} already carries an approval (${prior.ok ? 'valid' : prior.reason}) — only unstamped drafts are tree-auto stamped`);
    }
    // M6: a stamp is good for 48h from NOW (the poster's staleness clock runs from the stamp time). A draft
    // scheduled further out than that would be stamped, go stale-looking later, or sit signed for days.
    const scheduled = Date.parse(item.scheduledAt);
    if (Number.isNaN(scheduled)) return refuse(`${relPath} has no valid scheduledAt`);
    if (scheduled - Date.parse(at) > MAX_SCHEDULE_AHEAD_MS) {
      return refuse(`${relPath} is scheduled more than 48h after the stamp time (${item.scheduledAt}) — a tree-auto stamp must not outlive the 48h window`);
    }
    items.push(item);
  }

  const pieces = items.filter(hasOwnLane);
  for (const kind of new Set(pieces.map((item) => item.mediaKind))) {
    const why = treeReelRefusal({ kind, claims: pieces.some((item) => item.mediaKind === kind && item.claims !== undefined), ownerOnly: pieces.some((item) => item.mediaKind === kind && ownerOnlyReel(item)), posted: readPostedImpl(root), key, judgeKey, peerReviewed: Boolean(judgeKey) });
    if (why?.wait) return { ok: false, pending: true, reason: `${why.reason}; nothing stamped`, stamped: [] };
    if (why) return refuse(why.reason);
    const expired = pieces.map((item) => reelApprovalProblem(item, { v: 4, at })).find(Boolean);
    if (expired) return refuse(expired);
  }

  // Enforced HERE, in the parent, because the child's env is scrubbed of SOCIAL_JUDGE_KEY.
  if (judgeKey) {
    const checked = relPaths.map((relPath, i) => ({
      relPath,
      unjudged: items[i].critique?.judge === undefined || items[i].critique?.judge === null,
      findings: checkJudge(items[i], { required: true, requireReview: true, key: judgeKey, file: path.posix.basename(relPath) }),
    }));
    // Not scored yet is a wait, not a refusal: a dispatch that arrives before social-draft-judge.yml has
    // committed its records (Tree's own, or the daily backstop) stamps nothing and ends cleanly. Any record
    // that IS present and fails (unsigned, forged, stale body, low score) keeps the whole run a refusal.
    const unjudged = checked.filter((c) => c.unjudged).map((c) => c.relPath);
    if (unjudged.length > 0 && checked.every((c) => c.unjudged || c.findings.length === 0)) {
      return { ok: false, pending: true, reason: `${PENDING_JUDGE_REASON} (no critique.judge yet on ${unjudged.join(', ')}); nothing stamped`, stamped: [] };
    }
    const failures = checked.flatMap((c) => c.findings.map((finding) => `${c.relPath}: ${finding}`));
    if (failures.length > 0) return refuse(`the independent judge requirement failed:\n${failures.join('\n')}`);
    // The duplicate check again, deterministic only, against main as it is NOW (the judge ran earlier).
    const posted = readPostedImpl(root);
    if (posted.length === 0) return refuse('social/posted is empty or unreadable, so the duplicate check cannot run');
    const queued = readQueueImpl(root);
    for (let i = 0; i < items.length; i += 1) {
      const name = path.posix.basename(relPaths[i], '.json');
      const { hit } = findDuplicate(items[i], { posted, queued, now: Date.parse(at), name });
      if (hit) return refuse(`${relPaths[i]} is a duplicate: ${hit}`);
    }
  }

  // Digest of the media BYTES, signed into the stamp (the content hash only covers the path strings).
  const readMedia = readMediaImpl ?? mediaReader(root);
  const digests = [];
  for (let i = 0; i < items.length; i += 1) {
    const digest = mediaDigest(items[i], readMedia);
    if (digest === null) return refuse(`${relPaths[i]} names a media file that cannot be read`);
    digests.push(digest);
  }

  const gate = checkDraftsImpl(relPaths, judgeKey ? { root, judgeVerified: true } : { root });
  if (!gate?.ok) return refuse(`trusted check-drafts did not pass${gate?.output ? `:\n${String(gate.output).trim()}` : ''}`);

  const stamped = [];
  relPaths.forEach((relPath, i) => {
    const base = { v: 4, at, pr, message, contentHash: contentHash(items[i]), mediaDigest: digests[i] };
    const unsigned = judgeKey
      ? { ...base, kind: PEER_REVIEW_KIND, by: PEER_REVIEW_BY, verdict: verdictHash(items[i].critique.judge) }
      : { ...base, kind: TREE_AUTO_KIND, by: TREE_AUTO_BY };
    const approval = { ...unsigned, sig: signApproval(unsigned, key) };
    writeFileImpl(path.join(root, relPath), JSON.stringify({ ...items[i], approval }, null, 2) + '\n');
    stamped.push(relPath);
  });
  return { ok: true, stamped };
}

/** The clean no-op: a notice, a run-summary line and `pending=true` for the workflow's later steps. Exit code stays 0. */
export function reportPending(reason, { env = process.env, appendImpl = appendFileSync, log = console.log } = {}) {
  log(`::notice::stamp-tree-auto: ${reason}`);
  if (env.GITHUB_STEP_SUMMARY) appendImpl(env.GITHUB_STEP_SUMMARY, `social-tree-approve: ${reason}\n`);
  if (env.GITHUB_OUTPUT) appendImpl(env.GITHUB_OUTPUT, 'pending=true\n');
}

function parseArgs(argv) {
  const out = { files: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--pr') out.pr = Number(argv[++i]);
    else if (argv[i] === '--message') out.message = argv[++i];
    else out.files.push(argv[i]);
  }
  return out;
}

/** The CLI; returns the exit code: 0 stamped, 0 pending (`pending=true` in GITHUB_OUTPUT), 1 for every refusal. */
export function runCli(argv, { env = process.env, stampImpl = stampTreeAuto, appendImpl = appendFileSync, log = console.log, warn = console.warn, error = console.error } = {}) {
  const { pr, message, files } = parseArgs(argv);
  const judgeKey = env.SOCIAL_JUDGE_KEY ?? '';
  if (!judgeKey) warn('::warning::judge not enforced: SOCIAL_JUDGE_KEY missing');
  const result = stampImpl(files, { pr, message, at: new Date().toISOString(), key: env.SOCIAL_APPROVAL_KEY, judgeKey, freeze: env.SOCIAL_FREEZE ?? '' });
  if (result.pending === true) {
    reportPending(result.reason, { env, appendImpl, log });
    return 0;
  }
  if (!result.ok) {
    error(`::error::stamp-tree-auto: ${result.reason}`);
    return 1;
  }
  log(`stamp-tree-auto: stamped ${result.stamped.join(', ')}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) process.exitCode = runCli(process.argv.slice(2));
