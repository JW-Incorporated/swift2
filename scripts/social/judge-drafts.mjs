#!/usr/bin/env node
// Independent social judge (docs/decisions.md 2026-11-08 "Shared voice system").
// Scores each queue draft's caption with a separate claude-opus-5-5 call
// against the social rubric (lib/judge-rubric.mjs) and writes
// `critique.judge = { model, scores, at, bodyHash }` into the draft file. It
// writes nothing else, never `approval`, and never posts. check-drafts.mjs
// (inside social-tree-approve) deterministically requires every score >= 4.
//
// Needs CLAUDE_CODE_OAUTH_TOKEN (never read or printed here). That makes this a
// WORKFLOW-ONLY entrypoint: .github/workflows/social-draft-judge.yml is the only
// caller. A routine agent shell cannot run it — routine-template.yml passes the
// token to claude-code-action as an input and never into the agent's environment
// (issue #6933), so a drafting run that shells out to it only ever errors. Tree's
// pre-flight is a hand score against lib/judge-rubric.mjs's anchors (lessons L003).
//
// Usage:
//   node scripts/social/judge-drafts.mjs --dir <queue-dir> [--summary <out.md>] [--model <id>]
//   node scripts/social/judge-drafts.mjs <file.json> [file.json …]
//   node scripts/social/judge-drafts.mjs --sign <judged-files.json>
// `--reasons-out <file>` writes { "<basename>": { scores, reasons, peer } } for the drafts judged
// this run. The reasons are deliberately NOT committed into the queue file (see
// buildJudgeRecord); this hands them to the same run's rewrite pass
// (scripts/social/rewrite-drafts.mjs, issue #6890) so a below-4 caption gets one rewrite that
// is given the judge's own words instead of a dark slot. `--pass <n>` labels the summary so a
// run that judges twice names both passes on the PR. `--already <judged-out.json>` keeps the
// second pass from re-scoring a caption the first pass already scored for the same body.
// The judge step runs with the Claude token and NO signing key and writes unsigned records
// (listing them via --judged-out); the sign step runs with ONLY SOCIAL_JUDGE_KEY and adds an
// HMAC `sig` to exactly those records. A record already in a draft is never trusted without a
// verifying sig, so a self-written critique.judge is overwritten, not skipped. The judge scores
// the caption `body` only (never altText or media); the draft's `why` travels with it as an
// untrusted <reference> block, with today's date, so a fact newer than the model's own knowledge
// is checkable instead of read as fabrication (#7080). The same block also carries the text of
// the site item the caption's `?item=` link points at (lib/site-item-reference.mjs, read from
// the checked-out main's seed files), so a detail that is on the linked page is supported.
//
// Every draft also gets the peer review (lib/peer-review.mjs, docs/decisions.md 2026-12-17): a deterministic
// duplicate check against posted history (--history-root, default the cwd: main's checkout), main's queue,
// the other open draft PRs (--others, from judge-target.mjs others) and this PR's own files, then one more
// claude-opus-5-5 call for engaging and Swiftie voice. It lands in critique.judge.review, signed with the scores.
//
// Exit 0 when every draft ended up with a valid judge record (a low score is
// recorded, not an error: the approval gate decides). Exit 1 when any call
// was unavailable/invalid, so a workflow never commits a partial result.

import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { callClaude } from '../lib/claude-call.mjs';
import {
  JUDGE_DIMENSIONS,
  JUDGE_MODEL,
  JUDGE_SCHEMA,
  JUDGE_SYSTEM_PROMPT,
  bodyHash,
  buildJudgeRecord,
  checkJudge,
  buildJudgeUserMessage,
  parseJudgeOutput,
  signJudge,
  verifyJudgeSig,
} from './lib/judge-rubric.mjs';
import { siteItemTextForBody } from './lib/site-item-reference.mjs';
import { isReelItem, judgedContent, strictReview } from './lib/reel-item.mjs';
import { judgeReel } from './lib/reel-judge.mjs';
import { isCarouselItem } from './lib/carousel-item.mjs';
import { isStoryItem } from './lib/story-item.mjs';
import { peerPlatform, storyPeerPiece } from './lib/story-rubric.mjs';
import { plannerMade } from './lib/made-by.mjs';
import { cannotPostAsItStands } from './lib/live-drafts.mjs';
import { carriedVerdicts, verdictMarker, verdictOf } from './lib/judge-verdict.mjs';
import { PEER_REVIEW_SCHEMA, PEER_REVIEW_SYSTEM_PROMPT, buildPeerReviewUserMessage, buildReviewRecord, findDuplicate, heldBackLine, parsePeerReview } from './lib/peer-review.mjs';

