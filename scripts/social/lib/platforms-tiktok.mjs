// Posts one finished video to TikTok as @long.live.taylor2 through Zernio, and
// reads a post's numbers back. Nothing calls this yet; how it behaves, its error
// codes and what is unproven: docs/social/tiktok.md.
//
// Built to Zernio's documentation and OpenAPI file (API v1) as read on 2026-12-13:
//   https://docs.zernio.com/platforms/tiktok.md and /platforms/tiktok/posts.md
//   https://docs.zernio.com/guides/{idempotency,media-uploads,post-lifecycle}.md
//   https://zernio.com/openapi.json
//
// One call can make the video public: the POST /posts without `dryRun`. It is
// sent once and never repeated. Everything before it fails with
// `uncertain: false`; after it, only a definite refusal does.
import { isSocialFrozen } from './breaking.mjs';
import { findAccount, handleInUrl, listPosts, ourEntry, readCreatorLimits, requireHealthy, requireRoomToday, TIKTOK_USERNAME } from './tiktok-account.mjs';
import { readTikTokVideo } from './tiktok-video-file.mjs';
import { createZernioClient, isPlainHttps } from './zernio-client.mjs';

export { TikTokPostError } from './zernio-client.mjs';

export const TIKTOK_CAPTION_MAX = 2200;
/**
 * One run takes at most the sum, 20 minutes. Checks, upload and dry run get the
 * first part; a run that uses it up never sends the real post. The second part is
 * kept whole for the post and its result: 3 minutes for the call, at most 4 to look
 * a lost answer up, the rest to wait for the address.
 */
export const TIKTOK_TIME = { beforePostMs: 8 * 60_000, afterPostMs: 12 * 60_000 };
/** How long to wait for the public address, within the time above; the docs say "some minutes after publishing". */
export const TIKTOK_POLL = { tries: 40, intervalMs: 15_000 };
/** How long to look for a post whose creation got no clear answer. */
export const TIKTOK_LOOKUP = { tries: 6, intervalMs: 10_000 };
/**
 * TikTok: all commercial content must be disclosed, and that "applies to content
 * that promotes your brand"; its "Your brand" choice is "promoting yourself or
 * your own business". Our videos show off our own site, so `brand_organic` is
 * the accurate value. It adds the public label "Promotional content". `none`
 * is only for a video that does not promote the site.
 */
export const TIKTOK_DISCLOSURE = 'brand_organic';
const DISCLOSURES = ['brand_organic', 'none'];

/** Statuses the docs define as "nothing was created". 409 is not one of them. */
const REFUSED_STATUSES = new Set([400, 401, 402, 403, 404, 422, 429]);
/** Failure categories that name a definite "no". Others can hide a video TikTok did take. */
const DEFINITE_FAILURES = new Set(['auth_expired', 'user_content', 'user_abuse', 'account_issue', 'platform_rejected', 'platform_rate_limit', 'quota_exhausted']);
/** Entry states that mean TikTok has the video. Any other one without an address is a post still at Zernio. */
const AT_TIKTOK = new Set(['published', 'uploading', 'processing']);
const OUR_KEY_PREFIX = 'longlive-tiktok-';

/** Throws for an entry that will not reach a public address; returns the address, or null to keep waiting. */
function readEntry(client, post, accountId) {
  const postId = post._id;
  const fail = (code, message, uncertain = true) => client.fail(code, message, { uncertain, postId });
  const entry = ourEntry(post, accountId);
  if (!entry) throw fail('WRONG_POST', `Zernio post ${postId} is not a single TikTok post on @${TIKTOK_USERNAME}.`);
  if (entry.removedFromPlatformAt) throw fail('POST_REMOVED', `The video was public and has since disappeared from TikTok (Zernio post ${postId}).`);
  if (entry.status === 'cancelled') throw fail('POST_CANCELLED', `Zernio post ${postId} was cancelled.`);
  if (entry.status === 'failed') {
    const definite = DEFINITE_FAILURES.has(entry.errorCategory) && !entry.platformPostId && !entry.platformPostUrl;
    throw fail('POST_FAILED', `TikTok did not publish Zernio post ${postId} (${entry.errorCategory ?? 'no category'}): ${client.quote(entry.errorMessage ?? 'no reason given')}`, !definite);
  }
  if (entry.platformPostUrl) {
    if (!isPlainHttps(entry.platformPostUrl) || handleInUrl(entry.platformPostUrl) !== TIKTOK_USERNAME) {
      throw fail('WRONG_ADDRESS', `Zernio post ${postId} has a public address that is not on @${TIKTOK_USERNAME}. Look at both accounts now.`);
    }
    return entry.platformPostUrl;
  }
  if (entry.status === 'pending' && /queued|publish automatically/i.test(entry.errorMessage ?? '')) {
    throw fail('POST_HELD', `Zernio is holding post ${postId} and will publish it by itself later: ${client.quote(entry.errorMessage)}`);
  }
  return null;
}

