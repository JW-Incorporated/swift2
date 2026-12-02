#!/usr/bin/env node
// Renders library videos for social (issue #7318 slice 2, docs/decisions.md
// 2026-12-02): a short, silent, vertical screen capture of one moment's sheet
// on the live site. Our own render only — nothing is downloaded, nothing is
// played, no audio track. Posts nothing; it only adds library assets:
//
//   apps/web/public/social/library/video/<videoId>.mp4   (Git LFS)
//   apps/web/public/social/library/video/<videoId>.jpg   (poster, 1080x1350)
//   social/library/videos.json                            (the index entry)
//
//   node scripts/social/render-site-video.mjs --items <id>[,<id>...]
//   node scripts/social/render-site-video.mjs --newest 3
//
//   --items <ids>     site item ids (the value after ?item=), comma-separated
//   --newest <n>      when --items is empty: the first n moments of the latest
//                     social/inbox/new-on-site-*.json that have no video yet
//   --out-dir <dir>   default apps/web/public/social/library/video; any other
//                     directory is a trial render and leaves the index alone
//   --base-url <url>  default https://www.longlivets.com
//   --force           re-render an item that already has a video at this version
//
// Needs Playwright's chromium plus ffmpeg and ffprobe on PATH.
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageMeta } from '../content-engine/checkers/image-liveness.mjs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { openSitePage } from './capture-screens.mjs';
import { resolveTarget, VIEWPORTS } from './lib/capture-targets.mjs';
import { captureItemFrames, encodeFrames, frameFile, graySample, probeFile, writePoster } from './lib/video-capture.mjs';
import { VIDEO_BOUNDS, VIDEO_LIBRARY_RELATIVE } from './lib/video-library.mjs';
import {
  DEFAULT_BASE_URL, LIBRARY_VIDEO_DIR, SHEET_CHROME_SELECTORS, buildEntry, hasCurrentVideo, isBlankFrame, mp4Layout, parseItemIds,
  pickNewest, upsertEntry, validatePoster, validateProbe, videoIdFor,
} from './lib/video-render.mjs';
import { latestFeedFile } from './new-on-site.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Tried in order until the file fits VIDEO_BOUNDS.maxBytes; the last result is validated either way. */
const CRF_LADDER = [20, 26, 32];

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[argv[i].slice(2)] = true;
    else out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}

/** The ids one run renders: the explicit list, else the scheduled pick from the latest new-on-site feed. */
export async function resolveItemIds(args, videos, root = ROOT) {
  const explicit = parseItemIds(args.items === true ? '' : args.items);
  if (explicit.length || args.newest === undefined) return explicit;
  const cap = Number(args.newest);
  if (!Number.isInteger(cap) || cap < 1 || cap > 10) throw new Error(`--newest must be a whole number from 1 to 10, got ${JSON.stringify(args.newest)}`);
  const inbox = path.join(root, 'social', 'inbox');
  const latest = latestFeedFile(await readdir(inbox).catch(() => []));
  if (!latest) return [];
  return pickNewest(JSON.parse(await readFile(path.join(inbox, latest), 'utf8')).moments, videos, cap);
}