const MODEL_PATTERN = /^[a-z0-9.-]+$/;

/** The judge is a workflow-only entrypoint (#6933): name its one caller so an agent shell that tries it gets routed, not just an opaque env error. */
export const MISSING_TOKEN =
  'CLAUDE_CODE_OAUTH_TOKEN is not set. judge-drafts.mjs only runs inside .github/workflows/social-draft-judge.yml, which judges every tree/draft PR and rewrites a caption under 4 on its own. A routine agent shell never has this token: routine-template.yml passes it to claude-code-action as an input, not into the environment. Do not call this from a drafting run - score by hand against the anchors in scripts/social/lib/judge-rubric.mjs instead (social/lessons.md L003).';

/**
 * One caption through the judge. `claude` is injectable for tests. The draft's
 * `why` travels with it as the untrusted <reference> block, and `now` dates the
 * message, so a real post-cutoff fact is not read as fabrication (#7080).
 * Returns `{ status: 'ok', scores, reasons } | { status, reason }`.
 */
export async function judgeCaption({ platform, body, why }, { claude = callClaude, model = JUDGE_MODEL, now = () => new Date(), siteItemLookup = siteItemTextForBody } = {}) {
  const siteItem = await Promise.resolve()
    .then(() => siteItemLookup(body))
    .then((text) => text || '', () => '');
  const response = await claude({
    caller: 'social-draft-judge',
    priority: 'P1',
    model,
    system: `${JUDGE_SYSTEM_PROMPT}\nReturn only JSON matching the required schema.`,
    user: buildJudgeUserMessage({ platform, body, why, siteItem, now: now() }),
    schema: JUDGE_SCHEMA,
  });
  if (response.status !== 'ok') return { status: response.status, reason: response.reason ?? 'unknown' };
  const parsed = parseJudgeOutput(response.data);
  return parsed ? { status: 'ok', ...parsed } : { status: 'invalid', reason: 'invalid_scores' };
}

/** True only for a judge record whose signature verifies for this file, body and model and that carries a peer review (and, for a claim or hand-made piece, its facts check); any other record (including one the drafter wrote, or one from before the peer review) is ignored and re-judged. */
export function alreadyJudged(item, model = JUDGE_MODEL, { key = '', file = '' } = {}) {
  const judge = item?.critique?.judge;
  return Boolean(judge) && Boolean(judge.review) && (!strictReview(item) || Boolean(judge.review.facts)) && judge.model === model && judge.bodyHash === bodyHash(judgedContent(item)) && verifyJudgeSig(judge, file, key);
}

/**
 * True for a record THIS run already wrote for this exact body: same model, bodyHash still
 * matching. Only ever consulted for a file named by `--already` (the `--judged-out` list of an
 * earlier pass in the same run), where the record's provenance is this process, not the draft —
 * so no signature is needed to trust it. It is what lets judge pass 2 score only the captions
 * the rewrite pass actually changed: re-scoring a caption that already cleared pass 1 would let
 * ordinary judge variance refuse a draft whose rewrite worked (#6890).
 * A run that mends an ALREADY held draft names every target file (docs/decisions.md 2026-12-23): held words are not
 * scored twice. A record kept that way is never signed again here; social-tree-approve.yml verifies every signature.
 */
export function judgedThisRun(item, model = JUDGE_MODEL) {
  const judge = item?.critique?.judge;
  return Boolean(judge) && judge.model === model && judge.bodyHash === bodyHash(judgedContent(item));
}

/** Adds `sig` to an existing judge record; null when there is nothing to sign or no key. */
export function signItem(item, file, key) {
  if (!key || !item?.critique?.judge) return null;
  return { ...item, critique: { ...item.critique, judge: { ...item.critique.judge, sig: signJudge(item.critique.judge, file, key) } } };
}

/**
 * The peer review (lib/peer-review.mjs): the deterministic duplicate check first, and only without a hit one
 * model call for duplicate-in-other-words, engaging and voice. Returns `{ status: 'ok', record }` or an error
 * outcome; an error is never a pass (the run fails and nothing is approved).
 */
export async function peerReviewItem(item, { claude = callClaude, model = JUDGE_MODEL, now = () => new Date(), peer, facts = null }) {
  const { hit, nearest } = findDuplicate(item, { posted: peer.posted, queued: peer.queued, now: now().getTime(), name: peer.name });
  if (hit) return { status: 'ok', record: buildReviewRecord({ hit, facts }) };
  const response = await claude({
    caller: 'social-peer-review',
    priority: 'P1',
    model,
    system: `${PEER_REVIEW_SYSTEM_PROMPT}\nReturn only JSON matching the required schema.`,
    user: buildPeerReviewUserMessage({ platform: peerPlatform(item), piece: storyPeerPiece(item), body: item.body, nearest, now: now() }),
    schema: PEER_REVIEW_SCHEMA,
  });
  if (response.status !== 'ok') return { status: response.status, reason: `peer review: ${response.reason ?? 'unknown'}` };
  const parsed = parsePeerReview(response.data);
  return parsed ? { status: 'ok', record: buildReviewRecord({ model: parsed, facts }), reasons: parsed.reasons } : { status: 'invalid', reason: 'peer review: invalid answer' };
}

