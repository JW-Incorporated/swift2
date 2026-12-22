#!/usr/bin/env node
// One refused pair must not strand the pairs that cleared (2026-12-21, PR #7897: an Oscar pair
// that passed and a story pair whose X half failed "engaging" after the rewrite budget rode one
// draft PR; the draft clears as a whole, so all four items were stranded and the Oscar pair
// expired).
//
// social-draft-judge.yml runs this AFTER the judge's final verdict, on the PR's data worktree, only
// when the verdict is a refusal. It groups the PR's queue files by `campaign` (the pair: IG + X
// halves; a file with no campaign is its own group), and only when at least one group cleared
// EVERY judge and peer-review check AND at least one group did not, it deletes the files of the
// refused groups (plus the pictures and card sidecars only they reference and that main does not
// already hold). The workflow then commits that removal and dispatches social-tree-approve.yml for
// the remainder exactly as it does for a clean sweep. It never edits a kept file, writes a judge
// record or an approval, or lets a refused piece through: every kept file still carries its own
// signed judge record, and approval re-verifies the HMAC, the pair rule and the gate on the
// remainder. A fully-refused or fully-cleared draft is left alone (the same-day rescue still
// handles the first, and the second never reaches here).
//
//   node scripts/social/drop-refused-pairs.mjs [--summary file] [--main-ref HEAD] <queue.json>...
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { cardSidecarPath } from './lib/draft-taste.mjs';
import { checkJudge } from './lib/judge-rubric.mjs';
import { hasOwnLane } from './lib/reel-item.mjs';
import { checkCampaignPair } from './check-drafts.mjs';
import { referencedMedia } from './tree-approve-gate.mjs';

// check-drafts pairs on the trimmed campaign, so the group key does too.
const groupKey = (file, item) => (typeof item?.campaign === 'string' && item.campaign.trim() !== '' ? `campaign:${item.campaign.trim()}` : `file:${file}`);

/** True when this item holds every judge score and the peer review (the bar the workflow's all_pass uses). */
export const clearsJudge = (item) => checkJudge(item, { required: true, requireReview: true }).length === 0;

/**
 * Pure plan. `entries` is `[{ file, item }]` (file = basename). Returns
 * `{ drop: string[], keep: string[], refusedGroups: string[] }`; `drop` is empty unless a group
 * cleared AND a group did not.
 */
export function planDrop(entries) {
  const groups = new Map();
  // What approval's check-drafts would see of this PR once only the cleared pairs remain: a photo pair needs a
  // campaign and its other half, a reel, carousel or story needs neither (it can neither complete nor break a pair).
  const photos = entries.filter((e) => !hasOwnLane(e.item)).map((e) => ({ file: e.file, data: e.item }));
  for (const { file, item } of entries) {
    const key = groupKey(file, item);
    const g = groups.get(key) ?? { key, files: [], ok: true };
    g.files.push(file);
    if (!clearsJudge(item)) g.ok = false;
    if (!hasOwnLane(item) && checkCampaignPair(file, item, photos, []).length > 0) g.ok = false;
    groups.set(key, g);
  }
  const all = [...groups.values()];
  const kept = all.filter((g) => g.ok);
  const refused = all.filter((g) => !g.ok);
  if (kept.length === 0 || refused.length === 0) return { drop: [], keep: entries.map((e) => e.file), refusedGroups: [] };
  return { drop: refused.flatMap((g) => g.files), keep: kept.flatMap((g) => g.files), refusedGroups: refused.map((g) => g.key) };
}

/**
 * The repo-relative public files (pictures, card sidecars) only the dropped items reference. A file
 * a kept item still references, or that main already holds (`onMain`), is never removed.
 */
export function orphanedMedia(dropItems, keepItems, onMain = () => false) {
  const mediaOf = (item) => referencedMedia(item).flatMap((m) => [m, ...(m.toLowerCase().endsWith('.png') ? [cardSidecarPath(m)] : [])]);
  const kept = new Set(keepItems.flatMap(mediaOf));
  return [...new Set(dropItems.flatMap(mediaOf))].filter((m) => !kept.has(m) && !onMain(m));
}

export function summaryText(plan) {
  if (plan.drop.length === 0) return '';
  return [
    '## Refused pair(s) dropped so the rest can post',
    '',
    `The judge's final verdict refused ${plan.refusedGroups.length} pair(s); every other pair in this draft cleared the judge and the peer review. The refused files are removed from this PR (nothing is merged by this step) and the cleared ones go to approval on their own, which re-checks every record.`,
    '',
    ...plan.drop.map((f) => `- removed \`${f}\``),
    ...plan.keep.map((f) => `- kept \`${f}\``),
    '',
  ].join('\n');
}

const flag = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

function mainHolds(ref) {
  return (p) => {
    try {
      execFileSync('git', ['cat-file', '-e', `${ref}:${p}`], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  };
}

/** True when `file` is byte-identical to main's copy of repo path `p`. */
function sameAsMain(ref, p, file) {
  try {
    return execFileSync('git', ['show', `${ref}:${p}`], { maxBuffer: 64 * 1024 * 1024 }).equals(readFileSync(file));
  } catch {
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const skip = new Set(['--summary', '--main-ref']);
  const files = args.filter((a, i) => !a.startsWith('--') && !skip.has(args[i - 1]));
  const entries = files.map((f) => ({ path: f, file: path.basename(f), item: JSON.parse(readFileSync(f, 'utf8')) }));
  const plan = planDrop(entries);
  const out = (key, value) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  if (plan.drop.length === 0) {
    console.log('drop-refused-pairs: nothing to split (no cleared pair beside a refused one).');
    out('dropped', 'false');
    return 0;
  }
  const dropSet = new Set(plan.drop);
  const byFile = (set) => entries.filter((e) => set.has(e.file));
  const root = path.resolve(path.dirname(files[0]), '..', '..');
  const ref = flag(args, '--main-ref') ?? 'HEAD';
  const holds = mainHolds(ref);
  const media = orphanedMedia(byFile(dropSet).map((e) => e.item), byFile(new Set(plan.keep)).map((e) => e.item), () => false);
  // Approval only accepts files ADDED or MODIFIED against main. A refused file or picture main already holds would show as
  // deleted (or stay behind as an unreferenced change), so when one differs from main there is no clean split: leave it.
  const tied = [
    ...byFile(dropSet).filter((e) => holds(`social/queue/${e.file}`)).map((e) => `social/queue/${e.file}`),
    ...media.filter((m) => existsSync(path.join(root, m)) && holds(m) && !sameAsMain(ref, m, path.join(root, m))),
  ];
  if (tied.length > 0) {
    console.log(`drop-refused-pairs: not splitting; ${tied.join(', ')} already on main and not removable cleanly (a clean removal is impossible).`);
    out('dropped', 'false');
    return 0;
  }
  for (const e of byFile(dropSet)) unlinkSync(e.path);
  for (const m of media) if (existsSync(path.join(root, m)) && !holds(m)) unlinkSync(path.join(root, m));
  const summary = summaryText(plan);
  const summaryFile = flag(args, '--summary');
  if (summaryFile) writeFileSync(summaryFile, summary);
  console.log(summary);
  out('dropped', 'true');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMain(main, { name: 'drop-refused-pairs' });
}