async function renderOne(browser, itemId, { baseUrl, outDir }) {
  const videoId = videoIdFor(itemId);
  const work = await mkdtemp(path.join(os.tmpdir(), 'site-video-'));
  let page;
  try {
    page = await openSitePage(browser, { baseUrl, target: resolveTarget({ item: itemId }), viewport: VIEWPORTS.reel, hide: SHEET_CHROME_SELECTORS }).catch((err) => {
      throw new Error(`no item sheet opened at ${baseUrl}/?item=${itemId} (${String(err.message).split('\n')[0]})`);
    });
    const { title, frames } = await captureItemFrames(page, work);
    for (const i of [0, Math.floor(frames / 2), frames - 1]) {
      if (isBlankFrame(await graySample(frameFile(work, i)))) throw new Error(`frame ${i + 1} of ${frames} is blank — the page had not painted`);
    }

    const mp4 = path.join(work, `${videoId}.mp4`);
    let bytes = 0;
    for (const crf of CRF_LADDER) {
      await encodeFrames(work, mp4, crf);
      bytes = (await stat(mp4)).size;
      if (bytes <= VIDEO_BOUNDS.maxBytes) break;
    }
    const data = await readFile(mp4);
    const probe = await probeFile(mp4);
    const outOfBounds = validateProbe(probe, { bytes, layout: mp4Layout(data) });
    if (outOfBounds.length) throw new Error(`rendered video is outside the bounds: ${outOfBounds.join('; ')}`);

    const jpg = path.join(work, `${videoId}.jpg`);
    await writePoster(frameFile(work, 0), jpg);
    const posterData = await readFile(jpg);
    const poster = { ...imageMeta(posterData), bytes: posterData.length };
    const badPoster = validatePoster(poster);
    if (badPoster.length) throw new Error(`poster is unusable: ${badPoster.join('; ')}`);

    const entry = buildEntry({ itemId, title, probe, bytes, sha256: createHash('sha256').update(data).digest('hex'), poster, renderedAt: new Date().toISOString() });
    await mkdir(outDir, { recursive: true });
    await copyFile(mp4, path.join(outDir, `${videoId}.mp4`));
    await copyFile(jpg, path.join(outDir, `${videoId}.jpg`));
    return entry;
  } finally {
    await page?.context().close().catch(() => {});
    await rm(work, { recursive: true, force: true });
  }
}

/** Renders every id; returns `{ rendered, skipped, failed }`. `render` is injectable for tests. */
export async function run({ ids, indexFile, outDir, baseUrl, force = false, toLibrary = true, render, log = console.log }) {
  const index = JSON.parse(await readFile(indexFile, 'utf8'));
  const result = { rendered: [], skipped: [], failed: [] };
  for (const itemId of ids) {
    if (!force && hasCurrentVideo(index.videos, itemId)) {
      log(`${itemId}: already in the library at this renderer version — skipped (use --force to re-render)`);
      result.skipped.push(itemId);
      continue;
    }
    try {
      const entry = await render(itemId, { baseUrl, outDir });
      if (toLibrary) {
        index.videos = upsertEntry(index.videos, entry);
        await writeFile(indexFile, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
      }
      log(`${itemId}: rendered ${entry.id} — ${entry.width}x${entry.height}, ${entry.durationSec} s, ${entry.bytes} bytes`);
      result.rendered.push(entry.id);
    } catch (err) {
      log(`${process.env.GITHUB_ACTIONS ? '::error::' : ''}${itemId}: ${err.message}`);
      result.failed.push(itemId);
    }
  }
  return result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const indexFile = path.join(ROOT, VIDEO_LIBRARY_RELATIVE);
  const libraryDir = path.join(ROOT, LIBRARY_VIDEO_DIR);
  const outDir = typeof args['out-dir'] === 'string' ? path.resolve(args['out-dir']) : libraryDir;
  const baseUrl = new URL(typeof args['base-url'] === 'string' ? args['base-url'] : DEFAULT_BASE_URL).origin;
  const ids = await resolveItemIds(args, JSON.parse(await readFile(indexFile, 'utf8')).videos);
  if (!ids.length) {
    console.log(args.newest === undefined ? 'No item ids given. Pass --items <id>[,<id>...] or --newest <n>.' : 'No new site moment is missing a library video; nothing to render.');
    return args.newest === undefined ? 1 : 0;
  }
  const toLibrary = outDir === libraryDir;
  if (!toLibrary) console.log(`Trial render into ${outDir}: ${VIDEO_LIBRARY_RELATIVE} is left alone.`);
  const browser = await chromium.launch();
  try {
    const result = await run({ ids, indexFile, outDir, baseUrl, force: args.force === true, toLibrary, render: (itemId, options) => renderOne(browser, itemId, options) });
    console.log(`render-site-video: ${result.rendered.length} rendered, ${result.skipped.length} skipped, ${result.failed.length} failed`);
    return result.failed.length ? 1 : 0;
  } finally {
    await browser.close();
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'render-site-video' });