async function waitForAddress(client, firstPost, accountId) {
  let post = firstPost;
  for (let attempt = 1; ; attempt += 1) {
    const publicUrl = readEntry(client, post, accountId);
    if (publicUrl) return { postId: post._id, publicUrl };
    if (attempt > TIKTOK_POLL.tries || client.left() <= 0) break;
    await client.sleep(TIKTOK_POLL.intervalMs);
    const answer = await client.api('GET', `/posts/${encodeURIComponent(firstPost._id)}`);
    // A failed read says nothing about the video, so the last known state stands.
    if (answer.status === 200 && answer.json?.post?._id === firstPost._id) post = answer.json.post;
  }
  const status = String(ourEntry(post, accountId)?.status);
  const again = 'Call again with the same key to keep waiting; it will not post twice.';
  if (!AT_TIKTOK.has(status)) {
    throw client.fail('POST_HELD', `Zernio accepted post ${post._id} but has not sent it on (status "${client.quote(status, 40)}"). It may publish it by itself at any time. ${again} To stop it, delete it in Zernio's dashboard.`, { uncertain: true, postId: post._id });
  }
  throw client.fail('ADDRESS_PENDING', `TikTok has the video of Zernio post ${post._id} (status "${status}") but there is no public address yet. ${again}`, { uncertain: true, postId: post._id });
}

/** The post made earlier with this key: `{ post }`, `{ post: null }` when there is none, or `{ unread }`. */
async function findByKey(client, key, accountId, attempts) {
  const list = await listPosts(client, { externalId: key }, attempts);
  if (list.unread) return { unread: list.unread };
  const posts = list.posts.filter((post) => post?.externalId === key && post._id);
  const alive = posts.filter((post) => ourEntry(post, accountId)?.status !== 'failed');
  if (alive.length > 1) throw client.fail('DUPLICATE_POSTS', `Zernio holds ${alive.length} posts for this one key. Look at the profile.`, { uncertain: true, postId: alive[0]._id });
  return { post: alive[0] ?? posts.at(-1) ?? null };
}

async function uploadVideo(client, video, key) {
  const presign = await client.api('POST', '/media/presign', { body: { filename: `${key.replace(/[^\w-]/g, '-').slice(0, 80)}.mp4`, contentType: 'video/mp4', size: video.bytes.length }, attempts: 3 });
  const { uploadUrl, publicUrl } = presign.json ?? {};
  if (presign.status !== 200 || !uploadUrl || !publicUrl) throw client.fail('UPLOAD_FAILED', `Zernio gave no upload address: ${client.describe(presign)}.`);
  if (!isPlainHttps(uploadUrl) || !isPlainHttps(publicUrl)) throw client.fail('UPLOAD_REFUSED', 'Zernio gave an upload address that is not plain https.');
  const put = await client.upload(uploadUrl, video.bytes);
  if (!(put.status >= 200 && put.status < 300)) throw client.fail('UPLOAD_FAILED', `The video upload failed: ${client.describe(put)}.`);
  return publicUrl;
}

async function rehearse(client, body, accountId) {
  const answer = await client.api('POST', '/posts', { body: { ...body, dryRun: true }, timeoutMs: 60_000, attempts: 3 });
  if (answer.json?.post || answer.status === 201) {
    throw client.fail('DRY_RUN_POSTED', 'Zernio answered the dry run as if it were a real post. Look at the profile now.', { uncertain: true, postId: answer.json?.post?._id ?? null });
  }
  const verdicts = Array.isArray(answer.json?.tiktok) ? answer.json.tiktok : [];
  const ours = verdicts.length === 1 && verdicts[0]?.accountId === accountId ? verdicts[0] : null;
  if (answer.status !== 200 || answer.json?.dryRun !== true || answer.json.canPublish !== true || ours?.canPublish !== true) {
    const why = answer.status === 200 ? client.quote(verdicts[0]?.reason ?? 'it gave no clear yes for our account') : client.describe(answer);
    throw client.fail('DRY_RUN_REFUSED', `Zernio's dry run did not clear the post: ${why}.`);
  }
}

