// The reel lane of the poster (docs/social/reels.md). post-queue.mjs hands it
// the APPROVED reels after the photo work of the run; photos never pass here.
//
// The key is piece + platform. Every outcome is one file named after both:
//   social/posted/<piece>--<platform>.json                 live
//   social/failed/<piece>--<platform>.json  state retrying a definite failure, tries left
//                                           state unclear  may be live: never sent again blindly
//                                           state failed   final
// Outcomes are NOT kept in the queue file: the state PR can bring back an older
// copy of that, and the ledger branch only carries posted/ and failed/. Each file
// is written before the next platform is tried, and `unclear` is written BEFORE
// the publish call, so a killed run leaves a question to settle, not a hole.
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hoursOverdue, sanitizeLastError, utcDateOnly, withFailureMetadata } from './queue.mjs';
import { REEL_TARGETS, compareReels, isReelItem, reelDeadline, reelRecordName } from './reel-item.mjs';
import { downloadReel, withReelFile } from './reel-store.mjs';
import { OUTCOME } from './run-report.mjs';
import { scrub } from './reply-sources.mjs';

export const REEL_MAX_ATTEMPTS = 3;
export const REEL_HARD_DAILY_MAX = 2; // strategy-params can ask for 1 or 2, never more
export const SETTLE_AFTER_MINUTES = 10;
export const GIVE_UP_SETTLING_HOURS = 48;
/** One TikTok post can take 20 minutes. It gets a run without the others, so it never delays them or their records. */
const SLOW = 'tiktok';

const freezeUnread = async () => {
  throw new Error('nobody gave the lane a way to read it');
};

const HOUR_MS = 60 * 60 * 1000;
/** What a failed record adds to the item; gone again when the piece turns out to be live. */
const FAILURE_FIELDS = ['state', 'handle', 'platform', 'failedAt', 'lastError', 'lastAttemptAt', 'failureReason', 'attempts'];
const without = (item, keys) => Object.fromEntries(Object.entries(item).filter(([k]) => !keys.includes(k)));

/** Both switches, exactly as the owner set them. */
export const reelsEnabled = (env, params) => env.SOCIAL_VIDEO_ENABLED === 'true' && params.media.allowedKinds.includes('reel');
export const reelDailyCap = (params) => Math.min(Math.max(0, params.reels.maxPerPlatformPerDay), REEL_HARD_DAILY_MAX);

const RECORD_RE = new RegExp(`--(${REEL_TARGETS.join('|')})\\.json$`);

/** The reel records of one ledger folder. An unreadable folder throws while a reel is queued: no ledger, no reel. */
async function readRecords(dir, required) {
  const out = new Map();
  const files = await readdir(dir).catch((err) => {
    if (required) throw err;
    return [];
  });
  for (const file of files.filter((f) => RECORD_RE.test(f))) {
    const data = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
    if (isReelItem(data)) out.set(file, data);
  }
  return out;
}

/**
 * Runs the lane once. `queued` = `[{ full, data }]`, already approved. At most one
 * piece is sent per run, and none in a run that already posted a photo.
 * Pushes to `outcomes`; a thrown error is one outlet's outcome, never the run's.
 */
