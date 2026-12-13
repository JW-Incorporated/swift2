// Where a finished reel lives: an asset of ONE GitHub release of this repo
// (tag `social-reels`), never git and never Git LFS, because an LFS object can
// not be deleted again. Why, limits and cost: docs/decisions.md 2026-12-13.
//
// The address is derived from the piece id and the signed hash, never read from
// the item, and the bytes are hashed on every read. So whoever replaces the
// asset gets a refusal, not a post.
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { VIDEO_BOUNDS } from './video-library.mjs';
import { reelAssetName } from './reel-item.mjs';

export const REEL_REPO = 'JW-Incorporated/swift2';
export const REEL_RELEASE_TAG = 'social-reels';
/** An asset is deleted this long after its upload. No piece waits longer than 14 days to be posted. */
export const REEL_KEEP_DAYS = 30;

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const reelUrl = (item) => `https://github.com/${REEL_REPO}/releases/download/${REEL_RELEASE_TAG}/${reelAssetName(item)}`;

function refuse(code, message) {
  return Object.assign(new Error(message), { code });
}

/**
 * The reel's bytes, proven to be the approved ones. Throws with `code`
 * UNAVAILABLE (try again later) or CHANGED (these are not the approved bytes).
 */
export async function downloadReel(item, options) {
  // A cut-off or half-replaced answer also looks like another file, and CHANGED is final: look twice.
  return downloadOnce(item, options).catch((err) => {
    if (err.code !== 'CHANGED') throw err;
    return downloadOnce(item, options);
  });
}

/** Where GitHub really serves the asset: the release address only redirects, and Meta does not say it follows one. Valid for minutes. */
export async function reelDirectUrl(item) {
  const res = await fetch(reelUrl(item), { method: 'HEAD', redirect: 'manual', signal: globalThis.AbortSignal.timeout(30_000) });
  const to = res.headers.get('location');
  if (!to || new URL(to).protocol !== 'https:' || !new URL(to).hostname.endsWith('.githubusercontent.com')) throw new Error(`GitHub gave no address for ${reelUrl(item)} (HTTP ${res.status})`);
  return to;
}

async function downloadOnce(item, { timeoutMs = 120_000 } = {}) {
  const url = reelUrl(item);
  let bytes;
  try {
    const res = await fetch(url, { signal: globalThis.AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (Number(res.headers.get('content-length')) > VIDEO_BOUNDS.maxBytes) throw refuse('CHANGED', `${url} is over the ${VIDEO_BOUNDS.maxBytes}-byte cap`);
    bytes = Buffer.from(await res.arrayBuffer());
  } catch (err) {
    if (err.code === 'CHANGED') throw err;
    throw refuse('UNAVAILABLE', `the video could not be downloaded from ${url}: ${err.message ?? err}`);
  }
  if (bytes.length !== item.video.bytes || sha256(bytes) !== item.video.sha256) {
    throw refuse('CHANGED', `the file at ${url} is not the approved video (${bytes.length} bytes, its hash differs from video.sha256)`);
  }
  return bytes;
}

/** Runs `fn(path)` with the bytes written to a temporary .mp4. */
export async function withReelFile(bytes, fn) {
  const dir = await mkdtemp(path.join(tmpdir(), 'reel-file-'));
  try {
    const file = path.join(dir, 'reel.mp4');
    await writeFile(file, bytes);
    return await fn(file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Names of the assets to delete: our own, older than REEL_KEEP_DAYS, of no piece in `neededIds`. An unreadable name or date is kept. */
export function expiredAssets(assets, neededIds, now = Date.now()) {
  const cutoff = now - REEL_KEEP_DAYS * 24 * 60 * 60 * 1000;
  return (assets ?? []).filter((a) => {
    const id = /^(.+)-[0-9a-f]{12}\.mp4$/.exec(a?.name ?? '')?.[1];
    return id && !neededIds.has(id) && Date.parse(a.createdAt) < cutoff;
  }).map((a) => a.name);
}
