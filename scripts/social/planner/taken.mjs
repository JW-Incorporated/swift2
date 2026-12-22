// What the peer review would call a repeat (lib/peer-review.mjs findDuplicate): a piece that shares one source with a
// post of the last 60 days, with the queue, or with another open draft is held back, whatever lane that other piece is
// from. The planner's own memory knows reels only, so on 2026-12-20 it made a site cut with a story a waiting swipe
// post already had (#7916): a day's film for a draft that could never be cleared. The rule itself is not copied here:
// its window and its reading of a piece's sources are imported, and the planner only asks before it makes a film.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listOpenDraftPrs, readPrQueueItems } from '../lib/draft-prs.mjs';
import { DUPLICATE_LOOKBACK_DAYS, sourceIds } from '../lib/peer-review.mjs';
import { readItems, runGh } from '../lib/piece-memory.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DAY_MS = 86_400_000;

/**
 * `{ sourceId: where }` for every source that is taken. `posted` are records of social/posted, `queued` the items of
 * social/queue, `drafts` `{ ref, data }` of the open draft PRs. A record without a readable `postedAt` counts: when in
 * doubt a story is left alone.
 */
export function takenSources({ posted = [], queued = [], drafts = [], now }) {
  const since = now - DUPLICATE_LOOKBACK_DAYS * DAY_MS;
  const taken = {};
  const take = (item, where) => { for (const id of sourceIds(item)) taken[id] ??= where; };
  for (const record of posted) if (!(Date.parse(record?.postedAt ?? '') < since)) take(record, `a post of ${String(record?.postedAt ?? 'an unknown day').slice(0, 10)}`);
  for (const item of queued) take(item, 'a piece in the queue');
  for (const { ref, data } of drafts) if (data) take(data, `the open draft ${String(ref).split(' ').slice(0, 2).join(' ')}`);
  return taken;
}

/** The same, from the checkout and GitHub. Throws when either cannot be read; `takenOrNone` is for who must go on. */
export function readTaken({ root = ROOT, repo = process.env.GITHUB_REPOSITORY, gh = runGh, now = Date.now() } = {}) {
  const dir = path.resolve(root);
  if (!existsSync(path.join(dir, 'social', 'posted'))) throw new Error('social/posted is missing');
  const { queue, posted } = readItems(dir);
  const name = repo || JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
  const drafts = listOpenDraftPrs(gh).flatMap((pr) => readPrQueueItems(gh, name, pr));
  return takenSources({ posted: posted.map(({ data }) => data), queued: queue.map(({ data }) => data), drafts, now });
}

/**
 * Never stops the planner: the peer review still holds a repeat back, so without this list a day's film is at risk
 * and nothing else. Says so in the log.
 */
export function takenOrNone(read = readTaken, warn = console.warn) {
  try {
    return read();
  } catch (err) {
    warn(`::warning::reel planner: what other pieces already use could not be read (${err.message}); a film may be made that the peer review holds back as a repeat`);
    return {};
  }
}

/** The first of `ids` that is taken, as `{ id, where }`, or null. */
export function takenAmong(ids, taken = {}) {
  const id = ids.find((one) => Object.hasOwn(taken, one));
  return id ? { id, where: taken[id] } : null;
}
