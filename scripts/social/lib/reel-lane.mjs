// The reel lane of the poster (docs/social/reels.md). post-queue.mjs hands it
// the APPROVED reels after the photo work of the run; photos never pass here.
//
// The key is piece + platform, and lib/reel-ledger.mjs keeps one record for each.
// A record is written before the next platform is tried, and `unclear` is written
// BEFORE the publish call, so a killed run leaves a question to settle, not a hole.
import { rm } from 'node:fs/promises';
import { hoursOverdue, sanitizeLastError, utcDateOnly } from './queue.mjs';
import { compareReels, isReelItem, reelDeadline, reelRecordName } from './reel-item.mjs';
import { openReelLedger, pieceOf } from './reel-ledger.mjs';
import { downloadReel, withReelFile } from './reel-store.mjs';
import { OUTCOME } from './run-report.mjs';
import { scrub } from './reply-sources.mjs';
import { TIKTOK_EVERY_REEL_FROM, TIKTOK_FIRST_DAY, mayGoToTikTok } from './tiktok-rollout.mjs';

export const REEL_MAX_ATTEMPTS = 3;
export const REEL_HARD_DAILY_MAX = 2; // strategy-params can ask for 1 or 2, never more
export const REEL_HARD_WEEKLY_MAX = 7;
export const SETTLE_AFTER_MINUTES = 10;
export const GIVE_UP_SETTLING_HOURS = 48;
/** No outlet is started later than this after the run began, so that a slow one cannot eat the next run. */
export const START_WITHIN_MINUTES = 15;
/** TikTok can take minutes. It gets a run without the others, so it never delays them or their records. */
const SLOW = 'tiktok';
/** YouTube uploads the whole video in one call, so it gets a run of its own as well. */
const SLOW_ONES = new Set([SLOW, 'youtube']);

const freezeUnread = async () => {
  throw new Error('nobody gave the lane a way to read it');
};

/** Both switches, exactly as the owner set them. */
export const reelsEnabled = (env, params) => env.SOCIAL_VIDEO_ENABLED === 'true' && params.media.allowedKinds.includes('reel');
export const reelDailyCap = (params) => Math.min(Math.max(0, params.reels.maxPerPlatformPerDay), REEL_HARD_DAILY_MAX);

/** What the lane needs to know about one kind of piece. lib/carousel-lane.mjs has the other one. */
export const REEL_FORMAT = {
  noun: 'reel',
  owns: isReelItem,
  idOf: (item) => item.reelId,
  enabled: reelsEnabled,
  off: 'reels are switched off (SOCIAL_VIDEO_ENABLED and media.allowedKinds in social/strategy-params.json must both allow them). Left in the queue.',
  perDay: reelDailyCap,
  perWeek: (params) => Math.min(Math.max(0, params.reels.maxPerPlatformPerWeek), REEL_HARD_WEEKLY_MAX),
  /** The approved bytes. A throw with code CHANGED is final; any other one means: try again later. */
  load: downloadReel,
  withFile: withReelFile,
};
/** Monday 00:00 UTC of the week of `at`, in ms. */
const weekOf = (at) => {
  const day = new Date(at);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
};

/**
 * Runs the lane once. `queued` = `[{ full, data }]`, approved and sound. At most one
 * piece is sent per run, and none in a run that already posted a photo.
 * Pushes to `outcomes`; a thrown error is one outlet's outcome, never the run's.
 * Returns true when it started to send a piece, so that a later lane waits.
 */
