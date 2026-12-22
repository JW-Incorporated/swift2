#!/usr/bin/env node
// Opens the draft of each "Blank Spaces" series reel on time, without a person (docs/social/blank-spaces-series.md).
// Approves nothing, merges nothing, posts nothing: the draft PR it prepares goes through the judge and the owner's
// own tick like one opened by hand.
//
//   node scripts/social/series-drafts.mjs stage --item <item.json> --video <file.mp4> --poster <file.jpg>
//       By a person, once per reel: checks the film, puts it into the store (public from then on) and writes
//       social/scheduled/<id>.json and <id>.jpg, which are committed to main through a normal PR. Inert there.
//   node scripts/social/series-drafts.mjs due        which drafts open now (social-series-drafts.yml)
//   node scripts/social/series-drafts.mjs put --id <id>
//       Copies one into social/queue/ and the library, for check-drafts, rehearse-reel and the PR.
//
// Only a film whose sha256 the series lists (lib/blank-spaces-series.mjs, lib/owner-only-reels.mjs), and that
// is not retired, is ever opened. Nothing runs under SOCIAL_FREEZE.
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { branchOf } from './formats/history.mjs';
import { SERIES_ORDER } from './lib/blank-spaces-series.mjs';
import { OWNER_ONLY_REELS, ownerOnlyReel } from './lib/owner-only-reels.mjs';
import { DRAFT_LABEL } from './lib/draft-prs.mjs';
import { isLfsPointerBuffer, readLfsFile } from './lib/lfs-pointer.mjs';
import { readItems } from './lib/piece-memory.mjs';
import { REEL_ID_RE, isReelItem, reelPosterPath, validateReelItem } from './lib/reel-item.mjs';
import { REEL_REPO } from './lib/reel-store.mjs';
import { SCHEDULED_DIR, add } from './store-reel.mjs';
import { MAX_MEDIA_BYTES } from './tree-approve-gate.mjs';
import { plannedTargets } from './lib/tiktok-rollout.mjs';
import { withYouTube } from './lib/youtube-rollout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOUR_MS = 3_600_000;
/** A draft opens this long before its slot: a day for the owner's tick, and the judge before it. */
export const OPEN_LEAD_HOURS = 30;
/** Later than this after its slot it is not opened: its day is gone, and a person gives it a new one. The run is red until then. */
export const OPEN_LATE_HOURS = 12;

export const isFrozen = (env = process.env) => Boolean(env.SOCIAL_FREEZE) && env.SOCIAL_FREEZE !== 'false' && env.SOCIAL_FREEZE !== '0';
const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const SERIES_IDS = SERIES_ORDER.map(({ id }) => id);

/** Why this item may not become a series draft, or null. Pure: the same answer locally and in CI. */
export function seriesFault(item, file) {
  if (!isReelItem(item)) return 'not a reel';
  if (file !== undefined && file !== `${item.reelId}.json`) return `the file must be named ${item.reelId}.json`;
  if (item.approval !== undefined) return 'it carries an approval; only the approval workflow writes one';
  if (item.critique?.judge !== undefined) return "it carries the judge's record; only the judge writes one";
  const shape = validateReelItem(item, { file: `${item.reelId}.json` });
  if (shape.length) return shape.join(' ');
  const series = ownerOnlyReel(item);
  if (!SERIES_IDS.includes(series)) return 'it is not a reel of the Blank Spaces series';
  if (!(item.reelId === series || item.reelId.startsWith(`${series}-`))) return `its film is the one of ${series}, so its name must begin with it`;
  const { films, retired } = OWNER_ONLY_REELS[series];
  if (Object.values(OWNER_ONLY_REELS).some((reel) => reel.retired.includes(item.video.sha256)) || retired.includes(item.video.sha256)) return 'its film was retired';
  if (!films.includes(item.video.sha256)) return `its film (${item.video.sha256.slice(0, 12)}) is not one the series lists for ${series}`;
  return null;
}

