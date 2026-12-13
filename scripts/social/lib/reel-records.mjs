// The one place that reads what the reel lane wrote (docs/social/reels.md): the
// queue, social/posted and social/failed. Measuring, the weekly summary and the
// alarm all start here, so a change of the record format is a change of this
// file only. Read-only: records in those folders are append-only, and nothing
// here or behind it ever changes or deletes one.
//
// It does not count on file names or on one file per try: records are grouped by
// piece and platform, whatever number of files there is.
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
 *  published: one per piece and platform that is live: `{ ...piece, platform, postId, url, postedAt }`.
 *  troubles:  one per piece and platform that is not live and was tried or given up:
 *             `{ ...piece, platform, tries, at, reason }`. `tries` is 0 for a piece that was never sent.
 *  waiting:   approved pieces still in the queue: `{ ...piece, targets, approvedAt }`.
 * Throws when a folder cannot be read, so that a caller never takes that for "nothing there".
 */
export function readReels(root) {
  const read = (name) => readJsonFiles(path.join(root, 'social', name)).filter(isReelItem);
  const onPlatform = (r) => REEL_TARGETS.includes(r.platform) && typeof r.reelId === 'string';

  const published = new Map();
  for (const r of read('posted').filter(onPlatform)) {
    if (time(r.postedAt) === null) continue;
    const known = published.get(keyOf(r));
    // A correction may add the missing id in a second file; the first time it went out stays the time.
    const first = known && time(known.postedAt) <= time(r.postedAt) ? known : null;
    published.set(keyOf(r), {
      ...piece(r),
      platform: r.platform,
      postId: r.platformPostId ?? known?.postId ?? null,
      url: r.url ?? known?.url ?? null,
      postedAt: first?.postedAt ?? r.postedAt,
    });
  }

  const tries = new Map();
  for (const r of read('failed').filter(onPlatform)) {
    if (published.has(keyOf(r))) continue;
    tries.set(keyOf(r), [...(tries.get(keyOf(r)) ?? []), r]);
  }
  const troubles = [...tries.values()].map((records) => {
    const when = (r) => time(r.lastAttemptAt) ?? time(r.failedAt) ?? 0;
    const newest = records.reduce((a, b) => (when(b) >= when(a) ? b : a));
    return {
      ...piece(newest),
      platform: newest.platform,
      // Each record carries the running count; only without one are the records themselves counted.
      tries: records.some((r) => Number.isInteger(r.attempts)) ? Math.max(...records.map((r) => r.attempts ?? 0)) : records.length,
      at: when(newest) ? new Date(when(newest)).toISOString() : null,
      reason: String(newest.failureReason ?? newest.lastError ?? ''),
    };
  });

  const waiting = read('queue')
    .filter((item) => item.approval && Array.isArray(item.targets))
    .map((item) => ({ ...piece(item), targets: item.targets, approvedAt: item.approval.at ?? null }));
  return { published: [...published.values()], troubles, waiting };
}
