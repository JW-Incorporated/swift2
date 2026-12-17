#!/usr/bin/env node
// Runs the whole path of one reel WITHOUT publishing (docs/social/reels.md).
//
//   node scripts/social/rehearse-reel.mjs <queue file> [--judge] [--upload] [--ref <branch>] [--out <folder>]
//
// Always: the draft gates, the download and hash check, ffprobe, the frames the
// judge would see, the source stories, a signature made and checked with a
// throw-away key, and the real reel lane in a temporary folder with the publish
// calls taken out. `--judge` also asks the judge (needs the Claude token).
// `--upload` also sends the file to each outlet up to the last step before
// publishing: an Instagram container, a Facebook upload, a TikTok dry run. None
// of those is visible to anyone; unpublished uploads expire at Meta.
//
// There is no flag that publishes. `rehearsalAdapters` is the only thing handed
// to the lane, and it has no way to reach a real `publish`.
import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { checkReelDraft, isWarningFinding } from './check-drafts.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { liveFreeze } from './lib/live-freeze.mjs';
import { reelAdapters } from './lib/platforms-reel.mjs';
import { TREE_AUTO_BY, TREE_AUTO_KIND, contentHash, mediaDigest, mediaUrlFor, signApproval, verifyApprovalSig } from './lib/queue.mjs';
import { isReelItem } from './lib/reel-item.mjs';
import { judgeReel, reelEvidence } from './lib/reel-judge.mjs';
import { runReelLane } from './lib/reel-lane.mjs';
import { loadStrategyParams } from './lib/strategy-params.mjs';
import { rehearsalFetch } from './rehearse-tiktok.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The real adapters with `publish` replaced. Without `upload` nothing talks to an outlet at all. */
export function rehearsalAdapters(real, { upload = false, coverUrl, log = () => {} } = {}) {
  /** An outlet with more than one way to take the video is tried on every way, so the log shows which ones work. */
  const prepareAll = async (name, a, ctx) => {
    if (!a.routes) return a.prepare(ctx);
    const handles = [];
    for (const route of a.routes) {
      try {
        handles.push(await a.prepareBy(route, ctx));
        log(`     ${name} by ${route}: works`);
      } catch (err) {
        log(`     ${name} by ${route}: does not work (${err.message})`);
      }
    }
    if (!handles.length) throw new Error('no way to hand over the video works');
    return handles[0];
  };
  return Object.fromEntries(
    Object.entries(real).map(([name, a]) => [
      name,
      {
        missing: upload ? a.missing : async () => [],
        find: upload ? a.find : async () => ({ state: 'absent' }),
        prepare: upload ? async (ctx) => { const handle = await prepareAll(name, a, { ...ctx, coverUrl }); await a.rehearse?.({ ...ctx, fetch: rehearsalFetch(globalThis.fetch) }); return handle; } : async () => ({ rehearsal: true }),
        publish: async () => ({ id: 'rehearsal', url: 'rehearsal: nothing was published' }),
        settle: async () => ({ state: 'unknown', reason: 'rehearsal' }),
      },
    ]),
  );
}

/** Signs the item as the approval would, with a key that is thrown away, and proves that a changed video hash breaks it. */
export function rehearseApproval(item, root) {
  const key = randomBytes(32).toString('hex');
  const readMedia = mediaReader(root);
  const digest = mediaDigest(item, readMedia);
  if (digest === null) return 'the poster still cannot be read';
  const unsigned = { v: 4, kind: TREE_AUTO_KIND, by: TREE_AUTO_BY, at: new Date().toISOString(), pr: 1, message: 'rehearsal', contentHash: contentHash(item), mediaDigest: digest };
  const approval = { ...unsigned, sig: signApproval(unsigned, key) };
  // The pieces of approvalStatus, because that refuses every reel until the owner accepts the plan.
  const ok = (candidate) => contentHash(candidate) === approval.contentHash && verifyApprovalSig(approval, key);
  if (!ok(item)) return 'a fresh signature does not verify';
  return ok({ ...item, video: { ...item.video, sha256: '0'.repeat(64) } }) ? 'the signature does not cover the video' : null;
}

const readAll = async (dir) => Promise.all((await readdir(dir)).filter((f) => f.endsWith('.json')).map(async (file) => ({ file, data: JSON.parse(await readFile(path.join(dir, file), 'utf8')) })));