/** Why the poster may not go with it, or null: a real JPEG, small enough for the approval gate. */
export function posterFault(file) {
  if (!existsSync(file)) return `${path.basename(file)} is missing`;
  if (statSync(file).size > MAX_MEDIA_BYTES) return `${path.basename(file)} is over ${MAX_MEDIA_BYTES} bytes`;
  const head = readFileSync(file).subarray(0, 64);
  // A pointer is the job's fault (no `git lfs pull`), not the poster's: say so, it was read as "broken" for 26 hours (#7945).
  if (isLfsPointerBuffer(head)) return `${path.basename(file)} is not a JPEG but its Git LFS pointer: this job has not pulled the posters (git lfs pull)`;
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? null : `${path.basename(file)} is not a JPEG`;
}

/** The waiting series reels, each with its fault. */
export function readScheduled(root) {
  const dir = path.join(root, SCHEDULED_DIR);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  return files.map((file) => {
    let item = null;
    try {
      item = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    } catch {
      return { file, item, fault: 'not JSON' };
    }
    return { file, item, fault: seriesFault(item, file) };
  });
}

/** Every PR there was for this branch, open, merged or closed. Throws when GitHub cannot be read. */
const prsOf = (gh, branch) => {
  const prs = JSON.parse(gh(['pr', 'list', '--repo', process.env.GITHUB_REPOSITORY || REEL_REPO, '--head', branch, '--state', 'all', '--json', 'number,state,labels']));
  if (!Array.isArray(prs)) throw new Error(`GitHub gave no list of PRs for ${branch}`);
  return prs;
};

/**
 * What each waiting reel does now: `due` (open it), `waiting`, `done` (it had a draft, or is queued, posted or
 * failed), `missed` or `broken`. A closed draft is never opened again: a person closed it, or it ran out of time.
 */