export async function runReelLane({ root, queued, now = new Date(), env = process.env, params, outcomes, adapters, isFrozen = freezeUnread, photoPosted = false, sleep, log = console.log }) {
  const dirs = { posted: path.join(root, 'social', 'posted'), failed: path.join(root, 'social', 'failed') };
  const posted = await readRecords(dirs.posted, queued.length > 0);
  const failed = await readRecords(dirs.failed, queued.length > 0);
  const write = (dir, file, data) => writeFile(path.join(dirs[dir], file), JSON.stringify(data, null, 2) + '\n');
  const clean = (err) => scrub(scrub(err?.message ?? err, env.IG_ACCESS_TOKEN), env.ZERNIO_API_KEY);
  const report = (kind, item, platform, rest) => outcomes.push({ kind, file: reelRecordName(item.reelId, platform), platform, ...rest });

  const recordPosted = async (item, platform, result) => {
    const file = reelRecordName(item.reelId, platform);
    // `sources` stays in the record: a withdrawn story must lead to its posts.
    const record = { ...without(item, ['targets']), platform, postedAt: now.toISOString(), platformPostId: result.id ?? null, url: result.url ?? null };
    await write('posted', file, record);
    await rm(path.join(dirs.failed, file), { force: true });
    posted.set(file, record);
    failed.delete(file);
    report(OUTCOME.POSTED, item, platform, { url: record.url ?? '(no address returned)' });
    log(`social-poster: reel ${file} is live -> ${record.url}`);
  };
  const recordFailed = async (item, platform, state, attempts, reason, handle) => {
    const file = reelRecordName(item.reelId, platform);
    const record = { ...withFailureMetadata({ ...without(item, ['targets']), attempts, failureReason: reason }, { now, error: reason }), platform, state, lastAttemptAt: now.toISOString(), ...(handle ? { handle } : {}) };
    await write('failed', file, record);
    failed.set(file, record);
  };
  const fail = async (item, platform, attempts, reason) => {
    await recordFailed(item, platform, 'failed', attempts, reason);
    report(OUTCOME.FAILED, item, platform, { attempts, error: reason });
  };

  const settleOne = async (file, record) => {
    const { platform, handle, attempts } = record;
    const age = (now.getTime() - Date.parse(record.lastAttemptAt)) / HOUR_MS;
    if (age * 60 < SETTLE_AFTER_MINUTES) return;
    const source = queued.find((q) => q.data.reelId === record.reelId)?.data;
    const item = without(record, FAILURE_FIELDS);
    const ctx = { item, env, sleep, log };
    const missing = await adapters[platform].missing(env);
    const look = missing.length ? { state: 'unknown', reason: `missing ${missing.join(', ')}` } : await adapters[platform].settle(ctx, handle);
    if (look.state === 'live') await recordPosted(item, platform, look);
    else if (look.state === 'absent' && source && attempts < REEL_MAX_ATTEMPTS) {
      // One more try, and that one is the last.
      await recordFailed(item, platform, 'retrying', REEL_MAX_ATTEMPTS - 1, 'an unclear try turned out not to be live');
      log(`social-poster: reel ${file} is not live on ${platform}; it gets one more try.`);
    } else if (look.state === 'absent') await fail(item, platform, attempts, 'the last try turned out not to be live, and no try is left');
    else if (age >= GIVE_UP_SETTLING_HOURS) await fail(item, platform, attempts, `it could not be found out in ${GIVE_UP_SETTLING_HOURS} h whether this is live (${clean(look.reason)}). It will not be sent again; check the account by hand`);
    else report(OUTCOME.SKIPPED, item, platform, { error: `held: it may be live on ${platform} and that could not be settled (${clean(look.reason)}). It is not sent again`, overdueHours: age });
  };
  const settle = async (wanted) => {
    for (const [file, record] of [...failed]) if (record.state === 'unclear' && wanted(record.platform)) await settleOne(file, record);
  };

  // 1. Settle what an earlier run left unclear. Publishes nothing; runs with the switches off too.
  await settle((platform) => platform !== SLOW);

  // 2. The queue, in order: news, dated, the rest.
  const today = utcDateOnly(now);
  const cap = reelDailyCap(params);
  const usedToday = (platform, reelId) =>
    [...posted.values(), ...failed.values()].filter(
      (r) => r.platform === platform && r.reelId !== reelId && (r.postedAt ? utcDateOnly(r.postedAt) : r.state === 'unclear' ? utcDateOnly(r.lastAttemptAt) : null) === today,
    ).length;
  let sent = false;

  for (const { full, data: item } of [...queued].sort((a, b) => compareReels(a.data, b.data))) {
    const recordOf = (platform) => failed.get(reelRecordName(item.reelId, platform));
    const isOpen = (platform) => !posted.has(reelRecordName(item.reelId, platform)) && !['unclear', 'failed'].includes(recordOf(platform)?.state);
    const finishIfDone = async () => {
      // An unclear outlet may still need the piece for its one retry.
      if (!item.targets.some((t) => isOpen(t) || recordOf(t)?.state === 'unclear')) await rm(full, { force: true });
    };
    const open = item.targets.filter(isOpen);
    const overdueHours = hoursOverdue(item, now);

    if (now.getTime() >= reelDeadline(item)) {
      for (const platform of open) await fail(item, platform, recordOf(platform)?.attempts ?? 0, `stale: a "${item.timing}" piece may not go out after ${new Date(reelDeadline(item)).toISOString()}, so it was retired unposted`);
      await rm(full, { force: true });
      continue;
    }
    if (!open.length) {
      await finishIfDone();
      continue;
    }
    if (Date.parse(item.scheduledAt) > now.getTime()) continue;
    if (!reelsEnabled(env, params)) {
      for (const platform of open) report(OUTCOME.SKIPPED, item, platform, { error: 'reels are switched off (SOCIAL_VIDEO_ENABLED and media.allowedKinds in social/strategy-params.json must both allow them). Left in the queue.', overdueHours });
      continue;
    }
    if (sent || photoPosted) {
      log(`social-poster: reel ${item.reelId} waits for a later run (one post per run).`);
      continue;
    }

    let ready = [];
    for (const platform of open) {
      const missing = await adapters[platform].missing(env);
      if (missing.length) report(OUTCOME.SKIPPED, item, platform, { error: `${platform} is not set up (missing ${missing.join(', ')}). The other outlets go on.`, overdueHours });
      else if (usedToday(platform, item.reelId) >= cap) log(`social-poster: reel ${item.reelId} waits: ${platform} has had its ${cap} reel(s) today.`);
      else ready.push(platform);
    }
    if (!ready.length) continue;
    const others = ready.filter((p) => p !== SLOW);
    if (others.length && ready.length > others.length) {
      // Fewest tries first, so a failing outlet cannot keep TikTok waiting. A tie goes to the others.
      const tries = (p) => recordOf(p)?.attempts ?? 0;
      ready = Math.min(...others.map(tries)) <= tries(SLOW) ? others : [SLOW];
      log(`social-poster: reel ${item.reelId} goes to ${ready.join(' and ')} in this run; the rest follows in a later one.`);
    }

    let bytes;
    try {
      bytes = await downloadReel(item);
    } catch (err) {
      for (const platform of open) {
        if (err.code === 'CHANGED') await fail(item, platform, recordOf(platform)?.attempts ?? 0, `refused: ${err.message}. Nothing was sent`);
        else report(OUTCOME.WAITING, item, platform, { error: err.message, overdueHours });
      }
      await finishIfDone();
      continue;
    }

    sent = true;
    await withReelFile(bytes, async (file) => {
      for (const platform of ready) {
        const adapter = adapters[platform];
        const before = recordOf(platform);
        const ctx = { item, bytes, file, env, sleep, log, isFrozen, previous: before?.handle };
        const attempts = (before?.attempts ?? 0) + 1;
        let handle = null;
        let result = null;
        try {
          // A lost run leaves no record at all, so the outlet itself is asked first.
          const already = await adapter.find(ctx);
          if (already.state === 'live') {
            log(`social-poster: reel ${item.reelId} is already on ${platform}; recording it instead of posting.`);
            await recordPosted(item, platform, already);
            continue;
          }
          const prepared = await adapter.prepare(ctx);
          const frozen = await isFrozen().catch((err) => `unknown (${clean(err)})`);
          if (frozen) throw Object.assign(new Error(frozen === true ? 'SOCIAL_FREEZE is set' : `SOCIAL_FREEZE is ${frozen}`), { code: 'FROZEN' });
          await recordFailed(item, platform, 'unclear', attempts, 'the run stopped during the publish call; the reel may be live', prepared);
          handle = prepared;
          result = await adapter.publish(ctx, handle);
          await recordPosted(item, platform, result);
        } catch (err) {
          const reason = clean(err);
          if (err.code === 'FROZEN' && !err.ambiguous) {
            // Not a failure of the piece: no try is spent, and the record is what it was.
            const name = reelRecordName(item.reelId, platform);
            if (before) {
              await write('failed', name, before);
              failed.set(name, before);
            } else {
              await rm(path.join(dirs.failed, name), { force: true });
              failed.delete(name);
            }
            report(OUTCOME.SKIPPED, item, platform, { error: `not posted: ${reason}`, overdueHours });
            break;
          }
          if (handle && (result || err.ambiguous)) {
            // Live, or perhaps live: the unclear record stays and a later run settles it.
            const id = err.postId ?? result?.id;
            await recordFailed(item, platform, 'unclear', attempts, reason, { ...handle, ...(id ? { postId: id } : {}) }).catch(() => {});
            report(OUTCOME.FAILED, item, platform, { attempts, unclear: true, error: `UNCLEAR, the reel may be live, and it is not sent again until that is settled: ${reason}` });
          } else if (attempts >= REEL_MAX_ATTEMPTS) await fail(item, platform, attempts, `failed ${attempts} time(s): ${reason}`);
          else {
            await recordFailed(item, platform, 'retrying', attempts, reason, err.nextHandle ?? before?.handle);
            report(OUTCOME.RETRYING, item, platform, { attempts, error: sanitizeLastError(reason) });
          }
        }
      }
    });
    await finishIfDone();
  }

  // Looking TikTok up can take minutes as well, so only when this run sent nothing.
  if (!sent) await settle((platform) => platform === SLOW);
}
