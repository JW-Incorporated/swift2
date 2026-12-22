// The one place that reads what the reel lane wrote (docs/social/reels.md): the
// queue, social/posted and social/failed. Measuring, the weekly summary and the
// alarm all start here, so a change of the record format is a change of this
// file only. Read-only: records in posted/ and failed/ are final, and nothing here
// or behind it ever changes or deletes one.
//
// A piece that is still being retried has no record on main (it is in
// social/reel-state, on the social-ledger branch), so it counts as waiting here.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { REEL_TARGETS, isReelItem } from './reel-item.mjs';
import { formatOf } from './reel-formats.mjs';

const time = (iso) => {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? null : ms;
};

function readJsonFiles(dir) {
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch (err) {
    if (err.code === 'ENOENT') return []; // git keeps no empty folder
    throw err;
  }
  const out = [];
  for (const file of files) {
    try {
      out.push(JSON.parse(readFileSync(path.join(dir, file), 'utf8')));
    } catch {
      // one broken file must not blind the rest
    }
  }
  return out;
}

const piece = (item) => ({
  reelId: item.reelId,
  format: formatOf(item),
  title: typeof item.title === 'string' ? item.title : null,
  campaign: item.campaign ?? null,
  timing: item.timing ?? null,
  scheduledAt: item.scheduledAt ?? null,
  durationSec: item.video?.durationSec ?? null,
});
const keyOf = (r) => `${r.reelId}--${r.platform}`;

/**
 * `{ published, troubles, waiting }`.
 *  published: one per piece and platform that is live: `{ ...piece, platform, postId, url, postedAt, note? }`. `note` is the ledger note, e.g. a YouTube upload Google kept private.
 *  troubles:  one per piece and platform that was given up for good:
 *             `{ ...piece, platform, tries, at, reason }`. `tries` is 0 for a piece that was never sent.
 *  waiting:   approved pieces still in the queue: `{ ...piece, targets, approvedAt }`.
 * Throws when a folder cannot be read, so that a caller never takes that for "nothing there".
 */
export function readReels(root) {
  const read = (name) => readJsonFiles(path.join(root, 'social', name)).filter(isReelItem);
  const onPlatform = (r) => REEL_TARGETS.includes(r.platform) && typeof r.reelId === 'string';

  const published = read('posted')
    .filter((r) => onPlatform(r) && time(r.postedAt) !== null)
    .map((r) => ({ ...piece(r), platform: r.platform, postId: r.platformPostId ?? null, url: r.url ?? null, postedAt: r.postedAt, ...(typeof r.note === 'string' ? { note: r.note } : {}) }));
  const live = new Set(published.map(keyOf));
  const troubles = read('failed')
    .filter((r) => onPlatform(r) && !live.has(keyOf(r)))
    .map((r) => ({ ...piece(r), platform: r.platform, tries: r.attempts ?? 0, at: r.failedAt ?? r.lastAttemptAt ?? null, reason: String(r.failureReason ?? '') }));

  const waiting = read('queue')
    .filter((item) => item.approval && Array.isArray(item.targets))
    .map((item) => ({ ...piece(item), targets: item.targets, approvedAt: item.approval.at ?? null }));
  return { published, troubles, waiting };
}