export function plan({ root, now = Date.now(), gh = runGh, env = process.env }) {
  if (isFrozen(env)) return { frozen: true, rows: [] };
  const items = readItems(root);
  const known = new Set(Object.values(items).flat().map(({ data }) => data?.reelId).filter(Boolean));
  const rows = readScheduled(root).map(({ file, item, fault }) => {
    const id = item?.reelId ?? file.replace(/\.json$/, '');
    if (fault) return { id, state: 'broken', why: fault };
    const at = Date.parse(item.scheduledAt);
    const opens = new Date(at - OPEN_LEAD_HOURS * HOUR_MS).toISOString();
    if (known.has(id)) return { id, state: 'done', why: 'it is already queued, posted or failed' };
    const prs = prsOf(gh, branchOf(item));
    // Without its label the approval message is never sent, so an open one without it has to be seen.
    const unlabelled = prs.find((p) => p.state === 'OPEN' && !(p.labels ?? []).some((l) => l.name === DRAFT_LABEL));
    if (unlabelled) return { id, state: 'broken', why: `its draft #${unlabelled.number} has no ${DRAFT_LABEL} label; add it` };
    if (prs.length) return { id, state: 'done', why: `it had a draft: ${prs.map((p) => `#${p.number} ${p.state}`).join(', ')}` };
    if (now < at - OPEN_LEAD_HOURS * HOUR_MS) return { id, state: 'waiting', why: `its draft opens at ${opens}` };
    if (now > at + OPEN_LATE_HOURS * HOUR_MS) return { id, state: 'missed', why: `its draft should have opened at ${opens}; give it a new scheduledAt` };
    const poster = posterFault(path.join(root, SCHEDULED_DIR, `${id}.jpg`));
    return poster ? { id, state: 'broken', why: poster } : { id, state: 'due', why: `its slot is ${item.scheduledAt}` };
  });
  return { frozen: false, rows };
}

/**
 * The queue item a waiting reel opens as: its targets follow YouTube's switch (lib/youtube-rollout.mjs, owner 2026-12-22) and
 * TikTok's start by date (lib/tiktok-rollout.mjs), set here so the judge and the stamp see them. A series reel is staged weeks
 * ahead, so for it "planned" means "opened"; a draft already open keeps the targets it was opened with.
 */
export const openedItem = (item, env = process.env) => ({ ...item, targets: plannedTargets(withYouTube(item.targets, env), item.scheduledAt) });

/** Puts one waiting reel into `root`: social/queue/<id>.json and its poster. Returns what the PR needs. */
export function putDraft({ root, id, env = process.env }) {
  if (isFrozen(env)) throw new Error('SOCIAL_FREEZE is set: nothing is opened');
  if (!REEL_ID_RE.test(id ?? '')) throw new Error(`"${id}" is not a reel id`);
  const from = path.join(root, SCHEDULED_DIR, `${id}.json`);
  const item = openedItem(JSON.parse(readFileSync(from, 'utf8')), env);
  const fault = seriesFault(item, `${id}.json`) ?? posterFault(path.join(root, SCHEDULED_DIR, `${id}.jpg`));
  if (fault) throw new Error(`${id}: ${fault}`);
  const queueFile = path.posix.join('social', 'queue', `${id}.json`);
  const posterFile = path.posix.join('apps', 'web', 'public', reelPosterPath(id));
  if (existsSync(path.join(root, queueFile))) throw new Error(`${queueFile} is already there`);
  mkdirSync(path.dirname(path.join(root, queueFile)), { recursive: true });
  mkdirSync(path.dirname(path.join(root, posterFile)), { recursive: true });
  writeFileSync(path.join(root, queueFile), `${JSON.stringify(item, null, 2)}\n`);
  copyFileSync(path.join(root, SCHEDULED_DIR, `${id}.jpg`), path.join(root, posterFile));
  const day = item.scheduledAt.slice(0, 10);
  return {
    branch: branchOf(item),
    paths: `${queueFile} ${posterFile}`,
    title: `Tree: reel draft for ${day}, ${item.title ?? id}`.replace(/\s+/g, ' ').trim(),
    body: `TL;DR: the Blank Spaces series reel for ${day}, opened on time by social-series-drafts.yml from social/scheduled/. Its film is one the series lists, so only the owner's own tick approves it. --- ${item.why ?? ''} Nobody merges this by hand: that would kill the draft.`.replace(/\s+/g, ' '),
  };
}

/** By a person: checks the item and its film, puts the film into the store, and writes the waiting files into `root`. */
export async function stage({ root, item: itemFile, video, poster, store = add, check = seriesFault }) {
  const item = JSON.parse(readFileSync(itemFile, 'utf8'));
  const fault = check(item) ?? posterFault(poster);
  if (fault) throw new Error(`${item.reelId ?? itemFile}: ${fault}`);
  const sha = createHash('sha256').update(readFileSync(video)).digest('hex');
  if (sha !== item.video.sha256) throw new Error(`${path.basename(video)} is not the film its item names`);
  // add() also copies the poster into the library; here that copy goes to a folder that is thrown away.
  await store({ id: item.reelId, video, poster }, { root: mkdtempSync(path.join(tmpdir(), 'series-stage-')) });
  const dir = path.join(root, SCHEDULED_DIR);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${item.reelId}.json`), `${JSON.stringify(item, null, 2)}\n`);
  copyFileSync(poster, path.join(dir, `${item.reelId}.jpg`));
  return [`${SCHEDULED_DIR}/${item.reelId}.json`, `${SCHEDULED_DIR}/${item.reelId}.jpg`];
}

/**
 * Why a branch that is already pushed is not exactly this reel's draft, or null. A run that pushed and then died
 * before the PR left it: the next run opens the PR for it only when it holds one commit of ours with the queue item
 * and the poster and nothing else. `compare` is GitHub's main...branch, the texts are the files at the branch.
 */
export function branchFault({ id, item, posterSha, compare, queueText, posterText }) {
  const want = [`social/queue/${id}.json`, `apps/web/public${reelPosterPath(id)}`].sort();
  const files = (compare?.files ?? []).map((f) => f.filename).sort();
  if (compare?.ahead_by !== 1) return `its branch is ${compare?.ahead_by} commits ahead of main, not one`;
  if (JSON.stringify(files) !== JSON.stringify(want)) return `its branch changes ${files.join(', ') || 'nothing'}, not only the queue item and the poster`;
  if (compare.commits?.[0]?.commit?.author?.name !== 'github-actions[bot]') return 'its branch has a commit that is not this workflow\'s';
  let queued;
  try {
    queued = JSON.parse(queueText);
  } catch {
    return 'the queue item on its branch is not JSON';
  }
  if (JSON.stringify(queued) !== JSON.stringify(item)) return 'the queue item on its branch is not the scheduled one';
  const oid = /^oid sha256:([0-9a-f]{64})$/m.exec(posterText ?? '')?.[1];
  return oid === posterSha ? null : 'the poster on its branch is not the scheduled one';
}

/** Reads what branchFault needs from GitHub and git, and throws with its answer. */
function sameBranch({ root, id, ref, env = process.env, gh = runGh, git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }) }) {
  if (!REEL_ID_RE.test(id ?? '')) throw new Error(`"${id}" is not a reel id`);
  const item = openedItem(JSON.parse(readFileSync(path.join(root, SCHEDULED_DIR, `${id}.json`), 'utf8')), env);
  const compare = JSON.parse(gh(['api', `repos/${process.env.GITHUB_REPOSITORY || REEL_REPO}/compare/main...${branchOf(item)}`]));
  const posterSha = createHash('sha256').update(readLfsFile(path.join(root, SCHEDULED_DIR, `${id}.jpg`))).digest('hex');
  const show = (file) => { try { return git(['show', `${ref}:${file}`]); } catch { return ''; } };
  const fault = branchFault({ id, item, posterSha, compare, queueText: show(`social/queue/${id}.json`), posterText: show(`apps/web/public${reelPosterPath(id)}`) });
  if (fault) throw new Error(`${id}: ${fault}. Delete the branch, and the next run opens the draft again.`);
  console.log(`series-drafts: ${branchOf(item)} is exactly this draft; its PR is opened.`);
}

/** A step output is one line: a newline in a value could set another output. */
export function output(name, value, { log = console.log, file = process.env.GITHUB_OUTPUT } = {}) {
  if (/[\r\n]/.test(String(value))) throw new Error(`the output ${name} holds a line break`);
  log(`${name}: ${value}`);
  if (file) appendFileSync(file, `${name}=${value}\n`);
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { id: { type: 'string' }, ref: { type: 'string' }, item: { type: 'string' }, video: { type: 'string' }, poster: { type: 'string' } } });
  const [mode] = positionals;
  if (mode === 'due') {
    const { frozen, rows } = plan({ root: ROOT });
    if (frozen) console.log('series-drafts: SOCIAL_FREEZE is set; nothing opens.');
    for (const { id, state, why } of rows) console.log(`- ${id}: ${state}, ${why}`);
    output('ids', JSON.stringify(rows.filter((r) => r.state === 'due').map((r) => r.id)));
    const bad = rows.filter((r) => r.state === 'missed' || r.state === 'broken');
    output('bad', bad.map((r) => r.id).join(' '));
  } else if (mode === 'put' && values.id) {
    for (const [name, value] of Object.entries(putDraft({ root: ROOT, id: values.id }))) output(name, value);
  } else if (mode === 'same' && values.id && values.ref) {
    sameBranch({ root: ROOT, id: values.id, ref: values.ref });
  } else if (mode === 'stage' && values.item && values.video && values.poster) {
    const files = await stage({ root: ROOT, item: path.resolve(values.item), video: path.resolve(values.video), poster: path.resolve(values.poster) });
    console.log(`series-drafts: film stored; commit ${files.join(' and ')} to main through a PR.`);
  } else throw new Error('usage: series-drafts.mjs due | put --id <id> | same --id <id> --ref <ref> | stage --item <json> --video <mp4> --poster <jpg>');
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'series-drafts' });