export async function rehearse(file, { root = ROOT, judge = false, upload = false, ref = 'main', isFrozen = liveFreeze(), out, env = process.env, adapters = reelAdapters(), evidence = reelEvidence, judgeImpl = judgeReel, log = console.log } = {}) {
  const item = JSON.parse(await readFile(file, 'utf8'));
  if (!isReelItem(item)) throw new Error(`${file} is not a reel`);
  const problems = [];
  const step = (name, problem) => {
    log(`${problem ? 'FAIL' : 'ok  '} ${name}${problem ? `: ${problem}` : ''}`);
    if (problem) problems.push(`${name}: ${problem}`);
  };
  const switches = loadStrategyParams(root);
  // The rehearsal exists to run BEFORE the switch, so the switch alone is not a finding here.
  const params = { ...switches, media: { ...switches.media, allowedKinds: [...new Set([...switches.media.allowedKinds, 'reel'])] } };
  const [allQueue, allPosted, allFailed] = await Promise.all(['queue', 'posted', 'failed'].map((d) => readAll(path.join(root, 'social', d))));
  const target = { file: path.basename(file), data: item };
  const findings = await checkReelDraft(target, { allQueue: allQueue.filter((q) => q.file !== target.file), allPosted, allFailed, params });
  step('draft gates', findings.filter((f) => !isWarningFinding(f)).join(' | '));
  step('signature covers the video', rehearseApproval(item, root));

  let proof = null;
  try {
    proof = await evidence(item);
  } catch (err) {
    step('video, frames and source stories', err.message);
  }
  if (proof) {
    step('video, frames and source stories');
    if (out) {
      await mkdir(out, { recursive: true });
      for (const [i, sheet] of proof.sheets.entries()) await writeFile(path.join(out, `frames-${i + 1}.jpg`), sheet);
    }
    if (judge) {
      const result = await judgeImpl(item, { evidence: async () => proof });
      const low = result.status === 'ok' ? Object.entries(result.scores).filter(([, s]) => s < 4).map(([d, s]) => `${d} ${s} (${result.reasons[d]})`) : [`not judged: ${result.reason}`];
      step('judge', low.join(' | '));
    }
  }

  // Without this read the real lane posts nothing, so it is proven here with the real token.
  if (upload) step('SOCIAL_FREEZE can be read live', await isFrozen().then((on) => (on ? 'it is set' : null), (err) => err.message));

  const dir = await mkdtemp(path.join(tmpdir(), 'reel-rehearsal-'));
  try {
    for (const d of ['queue', 'posted', 'failed']) await mkdir(path.join(dir, 'social', d), { recursive: true });
    const full = path.join(dir, 'social', 'queue', `${item.reelId}.json`);
    await copyFile(file, full);
    const outcomes = [];
    const due = { ...item, scheduledAt: new Date(Math.min(Date.now(), Date.parse(item.scheduledAt))).toISOString() };
    // The poster still of a draft is on its branch, not on main yet.
    const coverUrl = ref === 'main' ? undefined : mediaUrlFor(item.media[0]).replace('/main/', `/${ref}/`);
    const lane = { root: dir, queued: [{ full, data: due }], env: { ...env, SOCIAL_VIDEO_ENABLED: 'true' }, params, outcomes, adapters: rehearsalAdapters(adapters, { upload, coverUrl, log }), isFrozen: async () => false, tiktokMay: () => true, log: () => {} };
    // TikTok's start date (lib/tiktok-rollout.mjs) is the real lane's; a rehearsal proves the path on any day.
    await runReelLane(lane);
    await runReelLane(lane); // TikTok has a run of its own
    for (const platform of item.targets) {
      const outcome = outcomes.find((o) => o.platform === platform);
      step(`${platform}${upload ? ' (uploaded, not published)' : ''}`, outcome?.kind === 'posted' ? null : outcome?.error ?? 'the lane did not reach it');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  log(problems.length ? `rehearsal: ${problems.length} problem(s). Nothing was published.` : 'rehearsal: the whole path works. Nothing was published.');
  return problems;
}

async function main() {
  const args = process.argv.slice(2);
  const valueOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const out = valueOf('--out') && path.resolve(valueOf('--out'));
  const file = args.find((a, i) => !a.startsWith('--') && !['--out', '--ref'].includes(args[i - 1]));
  if (!file) throw new Error('usage: rehearse-reel.mjs <queue file> [--judge] [--upload] [--ref <branch of the poster still>] [--out <folder>]');
  return (await rehearse(path.resolve(file), { judge: args.includes('--judge'), upload: args.includes('--upload'), ref: valueOf('--ref'), out })).length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(main, { name: 'rehearse-reel' });
