#!/usr/bin/env node
// Puts a finished reel in the store and clears out old ones (docs/social/reels.md).
//
//   node scripts/social/store-reel.mjs add --id <reelId> --video <file.mp4> --poster <file.jpg>
//   node scripts/social/store-reel.mjs prune
//
// `add` checks the file, uploads it as a release asset, copies the poster to the
// library folder, prints the fields for the queue item, and then prunes, so the
// store stays small without a schedule of its own. Needs `gh` with write access
// to this repo. Uploading publishes nothing on any social account, but the file
// is public from then on: the repo is.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { REEL_ID_RE, reelAssetName, reelPosterPath } from './lib/reel-item.mjs';
import { REEL_STATE_DIR } from './lib/reel-ledger.mjs';
import { REEL_RELEASE_TAG, REEL_REPO, expiredAssets, reelUrl, sha256 } from './lib/reel-store.mjs';
import { inspectReel } from './lib/reel-video.mjs';
import { MAX_MEDIA_BYTES } from './tree-approve-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const REPO = ['--repo', REEL_REPO];
/** Series reels waiting for their draft: inert, read by series-drafts.mjs only. */
export const SCHEDULED_DIR = 'social/scheduled';

function ensureRelease(gh) {
  try {
    gh(['release', 'view', REEL_RELEASE_TAG, ...REPO]);
  } catch (err) {
    if (!/not found/i.test(String(err.stderr ?? err.message))) throw err;
    gh(['release', 'create', REEL_RELEASE_TAG, ...REPO, '--prerelease', '--latest=false', '--title', 'Social reels (temporary store)', '--notes', 'Finished videos waiting to be posted. Deleted after 30 days. See docs/social/reels.md.']);
  }
}

/** File names in a folder of a branch; [] only when GitHub says the folder is not there. */
function listOn(gh, ref, folder) {
  try {
    const names = JSON.parse(gh(['api', `repos/${REEL_REPO}/contents/${folder}?ref=${encodeURIComponent(ref)}`])).map((f) => f.name);
    if (names.length >= 1000) throw new Error(`${folder} on ${ref} is too long to list whole`);
    return names;
  } catch (err) {
    const said = String(err.stderr ?? err.message);
    if (/HTTP 404/.test(said) && !/No commit found/.test(said)) return []; // the folder is not there; a ref that is not there is an error
    throw err;
  }
}

/**
 * The piece ids that may still need their video: queued here, on main or on an
 * open PR, or still open in the ledger. Throws when any of those cannot be read,
 * and then nothing is deleted.
 */
export function neededIds({ gh = runGh, root = ROOT } = {}) {
  const prs = JSON.parse(gh(['pr', 'list', ...REPO, '--state', 'open', '--limit', '500', '--json', 'number']));
  if (prs.length >= 500) throw new Error('too many open PRs to look through');
  // Every open PR, whatever its branch is called; this ref also works for one from a fork.
  const branches = ['main', ...prs.map((pr) => `refs/pull/${pr.number}/head`)];
  gh(['api', `repos/${REEL_REPO}/branches/social-ledger`, '--jq', '.name']); // so that a 404 below can only mean "no open reels"
  const here = (folder) => (existsSync(path.join(root, folder)) ? readdirSync(path.join(root, folder)) : []);
  const queued = [...branches.flatMap((ref) => listOn(gh, ref, 'social/queue')), ...here('social/queue')];
  // A series reel whose draft opens later (series-drafts.mjs) is uploaded weeks before: it is needed too.
  const scheduled = [...listOn(gh, 'main', SCHEDULED_DIR), ...here(SCHEDULED_DIR)];
  const open = listOn(gh, 'social-ledger', `social/${REEL_STATE_DIR}`);
  return new Set([...[...queued, ...scheduled].filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')), ...open.map((f) => f.split('--')[0])]);
}

export function prune({ gh = runGh, root = ROOT, now = Date.now(), log = console.log } = {}) {
  const { assets } = JSON.parse(gh(['release', 'view', REEL_RELEASE_TAG, ...REPO, '--json', 'assets']));
  const old = expiredAssets(assets, new Set(), now).length ? expiredAssets(assets, neededIds({ gh, root }), now) : [];
  for (const name of old) gh(['release', 'delete-asset', REEL_RELEASE_TAG, name, ...REPO, '--yes']);
  log(`reel-store: ${assets.length} file(s) in the store, ${old.length} deleted`);
  return old;
}

export async function add({ id, video, poster }, { gh = runGh, root = ROOT, log = console.log } = {}) {
  if (!REEL_ID_RE.test(id)) throw new Error(`"${id}" is not a reel id (lower-case words joined by single hyphens)`);
  const bytes = readFileSync(video);
  const { findings, video: facts } = await inspectReel(video, bytes);
  if (statSync(poster).size > MAX_MEDIA_BYTES) findings.push(`poster is over ${MAX_MEDIA_BYTES} bytes`);
  if (findings.length) throw new Error(`${video} cannot be published:\n  - ${findings.join('\n  - ')}`);
  const item = { reelId: id, video: { sha256: sha256(bytes), ...facts } };
  const named = path.join(mkdtempSync(path.join(tmpdir(), 'reel-upload-')), reelAssetName(item));
  copyFileSync(video, named);
  ensureRelease(gh);
  gh(['release', 'upload', REEL_RELEASE_TAG, named, ...REPO, '--clobber']); // same name = same hash, so nothing else can be overwritten
  const posterFile = path.join(root, 'apps', 'web', 'public', reelPosterPath(id));
  mkdirSync(path.dirname(posterFile), { recursive: true });
  copyFileSync(poster, posterFile);
  log(`reel-store: uploaded ${reelUrl(item)}`);
  log(JSON.stringify({ mediaKind: 'reel', reelId: id, media: [reelPosterPath(id)], video: item.video }, null, 2));
  prune({ gh, root, log });
  return item;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const flag = (name) => rest[rest.indexOf(`--${name}`) + 1];
  if (mode === 'prune') prune();
  else if (mode === 'add' && ['id', 'video', 'poster'].every((f) => rest.includes(`--${f}`))) await add({ id: flag('id'), video: flag('video'), poster: flag('poster') });
  else throw new Error('usage: store-reel.mjs add --id <reelId> --video <mp4> --poster <jpg> | prune');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(main, { name: 'store-reel' });