/** Judges one parsed draft; returns `{ item, outcome }` where item has `critique.judge` set on success. */
export async function judgeItem(item, { claude, model = JUDGE_MODEL, now = () => new Date(), key = '', file = '', siteItemLookup, reelJudge = judgeReel, carouselJudge, storyJudge, root, peer } = {}) {
  const own = plannerMade(item) && item.critique === undefined;
  if ((!own && (item?.critique === null || typeof item?.critique !== 'object')) || typeof item.body !== 'string') {
    return { item, outcome: { status: 'invalid', reason: 'draft has no critique object or body' } };
  }
  if (alreadyJudged(item, model, { key, file })) return { item, outcome: { status: 'skipped', reason: 'already judged' } };
  let result;
  if (isReelItem(item)) result = await reelJudge(item, { claude, model, now });
  else if (isCarouselItem(item)) result = await (carouselJudge ?? (await import('./lib/carousel-judge.mjs')).judgeCarousel)(item, { claude, model, now, root });
  else if (isStoryItem(item)) result = await (storyJudge ?? (await import('./lib/story-judge.mjs')).judgeStory)(item, { claude, model, now, root });
  else result = await judgeCaption(item, { claude, model, now, siteItemLookup });
  if (result.status !== 'ok') return { item, outcome: result };
  const judge = buildJudgeRecord({ model, scores: result.scores, body: judgedContent(item), at: now().toISOString() });
  let outcome = result;
  if (peer) {
    const review = await peerReviewItem(item, { claude, model, now, peer, facts: result.facts });
    if (review.status !== 'ok') return { item, outcome: review };
    judge.review = review.record;
    // The reviewer's reasons in full, for the rewrite pass of this run (--reasons-out); never committed.
    outcome = { ...result, peer: review.reasons ?? {} };
  }
  return { item: { ...item, critique: { ...item.critique, judge } }, outcome };
}

function summaryLine(file, outcome, judged) {
  if (outcome.status === 'skipped') return `- \`${file}\`: already judged`;
  if (outcome.status !== 'ok') return `- \`${file}\`: NOT judged (${outcome.reason})`;
  const scores = JUDGE_DIMENSIONS.map((d) => `${d} ${outcome.scores[d]}`).join(', ');
  const low = JUDGE_DIMENSIONS.filter((d) => outcome.scores[d] < 4).map((d) => `${d}: ${outcome.reasons[d]}`);
  const held = judged?.critique?.judge?.review ? heldBackLine(judged.critique.judge, { strict: strictReview(judged) }) : null;
  const review = judged?.critique?.judge?.review ? `\n  - peer review: ${held ?? 'passed (duplicate, engaging, voice)'}` : '';
  return `- \`${file}\`: ${scores}${low.length ? `\n  - below 4 — ${low.join(' | ')}` : ''}${review}`;
}

const readJsonDir = (dir) => {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.slice(0, -5), item: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }));
  } catch (err) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
};

/**
 * What the duplicate check compares against: main's social/posted (the workflow lays the poster\'s rolling
 * records over it first) and social/queue, the drafts of every other open draft PR (\`others\`, written by
 * judge-target.mjs others), and the other files of this PR. An unreadable posted history throws: the
 * check must never pass on a guess. A draft of another PR that cannot post as it stands (refused by the judge, or past
 * its deadline: lib/live-drafts.mjs) is left out and named in `dead`: a draft held as "the same post again" as one that
 * will never go out was held for nothing (#7850, #7916).
 */
export function peerContext({ root, others = [], files = [], now = Date.now() }) {
  const posted = readJsonDir(path.join(root, 'social', 'posted')).map((e) => e.item);
  if (posted.length === 0) throw new Error('peer review: social/posted is empty or unreadable; refusing to check duplicates without history');
  const own = files.map((f) => ({ name: path.basename(f, '.json'), item: JSON.parse(readFileSync(f, 'utf8')) }));
  const ownNames = new Set(own.map((e) => e.name));
  const dead = others.filter((e) => cannotPostAsItStands(e?.item, now)).map((e) => e.name);
  const queued = [...readJsonDir(path.join(root, 'social', 'queue')).filter((e) => !ownNames.has(e.name)), ...others.filter((e) => !dead.includes(e.name)), ...own];
  return { posted, queued, dead };
}

