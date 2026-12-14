// What happened to each reel on each platform (docs/social/reels.md). One name
// per piece + platform, `<piece>--<platform>.json`, in exactly one of:
//
//   social/posted/      live. Final.
//   social/failed/      given up. Final.
//   social/reel-state/  still open: `retrying` (a definite failure, tries left)
//                       or `unclear` (may be live; never sent again blindly)
//
// posted/ and failed/ go to main through a PR that is refused when it changes or
// removes a record (auto-merge-content.yml, LEDGER INTEGRITY). So both are
// written once, with a flag that fails on an existing file, and only when nothing
// can change any more. Everything that does change is in reel-state/, which lives
// on the social-ledger branch only and never reaches main. That also keeps every
// reader of failed/ right: one record there is one piece given up on one platform.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { withFailureMetadata } from './queue.mjs';
import { REEL_TARGETS, isReelItem, reelRecordName } from './reel-item.mjs';

export const REEL_STATE_DIR = 'reel-state';
const RECORD_RE = new RegExp(`--(${REEL_TARGETS.join('|')})\\.json$`);
const STATE_FIELDS = ['state', 'handle', 'platform', 'attempts', 'lastAttemptAt', 'lastError'];
const without = (item, keys) => Object.fromEntries(Object.entries(item).filter(([k]) => !keys.includes(k)));
/** The queue item inside a record. */
export const pieceOf = (record) => without(record, STATE_FIELDS);

async function readRecords(dir, required, owns) {
  const out = new Map();
  const files = await readdir(dir).catch((err) => {
    if (required || err.code !== 'ENOENT') throw err;
    return [];
  });
  for (const file of files.filter((f) => RECORD_RE.test(f))) {
    const data = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    if (owns(data)) out.set(file, data);
  }
  return out;
}

/** Opens the ledger of one kind of piece. With `required` an unreadable posted/ or failed/ throws: no ledger, no reel. */
export async function openReelLedger({ root, now, required, owns = isReelItem, idOf = (item) => item.reelId }) {
  const dirOf = (name) => path.join(root, 'social', name);
  const posted = await readRecords(dirOf('posted'), required, owns);
  const failed = await readRecords(dirOf('failed'), required, owns);
  const open = await readRecords(dirOf(REEL_STATE_DIR), false, owns);
  const json = (data) => `${JSON.stringify(data, null, 2)}\n`;
  const nameOf = (item, platform) => reelRecordName(idOf(item), platform);

  const forget = async (file) => {
    await rm(path.join(dirOf(REEL_STATE_DIR), file), { force: true });
    open.delete(file);
  };
  // A run can stop between writing the final record and removing the open one. The final one wins.
  for (const file of [...open.keys()]) if (posted.has(file) || failed.has(file)) await forget(file);

  const finish = async (dir, records, file, record) => {
    await writeFile(path.join(dirOf(dir), file), json(record), { flag: 'wx' });
    records.set(file, record);
    await forget(file);
  };
  return {
    posted,
    failed,
    open,
    stateOf: (item, platform) => open.get(nameOf(item, platform)),
    isDone: (item, platform) => posted.has(nameOf(item, platform)) || failed.has(nameOf(item, platform)),
    /** `sources` stays in the record: a withdrawn story must lead to its posts. */
    async recordPosted(item, platform, { id = null, url = null, note }) {
      const record = { ...without(item, ['targets']), platform, postedAt: now.toISOString(), platformPostId: id, url, ...(note ? { note } : {}) };
      await finish('posted', posted, nameOf(item, platform), record);
      return record;
    },
    /** `unconfirmed`: nobody could find out whether it is live. */
    recordFailed: (item, platform, attempts, reason, unconfirmed = false) =>
      finish('failed', failed, nameOf(item, platform), {
        ...withFailureMetadata({ ...without(item, ['targets']), attempts, failureReason: reason }, { now, error: reason }),
        platform,
        lastAttemptAt: now.toISOString(),
        ...(unconfirmed ? { unconfirmed } : {}),
      }),
    /** `state` is retrying or unclear. `handle` is what the outlet needs to find its own upload again. */
    async recordOpen(item, platform, state, { attempts, reason, handle }) {
      await mkdir(dirOf(REEL_STATE_DIR), { recursive: true });
      const record = { ...without(item, ['targets']), platform, state, attempts, lastAttemptAt: now.toISOString(), lastError: reason, ...(handle ? { handle } : {}) };
      await writeFile(path.join(dirOf(REEL_STATE_DIR), nameOf(item, platform)), json(record));
      open.set(nameOf(item, platform), record);
    },
    /** Puts an open record back as it was; `undefined` means there was none. */
    async restore(item, platform, before) {
      if (!before) return forget(nameOf(item, platform));
      await writeFile(path.join(dirOf(REEL_STATE_DIR), nameOf(item, platform)), json(before));
      open.set(nameOf(item, platform), before);
    },
  };
}