export async function runReelLane({ root, queued, now = new Date(), env = process.env, params, outcomes, adapters, isFrozen = freezeUnread, photoPosted = false, format = REEL_FORMAT, tiktokMay = mayGoToTikTok, clock = Date.now, sleep, log = console.log }) {
  const { noun, idOf } = format;
  const ledger = await openReelLedger({ root, now, required: queued.length > 0, owns: format.owns, idOf });
  const clean = (err) => ['ZERNIO_API_KEY', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN'].reduce((text, name) => scrub(text, env[name]), scrub(err?.message ?? err, env.IG_ACCESS_TOKEN));
  const report = (kind, item, platform, rest) => outcomes.push({ kind, file: reelRecordName(idOf(item), platform), platform, ...rest });

  const succeed = async (item, platform, result) => {
    const record = await ledger.recordPosted(item, platform, result);
    report(OUTCOME.POSTED, item, platform, { url: record.url ?? '(no address returned)', ...(record.note ? { note: record.note } : {}) });
    log(`social-poster: ${noun} ${reelRecordName(idOf(item), platform)} is live -> ${record.url}`);
  };
  const fail = async (item, platform, attempts, reason, unconfirmed) => {
    await ledger.recordFailed(item, platform, attempts, reason, unconfirmed);
    report(OUTCOME.FAILED, item, platform, { attempts, error: reason, ...(unconfirmed ? { unconfirmed } : {}) });
  };

  const settleOne = async (record) => {
    const { platform, handle, attempts } = record;
    const age = (now.getTime() - Date.parse(record.lastAttemptAt)) / 3_600_000;
    if (age * 60 < SETTLE_AFTER_MINUTES) return;
    const item = pieceOf(record);
    const stillQueued = queued.some((q) => idOf(q.data) === idOf(record));
    const missing = await adapters[platform].missing(env);
    const look = missing.length ? { state: 'unknown', reason: `missing ${missing.join(', ')}` } : await adapters[platform].settle({ item, env, sleep, log }, handle);
    if (look.state === 'live') await succeed(item, platform, look);
    else if (look.state === 'absent' && format.lookAgainMinutes && !(now.getTime() - Date.parse(handle.absentAt) >= format.lookAgainMinutes * 60_000)) {
      // The list may lag. Only a second look, in a later run, makes it a no.
      if (!handle.absentAt) await ledger.recordOpen(item, platform, 'unclear', { attempts, reason: record.lastError, handle: { ...handle, absentAt: now.toISOString() } });
      report(OUTCOME.SKIPPED, item, platform, { error: `held: ${platform} does not list it. It is looked up again after ${format.lookAgainMinutes} minutes, and not sent before that`, overdueHours: age });
    } else if (look.state === 'absent' && stillQueued && attempts < REEL_MAX_ATTEMPTS) {
      // One more try, and that one is the last.
      await ledger.recordOpen(item, platform, 'retrying', { attempts: REEL_MAX_ATTEMPTS - 1, reason: 'an unclear try turned out not to be live', handle: handle?.absentAt ? handle : undefined });
      log(`social-poster: ${noun} ${idOf(item)} is not live on ${platform}; it gets one more try.`);
    } else if (look.state === 'absent') await fail(item, platform, attempts, 'the last try turned out not to be live, and no try is left');
    else if (format.oneDay && now.getTime() >= reelDeadline(item)) await fail(item, platform, attempts, `could not be confirmed: its day is over, and ${platform} did not say whether it went out (${clean(look.reason)}). It is not sent again; look at the account by hand`, true);
    else if (age >= GIVE_UP_SETTLING_HOURS) await fail(item, platform, attempts, `it could not be found out in ${GIVE_UP_SETTLING_HOURS} h whether this is live (${clean(look.reason)}). It will not be sent again; check the account by hand`);
    else report(OUTCOME.SKIPPED, item, platform, { error: `held: it may be live on ${platform} and that could not be settled (${clean(look.reason)}). It is not sent again`, overdueHours: age });
  };
  const settle = async (wanted) => {
    for (const record of [...ledger.open.values()]) if (record.state === 'unclear' && wanted(record.platform)) await settleOne(record);
  };

  // 1. Settle what an earlier run left unclear. Publishes nothing; runs with the switches off too.
  await settle((platform) => !SLOW_ONES.has(platform));

  // 2. The queue, in order: news, dated, the rest.
  const today = utcDateOnly(now);
  const [cap, weekCap] = [format.perDay(params), format.perWeek(params)];
  const used = (platform, id, within) => {
    const days = [...[...ledger.posted.values()].map((r) => [r, r.postedAt]), ...[...ledger.open.values()].filter((r) => r.state === 'unclear').map((r) => [r, r.lastAttemptAt]), ...[...ledger.failed.values()].filter((r) => r.unconfirmed).map((r) => [r, r.lastAttemptAt])];
    return days.filter(([r, at]) => r.platform === platform && idOf(r) !== id && within(format.oneDay ? r.scheduledAt : at)).length;
  };
  let sent = false;
  // TikTok's start by date (lib/tiktok-rollout.mjs). A piece it holds back goes without TikTok and leaves no TikTok record.
  const tiktokOf = (records) => [...records.values()].filter((r) => r.platform === SLOW);
  const tiktokHeld = (item) =>
    item.targets.includes(SLOW) && !ledger.isDone(item, SLOW) && !ledger.stateOf(item, SLOW) &&
    !tiktokMay({ now, others: [...tiktokOf(ledger.posted), ...tiktokOf(ledger.failed), ...tiktokOf(ledger.open)].filter((r) => idOf(r) !== idOf(item)).length });

  for (const { full, data: item } of [...queued].sort((a, b) => compareReels(a.data, b.data))) {
    const recordOf = (platform) => ledger.stateOf(item, platform);
    const held = tiktokHeld(item);
    if (held) log(`social-poster: ${noun} ${idOf(item)} goes without TikTok: TikTok gets one reel from ${TIKTOK_FIRST_DAY} and every reel from ${TIKTOK_EVERY_REEL_FROM}.`);
    // An outlet that is not connected at all (YouTube without its secrets) is left out, like TikTok before its day: no record, no red.
    const unset = new Set(item.targets.filter((t) => !ledger.isDone(item, t) && !ledger.stateOf(item, t) && adapters[t]?.notConnected?.(env)));
    const without = (t) => (held && t === SLOW) || unset.has(t);
    const finishIfDone = async () => {
      if (item.targets.every((t) => ledger.isDone(item, t) || without(t))) await rm(full, { force: true });
    };
    const open = item.targets.filter((t) => !ledger.isDone(item, t) && recordOf(t)?.state !== 'unclear' && !without(t));
    const overdueHours = hoursOverdue(item, now);

    if (now.getTime() >= reelDeadline(item)) {
      for (const platform of open) await fail(item, platform, recordOf(platform)?.attempts ?? 0, `stale: a "${item.timing}" piece may not go out after ${new Date(reelDeadline(item)).toISOString()}, so it was retired unposted`);
      await rm(full, { force: true });
      continue;
    }
    if (!open.length) {
      await finishIfDone(); // an unclear outlet may still need the piece for its one retry
      continue;
    }
    if (Date.parse(item.scheduledAt) > now.getTime()) continue;
    // Said in the run report once the piece is due (a skip without overdue hours never turns the run red), since it will not go there later.
    for (const t of unset) report(OUTCOME.SKIPPED, item, t, { error: `goes without ${t}: ${adapters[t].notConnected(env)}. This piece is not sent there later` });
    if (!format.enabled(env, params)) {
      for (const platform of open) report(OUTCOME.SKIPPED, item, platform, { error: format.off, overdueHours });
      continue;
    }
    if (sent || photoPosted) {
      log(`social-poster: ${noun} ${idOf(item)} waits for a later run (one post per run).`);
      continue;
    }

    let ready = [];
    for (const platform of open) {
      const missing = await adapters[platform].missing(env);
      if (missing.length) report(OUTCOME.SKIPPED, item, platform, { error: `${platform} is not set up (missing ${missing.join(', ')}). The other outlets go on.`, overdueHours });
      else if (used(platform, idOf(item), (at) => utcDateOnly(at) === today) >= cap) log(`social-poster: ${noun} ${idOf(item)} waits: ${platform} has had its ${cap} ${noun}(s) today.`);
      else if (used(platform, idOf(item), (at) => weekOf(at) === weekOf(now)) >= weekCap) log(`social-poster: ${noun} ${idOf(item)} waits: ${platform} has had its ${weekCap} ${noun}(s) this week.`);
      else ready.push(platform);
    }
    if (!ready.length) continue;
    const others = ready.filter((p) => !SLOW_ONES.has(p));
    const slow = ready.filter((p) => SLOW_ONES.has(p));
    if (others.length && ready.length > others.length) {
      // Fewest tries first, so a failing outlet cannot keep TikTok and YouTube waiting. A tie goes to the others.
      const tries = (p) => recordOf(p)?.attempts ?? 0;
      ready = Math.min(...others.map(tries)) <= Math.min(...slow.map(tries)) ? others : slow;
      log(`social-poster: ${noun} ${idOf(item)} goes to ${ready.join(' and ')} in this run; the rest follows in a later one.`);
    }

    let bytes;
    try {
      bytes = await format.load(item);
    } catch (err) {
      for (const platform of open) {
        if (err.code === 'CHANGED') await fail(item, platform, recordOf(platform)?.attempts ?? 0, `refused: ${err.message}. Nothing was sent`);
        else report(OUTCOME.WAITING, item, platform, { error: err.message, overdueHours });
      }
      await finishIfDone();
      continue;
    }

    sent = true;
    await format.withFile(bytes, async (file) => {
      for (const platform of ready) {
        if (clock() - now.getTime() > START_WITHIN_MINUTES * 60_000) {
          log(`social-poster: this run has taken long enough; ${noun} ${idOf(item)} goes to ${platform} in a later one.`);
          break;
        }
        const adapter = adapters[platform];
        const before = recordOf(platform);
        const ctx = { item, bytes, file, env, sleep, log, isFrozen, previous: before?.handle };
        const attempts = (before?.attempts ?? 0) + 1;
        let handle = null;
        let result = null;
        try {
          // A lost run leaves no record at all, so the outlet itself is asked first.
          const already = await adapter.find(ctx);
          if (already.note && before && !before.handle?.absentAt) {
            // Our own try was refused, so this may well be somebody else's: do not hide that behind it.
            await fail(item, platform, before.attempts, `could not be confirmed: our own try failed (${before.lastError}), and ${platform} shows one that may be ours or made by hand. Nothing more is sent; look at the account`, true);
            continue;
          }
          if (already.state === 'live') {
            log(`social-poster: ${noun} ${idOf(item)} is already on ${platform}; recording it instead of posting.`);
            await succeed(item, platform, already);
            continue;
          }
          if (already.state !== 'absent') {
            // Something with this caption is there and the outlet does not say whether it is live.
            handle = already.handle ?? {};
            throw Object.assign(new Error(`${platform} already has something with this caption: ${already.reason ?? 'state unknown'}`), { ambiguous: true });
          }
          const prepared = await adapter.prepare(ctx);
          const frozen = await isFrozen().catch((err) => `unknown (${clean(err)})`);
          if (frozen) throw Object.assign(new Error(frozen === true ? 'SOCIAL_FREEZE is set' : `SOCIAL_FREEZE is ${frozen}`), { code: 'FROZEN' });
          await ledger.recordOpen(item, platform, 'unclear', { attempts, reason: `the run stopped during the publish call; the ${noun} may be live`, handle: prepared });
          handle = prepared;
          result = await adapter.publish(ctx, handle);
          await succeed(item, platform, result);
        } catch (err) {
          const reason = clean(err);
          if (err.code === 'FROZEN' && !err.ambiguous) {
            // Not a failure of the piece: no try is spent, and the record is what it was.
            await ledger.restore(item, platform, before);
            report(OUTCOME.SKIPPED, item, platform, { error: `not posted: ${reason}`, overdueHours });
            break;
          }
          if (handle && (result || err.ambiguous)) {
            // Live, or perhaps live: the unclear record stays and a later run settles it.
            const id = err.postId ?? result?.id;
            await ledger.recordOpen(item, platform, 'unclear', { attempts, reason, handle: { ...handle, ...(id ? { postId: id } : {}) } }).catch(() => {});
            if (err.pending) report(OUTCOME.SKIPPED, item, platform, { error: `sent; ${platform} has not given its public address yet. A later run looks it up`, overdueHours: 0 });
            else report(OUTCOME.FAILED, item, platform, { attempts, unclear: true, error: `UNCLEAR, the ${noun} may be live, and it is not sent again until that is settled: ${reason}` });
          } else if (attempts >= REEL_MAX_ATTEMPTS) await fail(item, platform, attempts, `failed ${attempts} time(s): ${reason}`);
          else {
            await ledger.recordOpen(item, platform, 'retrying', { attempts, reason, handle: err.nextHandle ?? before?.handle });
            report(OUTCOME.RETRYING, item, platform, { attempts, error: sanitizeLastError(reason) });
          }
        }
      }
    });
    await finishIfDone();
  }

  // Looking TikTok and YouTube up can take minutes as well, so only when this run sent nothing.
  if (!sent) await settle((platform) => SLOW_ONES.has(platform));
  return sent;
}