function targetsFrom(args) {
  const dirIdx = args.indexOf('--dir');
  if (dirIdx !== -1) {
    const dir = args[dirIdx + 1];
    if (!dir) throw new Error('--dir requires a path');
    return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(dir, f));
  }
  const skip = new Set(['--summary', '--model', '--judged-out', '--reasons-out', '--pass', '--already', '--others', '--history-root', '--carry']);
  return args.filter((a, i) => !a.startsWith('--') && !skip.has(args[i - 1]));
}

function flag(args, name) {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

/** `--sign <list.json>`: signs the judge records of the files the judge step wrote this run. Runs with only SOCIAL_JUDGE_KEY in env; without it the records stay unsigned (rollout). */
function signMode(args) {
  const key = process.env.SOCIAL_JUDGE_KEY ?? '';
  if (!key) {
    console.warn('::warning::judge records left unsigned: SOCIAL_JUDGE_KEY missing');
    return 0;
  }
  for (const file of JSON.parse(readFileSync(flag(args, '--sign'), 'utf8'))) {
    const signed = signItem(JSON.parse(readFileSync(file, 'utf8')), path.basename(file), key);
    if (signed) writeFileSync(file, `${JSON.stringify(signed, null, 2)}\n`);
  }
  return 0;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--sign')) return signMode(args);
  const model = flag(args, '--model') ?? JUDGE_MODEL;
  if (!MODEL_PATTERN.test(model)) throw new Error('--model must match ^[a-z0-9.-]+$');
  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) throw new Error(MISSING_TOKEN);
  const files = targetsFrom(args);
  if (files.length === 0) {
    console.log('judge-drafts: no draft files to judge.');
    return 0;
  }
  const othersFlag = flag(args, '--others');
  const peer = peerContext({ root: path.resolve(flag(args, '--history-root') ?? process.cwd()), others: othersFlag ? JSON.parse(readFileSync(othersFlag, 'utf8')) : [], files });
  if (peer.dead.length) console.log(`judge-drafts: left out of the duplicate check, they cannot post as they stand: ${peer.dead.join(', ')}`);
  const alreadyFlag = flag(args, '--already');
  const already = new Set(
    alreadyFlag ? JSON.parse(readFileSync(alreadyFlag, 'utf8')).map((f) => path.resolve(f)) : [],
  );
  const lines = [];
  const verdicts = []; // one per draft, written as data under the prose (lib/judge-verdict.mjs)
  const carried = carriedVerdicts(flag(args, '--carry')); // an earlier pass's verdicts, for what this pass does not judge again
  const judgedFiles = [];
  const reasons = {};
  let failed = false;
  let allPass = true;
  for (const file of files) {
    const item = JSON.parse(readFileSync(file, 'utf8'));
    const { item: judged, outcome } = already.has(path.resolve(file)) && judgedThisRun(item, model)
      ? { item, outcome: { status: 'skipped', reason: 'already judged in this run' } }
      : await judgeItem(item, { model, root: path.resolve(path.dirname(file), '..', '..'), peer: { ...peer, name: path.basename(file, '.json') } });
    if (outcome.status === 'ok') {
      writeFileSync(file, `${JSON.stringify(judged, null, 2)}\n`);
      judgedFiles.push(file);
      reasons[path.basename(file)] = { scores: outcome.scores, reasons: outcome.reasons, peer: outcome.peer ?? {} };
    } else if (outcome.status !== 'skipped') failed = true;
    if (checkJudge(judged, { required: true, requireReview: true }).length > 0) allPass = false;
    lines.push(summaryLine(path.basename(file), outcome, judged));
    verdicts.push(verdictOf(path.basename(file), outcome, judged, outcome.reasons) ?? carried[path.basename(file)]);
  }
  const pass = flag(args, '--pass');
  const label = pass ? ` — judge pass ${pass}` : '';
  const summary = `## Independent social judge (${model})${label}\n\n${lines.join('\n')}\n\n${verdictMarker(pass, verdicts)}\n`;
  const judgedOut = flag(args, '--judged-out');
  if (judgedOut) writeFileSync(judgedOut, JSON.stringify(judgedFiles));
  const reasonsOut = flag(args, '--reasons-out');
  if (reasonsOut) writeFileSync(reasonsOut, JSON.stringify(reasons, null, 2));
  const out = flag(args, '--summary');
  if (out) writeFileSync(out, summary);
  console.log(summary);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `all_pass=${!failed && allPass}
`);
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMain(main, { name: 'judge-drafts' });
}