/** The one call that publishes. Returns the created post, looking it up when the answer is unclear. */
async function publish(client, body, key, accountId) {
  const answer = await client.api('POST', '/posts', { body, headers: { 'Idempotency-Key': key }, timeoutMs: 180_000 });
  if (answer.status >= 200 && answer.status < 300 && answer.json?.post?._id) return answer.json.post;
  if (REFUSED_STATUSES.has(answer.status) && answer.json?.error) {
    throw client.fail(answer.status === 429 ? 'RATE_LIMITED' : 'POST_REFUSED', `Zernio refused the post, nothing was created: ${client.describe(answer)}.`);
  }
  if (answer.status === 409 && answer.json?.code !== 'idempotency_conflict') {
    throw client.fail('DUPLICATE_CONTENT', `Zernio already has this content from the last 24 hours: ${client.describe(answer)}.`, { uncertain: true, postId: answer.json?.details?.existingPostId ?? null });
  }
  client.log(`tiktok: no clear answer to the post (${client.describe(answer)}); looking it up by its key.`);
  for (let attempt = 1; attempt <= TIKTOK_LOOKUP.tries; attempt += 1) {
    await client.sleep(TIKTOK_LOOKUP.intervalMs);
    const { post } = await findByKey(client, key, accountId, 1);
    if (post) return post;
  }
  throw client.fail('POST_UNCONFIRMED', `The post got no clear answer (${client.describe(answer)}) and Zernio lists none for its key. It may still be public: look at the profile before anything else.`, { uncertain: true });
}

/** Refuses under the crisis stop. A check that fails or hangs counts as frozen. */
async function requireNotFrozen(client, isFrozen) {
  const live = async () => Boolean(await isFrozen?.());
  const frozen = isSocialFrozen(process.env) || (await client.within(live().catch(() => 'unknown'), 30_000, 'unknown'));
  if (frozen) throw client.fail('FROZEN', frozen === 'unknown' ? 'SOCIAL_FREEZE could not be read, so nothing is posted.' : 'SOCIAL_FREEZE is set: nothing is posted.');
}

/**
 * Posts one video, or with `dryRun: true` does everything except the real post.
 *
 * `idempotencyKey` is fixed per piece: a second call with it returns the first
 * call's post instead of posting again, also after Zernio's own 24-hour window.
 * `dryRun` must be an explicit true or false. Optional: `disclosure`
 * (TIKTOK_DISCLOSURE) and `allowComment` / `allowDuet` / `allowStitch` (true);
 * in `deps`, `time`, shorter limits than TIKTOK_TIME for a caller that looks the
 * address up in a later run, and `isFrozen`, a live read of SOCIAL_FREEZE: the environment of a
 * running step never changes, so without it a freeze set mid-run is not seen.
 *
 * Returns `{ postId, publicUrl }`, both null after a dry run; throws TikTokPostError.
 */
export async function postTikTokVideo(
  { videoPath, caption, idempotencyKey, dryRun, disclosure = TIKTOK_DISCLOSURE, allowComment = true, allowDuet = true, allowStitch = true } = {},
  deps = {},
) {
  const client = createZernioClient(deps);
  const invalid = (message) => client.fail('INVALID_INPUT', message);
  if (typeof dryRun !== 'boolean') throw invalid('dryRun must be exactly true or false.');
  if (typeof idempotencyKey !== 'string' || !/^[\w.:-]{1,200}$/.test(idempotencyKey)) throw invalid('idempotencyKey must be 1 to 200 letters, digits or . : _ -');
  if (typeof caption !== 'string' || !caption.trim()) throw invalid('The caption is empty.');
  if (caption.length > TIKTOK_CAPTION_MAX) throw invalid(`The caption has ${caption.length} characters; TikTok allows ${TIKTOK_CAPTION_MAX}.`);
  if (!DISCLOSURES.includes(disclosure)) throw invalid(`disclosure must be one of ${DISCLOSURES.join(', ')}.`);
  const time = deps.time ?? TIKTOK_TIME;
  client.limit(time.beforePostMs);
  if (!dryRun) await requireNotFrozen(client, deps.isFrozen);
  const video = await readTikTokVideo(videoPath).catch((err) => {
    throw client.fail('INVALID_VIDEO', `The video cannot be posted: ${err.message}.`);
  });

  const account = await findAccount(client);
  const key = `${OUR_KEY_PREFIX}${idempotencyKey}`;
  const earlier = await findByKey(client, key, account._id, 3);
  if (earlier.unread) throw client.fail('LOOKUP_FAILED', `Could not check whether this piece was posted before: ${earlier.unread}.`);
  if (earlier.post) {
    client.log(`tiktok: this key already has Zernio post ${earlier.post._id}; not posting again.`);
    if (!dryRun) client.limit(time.afterPostMs);
    return waitForAddress(client, earlier.post, account._id);
  }

  await requireHealthy(client, account);
  const limits = await readCreatorLimits(client, account, disclosure);
  if (limits.maxSeconds && video.seconds > limits.maxSeconds) throw client.fail('INVALID_VIDEO', `The video runs ${video.seconds.toFixed(1)} s; TikTok allows this account ${limits.maxSeconds} s.`);
  await requireRoomToday(client, account);

  const body = {
    content: caption,
    externalId: key,
    mediaItems: [{ type: 'video', url: await uploadVideo(client, video, key) }],
    platforms: [{ platform: 'tiktok', accountId: account._id }],
    publishNow: true,
    tiktokSettings: {
      privacy_level: 'PUBLIC_TO_EVERYONE',
      allow_comment: allowComment && limits.allow('allow_comment'),
      allow_duet: allowDuet && limits.allow('allow_duet'),
      allow_stitch: allowStitch && limits.allow('allow_stitch'),
      commercialContentType: disclosure,
      content_preview_confirmed: true,
      express_consent_given: true,
    },
  };
  await rehearse(client, body, account._id);
  if (dryRun) {
    client.log('tiktok: dry run passed; nothing was posted.');
    return { postId: null, publicUrl: null };
  }
  await requireNotFrozen(client, deps.isFrozen);
  if (client.left() <= 0) throw client.fail('OUT_OF_TIME', `The checks and the upload took over ${time.beforePostMs / 60_000} minutes, so the video was not posted.`);
  client.limit(time.afterPostMs);
  const post = await publish(client, body, key, account._id);
  client.log(`tiktok: Zernio accepted post ${post._id}; waiting for its public address.`);
  return waitForAddress(client, post, account._id);
}

