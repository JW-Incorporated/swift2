// What the peer review would call a repeat (lib/peer-review.mjs findDuplicate): a piece that shares one source with a
// post of the last 60 days, with the queue, or with another open draft is held back, whatever lane that other piece is
// from. The planner's own memory knows reels only, so on 2026-12-20 it made a site cut with a story a waiting swipe
// post already had (#7916): a day's film for a draft that could never be cleared.
//
// Nothing of the rule is kept here. The pool is the review's own (peerContext in judge-drafts.mjs, fed by otherDrafts
// in judge-target.mjs), and its window and its reading of a piece's sources are imported. So what the review leaves
// out of its pool, the planner stops avoiding in the same change: a draft that can no longer post, for one.
//
//   node scripts/social/planner/taken.mjs --memory <file>   adds the list to the file due.mjs left, for make.mjs
// A step of its own in social-reel-planner.yml, after the install: the review's readers are too many files for
// due.mjs, which has to answer before anything is installed. It never fails the run (takenOrNone).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { peerContext } from '../judge-drafts.mjs';
import { otherDrafts } from '../judge-target.mjs';
import { DUPLICATE_LOOKBACK_DAYS, sourceIds } from '../lib/peer-review.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DAY_MS = 86_400_000;

/**
 * `{ sourceId: where }` for every source that is taken, from the review's pool: `posted` are records of social/posted,
 * `queued` `{ name, item }` of the queue and of the open drafts. A record without a readable `postedAt` counts: when in
 * doubt a story is left alone.
 */
export function takenSources({ posted = [], queued = [], now }) {
  const since = now - DUPLICATE_LOOKBACK_DAYS * DAY_MS;
  const taken = {};
  const take = (item, where) => { for (const id of sourceIds(item)) taken[id] ??= where; };
  for (const record of posted) if (!(Date.parse(record?.postedAt ?? '') < since)) take(record, `a post of ${String(record?.postedAt ?? 'an unknown day').slice(0, 10)}`);
  for (const { name, item } of queued) if (item) take(item, `the waiting piece ${name}`);
  return taken;
}

/**
 * The same, from the checkout and GitHub, through the review's own readers. No draft is the planner's own, so every
 * open draft is "another" one (`pr: 0`). Throws when either cannot be read; `takenOrNone` is for who must go on.
 */
export function readTaken({ root = ROOT, repo = process.env.GITHUB_REPOSITORY, now = Date.now(), pool = peerContext, drafts = otherDrafts, ghApi } = {}) {
  if (!repo) throw new Error('no repository is named (GITHUB_REPOSITORY)');
  const others = drafts({ repo, pr: 0, ...(ghApi ? { ghApi } : {}) });
  return takenSources({ ...pool({ root: path.resolve(root), others, now }), now });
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

/** Adds `taken` to the memory file. `{ count }`; a file that cannot be read or written throws, the list itself never does. */
export function addTaken(file, { read = readTaken, warn = console.warn } = {}) {
  const memory = JSON.parse(readFileSync(file, 'utf8'));
  const taken = takenOrNone(read, warn);
  writeFileSync(file, JSON.stringify({ ...memory, taken }));
  return { count: Object.keys(taken).length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { memory: { type: 'string' } } });
  if (!values.memory) throw new Error('--memory <file> is required');
  try {
    const { count } = addTaken(values.memory);
    console.log(`${count} sources are shown by other pieces already and are left alone.`);
  } catch (err) {
    // The plan goes on without the list; a memory file that is really gone stops make.mjs with its own words.
    console.warn(`::warning::reel planner: the list of what other pieces show was not added (${err.message})`);
  }
}