/**
 * Reads one post's numbers: `{ postId, publicUrl, status, views, likes, comments,
 * shares, averageWatchSeconds, reach, saves, follows, profileViews, heldAt3s,
 * updatedAt }`. `status` is synced, pending or unavailable; a number TikTok has
 * not reported is null, never 0 by guess. `heldAt3s` is the share still watching
 * at 3 seconds, 0 to 1.
 */
export async function readTikTokStats({ postId } = {}, deps = {}) {
  const client = createZernioClient(deps);
  if (typeof postId !== 'string' || !/^\w+$/.test(postId)) throw client.fail('INVALID_INPUT', 'postId is missing or malformed.');
  client.limit(TIKTOK_TIME.beforePostMs);
  const account = await findAccount(client);
  const answer = await client.api('GET', `/analytics?${new globalThis.URLSearchParams({ postId })}`, { attempts: 3 });
  if (![200, 202].includes(answer.status) || !answer.json) throw client.fail('STATS_FAILED', `The numbers could not be read: ${client.describe(answer)}.`);
  const entries = Array.isArray(answer.json.platformAnalytics) ? answer.json.platformAnalytics : [];
  if (entries.length === 0 && answer.status === 202) {
    return { postId, publicUrl: null, status: 'pending', views: null, likes: null, comments: null, shares: null, averageWatchSeconds: null, reach: null, saves: null, follows: null, profileViews: null, heldAt3s: null, updatedAt: null };
  }
  const entry = ourEntry({ platforms: entries }, account._id);
  if (!entry) throw client.fail('WRONG_POST', `Post ${postId} is not a single TikTok post on @${TIKTOK_USERNAME}.`);
  const numbers = entry.syncStatus === 'synced' ? (entry.analytics ?? {}) : {};
  const read = (name) => (Number.isFinite(numbers[name]) ? numbers[name] : null);
  // These arrive 24 to 48 hours after the post and read 0 until then. A video that
  // was seen has a reach, so without one none of them has arrived.
  const late = (name) => (read('reach') ? read(name) : null);
  return {
    postId,
    publicUrl: entry.platformPostUrl ?? null,
    status: entry.syncStatus ?? 'pending',
    views: read('views'),
    likes: read('likes'),
    comments: read('comments'),
    shares: read('shares'),
    // Documented as 0 when the connection does not report it, in milliseconds.
    averageWatchSeconds: read('igReelsAvgWatchTime') ? read('igReelsAvgWatchTime') / 1000 : null,
    reach: late('reach'),
    saves: late('saves'),
    follows: late('follows'),
    profileViews: late('profileViews'),
    heldAt3s: Number.isFinite(numbers.retentionCurve?.['3']) ? numbers.retentionCurve['3'] : null,
    updatedAt: numbers.lastUpdated ?? null,
  };
}
