// Posts one finished reel to YouTube as a Short through Zernio, and reads a post's
// numbers back (docs/social/youtube.md). The reel lane's adapter, with the same five
// calls as TikTok's (lib/platforms-reel.mjs). Built to https://docs.zernio.com/platforms/youtube
// as read on 2026-12-20: one video per post; title (100) and visibility in
// platformSpecificData; the description is `content` (5,000). A 9:16 video under three
// minutes is a Short by itself; there is no flag.
//
// The one call that can make the video public is the POST /posts. Everything before it
// fails with `uncertain: false`; after it, only a definite refusal does.
import { tagCaptionLinks } from './caption-links.mjs';
import { listPosts } from './tiktok-account.mjs';
import { createZernioClient, isPlainHttps } from './zernio-client.mjs';

export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX = 5000;
/** YouTube's "Entertainment" category. */
export const YOUTUBE_CATEGORY = '24';
/** One send: 4 minutes for the checks and the upload, 5 for the post and its address. Later runs settle the rest. */
export const YOUTUBE_TIME = { beforePostMs: 4 * 60_000, afterPostMs: 5 * 60_000 };
const POLL = { tries: 18, intervalMs: 15_000 };
const LOOKUP = { tries: 6, intervalMs: 10_000 };
const REFUSED_STATUSES = new Set([400, 401, 402, 403, 404, 422, 429]);
const DEFINITE_FAILURES = new Set(['auth_expired', 'user_content', 'user_abuse', 'account_issue', 'platform_rejected', 'platform_rate_limit', 'quota_exhausted']);
const KEY_PREFIX = 'longlive-youtube-';
/** What `missing` names until the owner has connected the channel (docs/social/youtube.md). */
export const NO_CHANNEL = 'a YouTube channel connected in Zernio (docs/social/youtube.md)';

const idOf = (value) => (value && typeof value === 'object' ? value._id : value);

/**
 * The title: the caption's first line, without links or angle brackets (YouTube refuses
 * those), cut at a word boundary to fit 100 characters. Never empty.
 */
export function youtubeTitle(body) {
  const first = String(body ?? '').split('\n').map((line) => line.replace(/https?:\/\/\S+/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()).find(Boolean) ?? '';
  if (!first) return 'Long Live: a Taylor Swift fan story';
  if (first.length <= YOUTUBE_TITLE_MAX) return first;
  const room = first.slice(0, YOUTUBE_TITLE_MAX - 1);
  const cut = room.lastIndexOf(' ');
  return `${(cut > 0 ? room.slice(0, cut) : room).replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** The description: the whole caption, its site links tagged for YouTube. */
export const youtubeDescription = (body) => tagCaptionLinks(body, 'youtube');

/** True for an https youtube.com or youtu.be address. */
export function isYouTubeUrl(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname);
  } catch {
    return false;
  }
}

/** A post's one YouTube entry on our channel, or null. */
const ourEntry = (post, accountId) => {
  const entries = Array.isArray(post?.platforms) ? post.platforms : [];
  return entries.length === 1 && entries[0]?.platform === 'youtube' && idOf(entries[0].accountId) === accountId ? entries[0] : null;
};

/** Our channel: exactly one YouTube account in Zernio. None is NO_CHANNEL; two or more is refused. */
export async function findChannel(client) {
  const answer = await client.api('GET', '/accounts?platform=youtube', { attempts: 3 });
  if (answer.status !== 200 || !Array.isArray(answer.json?.accounts)) throw client.fail('ACCOUNT_CHECK_FAILED', `Zernio's account list could not be read: ${client.describe(answer)}.`);
  if (answer.json.warning || answer.json.pagination?.nextCursor) throw client.fail('ACCOUNT_CHECK_FAILED', "Zernio's account list came back incomplete.");
  const channels = answer.json.accounts.filter((account) => account?.platform === 'youtube');
  if (channels.length === 0) throw client.fail('NO_CHANNEL', 'No YouTube channel is connected in Zernio.');
  if (channels.length > 1) throw client.fail('ACCOUNT_AMBIGUOUS', `${channels.length} YouTube channels are connected in Zernio; refusing to choose.`);
  const [channel] = channels;
  if (typeof channel._id !== 'string' || !/^\w+$/.test(channel._id)) throw client.fail('ACCOUNT_CHECK_FAILED', 'Zernio gave the channel no usable id.');
  client.hide(channel._id);
  return channel;
}

async function requireHealthy(client, channel) {
  const unhealthy = (why) => client.fail('ACCOUNT_UNHEALTHY', `The YouTube channel cannot post: ${why}.`);
  if (channel.isActive !== true || channel.needsReconnection === true || channel.enabled === false) throw unhealthy('its Zernio connection is off or needs reconnecting');
  const answer = await client.api('GET', `/accounts/${channel._id}/health`, { attempts: 3 });
  const health = answer.json;
  if (answer.status !== 200 || !health) throw client.fail('ACCOUNT_CHECK_FAILED', `The channel's health could not be read: ${client.describe(answer)}.`);
  if (health.platform !== 'youtube') throw client.fail('ACCOUNT_MISMATCH', 'The health check answered for a different account.');
  if (!['healthy', 'warning'].includes(health.status)) throw unhealthy(`its health is "${client.quote(health.status, 40)}"`);
  if (health.tokenStatus?.valid !== true || health.permissions?.canPost !== true) throw unhealthy('its sign-in or upload permission is not valid');
}

/** The post made earlier with this key: `{ post }`, `{ post: null }`, or `{ unread }`. */
async function findByKey(client, key, accountId, attempts) {
  const list = await listPosts(client, { externalId: key }, attempts);
  if (list.unread) return { unread: list.unread };
  const posts = list.posts.filter((post) => post?.externalId === key && post._id);
  const alive = posts.filter((post) => ourEntry(post, accountId)?.status !== 'failed');
  if (alive.length > 1) throw client.fail('DUPLICATE_POSTS', `Zernio holds ${alive.length} posts for this one key. Look at the channel.`, { uncertain: true, postId: alive[0]._id });
  return { post: alive[0] ?? posts.at(-1) ?? null };
}

/** The public address, null while there is none yet; throws for a post that will not get one. */
function addressOf(client, post, accountId) {
  const fail = (code, message, uncertain = true) => client.fail(code, message, { uncertain, postId: post._id });
  const entry = ourEntry(post, accountId);
  if (!entry) throw fail('WRONG_POST', `Zernio post ${post._id} is not a single YouTube post on our channel.`);
  if (entry.status === 'cancelled') throw fail('POST_CANCELLED', `Zernio post ${post._id} was cancelled.`);
  if (entry.status === 'failed') {
    const definite = DEFINITE_FAILURES.has(entry.errorCategory) && !entry.platformPostId && !entry.platformPostUrl;
    throw fail('POST_FAILED', `YouTube did not publish Zernio post ${post._id} (${entry.errorCategory ?? 'no category'}): ${client.quote(entry.errorMessage ?? 'no reason given')}`, !definite);
  }
  if (!entry.platformPostUrl) return null;
  if (!isYouTubeUrl(entry.platformPostUrl)) throw fail('WRONG_ADDRESS', `Zernio post ${post._id} has a public address that is not on YouTube.`);
  return entry.platformPostUrl;
}

async function waitForAddress(client, first, accountId) {
  let post = first;
  for (let attempt = 1; ; attempt += 1) {
    const url = addressOf(client, post, accountId);
    if (url) return { postId: post._id, publicUrl: url };
    if (attempt > POLL.tries || client.left() <= 0) break;
    await client.sleep(POLL.intervalMs);
    const answer = await client.api('GET', `/posts/${encodeURIComponent(first._id)}`);
    if (answer.status === 200 && answer.json?.post?._id === first._id) post = answer.json.post;
  }
  throw client.fail('ADDRESS_PENDING', `YouTube has not given Zernio post ${post._id} a public address yet. A later run looks it up; it is not posted twice.`, { uncertain: true, postId: post._id });
}

async function uploadVideo(client, bytes, key) {
  const presign = await client.api('POST', '/media/presign', { body: { filename: `${key.replace(/[^\w-]/g, '-').slice(0, 80)}.mp4`, contentType: 'video/mp4', size: bytes.length }, attempts: 3 });
  const { uploadUrl, publicUrl } = presign.json ?? {};
  if (presign.status !== 200 || !uploadUrl || !publicUrl) throw client.fail('UPLOAD_FAILED', `Zernio gave no upload address: ${client.describe(presign)}.`);
  if (!isPlainHttps(uploadUrl) || !isPlainHttps(publicUrl)) throw client.fail('UPLOAD_REFUSED', 'Zernio gave an upload address that is not plain https.');
  const put = await client.upload(uploadUrl, bytes);
  if (!(put.status >= 200 && put.status < 300)) throw client.fail('UPLOAD_FAILED', `The video upload failed: ${client.describe(put)}.`);
  return publicUrl;
}

/** The one call that publishes. Returns the created post, looking it up by its key when the answer is unclear. */
async function create(client, body, key, accountId) {
  const answer = await client.api('POST', '/posts', { body, headers: { 'Idempotency-Key': key }, timeoutMs: 180_000 });
  if (answer.status >= 200 && answer.status < 300 && answer.json?.post?._id) return answer.json.post;
  if (REFUSED_STATUSES.has(answer.status) && answer.json?.error) throw client.fail('POST_REFUSED', `Zernio refused the post, nothing was created: ${client.describe(answer)}.`);
  for (let attempt = 1; attempt <= LOOKUP.tries; attempt += 1) {
    await client.sleep(LOOKUP.intervalMs);
    const { post } = await findByKey(client, key, accountId, 1);
    if (post) return post;
  }
  throw client.fail('POST_UNCONFIRMED', `The post got no clear answer (${client.describe(answer)}) and Zernio lists none for its key. It may still be public: look at the channel.`, { uncertain: true });
}

const keyOf = (item, keyNo = 1) => `${KEY_PREFIX}reel:${item.reelId}${keyNo > 1 ? `:${keyNo}` : ''}`;

/** Posts `bytes` as a Short for reel `item`. Returns `{ postId, publicUrl }`; throws TikTokPostError (Zernio's error type). */
export async function postYouTubeShort({ item, bytes, keyNo = 1 }, deps = {}) {
  const client = createZernioClient(deps);
  client.limit(YOUTUBE_TIME.beforePostMs);
  const description = youtubeDescription(item.body);
  if (!description?.trim() || description.length > YOUTUBE_DESCRIPTION_MAX) throw client.fail('INVALID_INPUT', `The description must be 1 to ${YOUTUBE_DESCRIPTION_MAX} characters.`);
  if (!bytes?.length) throw client.fail('INVALID_VIDEO', 'There is no video to post.');
  const channel = await findChannel(client);
  const key = keyOf(item, keyNo);
  const earlier = await findByKey(client, key, channel._id, 3);
  if (earlier.unread) throw client.fail('LOOKUP_FAILED', `Could not check whether this piece was posted before: ${earlier.unread}.`);
  if (earlier.post) {
    client.limit(YOUTUBE_TIME.afterPostMs);
    return waitForAddress(client, earlier.post, channel._id);
  }
  await requireHealthy(client, channel);
  const body = {
    content: description,
    externalId: key,
    mediaItems: [{ type: 'video', url: await uploadVideo(client, bytes, key) }],
    platforms: [{ platform: 'youtube', accountId: channel._id, platformSpecificData: { title: youtubeTitle(item.body), visibility: 'public', madeForKids: false, categoryId: YOUTUBE_CATEGORY } }],
    publishNow: true,
  };
  const frozen = await Promise.resolve(deps.isFrozen?.()).catch(() => 'unknown');
  if (frozen) throw client.fail('FROZEN', frozen === true ? 'SOCIAL_FREEZE is set: nothing is posted.' : 'SOCIAL_FREEZE could not be read, so nothing is posted.');
  if (client.left() <= 0) throw client.fail('OUT_OF_TIME', 'The checks and the upload took too long, so the video was not posted.');
  client.limit(YOUTUBE_TIME.afterPostMs);
  return waitForAddress(client, await create(client, body, key, channel._id), channel._id);
}

/** Reads one post's numbers: views, likes, comments, shares; null where YouTube reported none. */
export async function readYouTubeStats({ postId } = {}, deps = {}) {
  const client = createZernioClient(deps);
  if (typeof postId !== 'string' || !/^\w+$/.test(postId)) throw client.fail('INVALID_INPUT', 'postId is missing or malformed.');
  client.limit(YOUTUBE_TIME.beforePostMs);
  const channel = await findChannel(client);
  const answer = await client.api('GET', `/analytics?${new globalThis.URLSearchParams({ postId })}`, { attempts: 3 });
  if (![200, 202].includes(answer.status) || !answer.json) throw client.fail('STATS_FAILED', `The numbers could not be read: ${client.describe(answer)}.`);
  const entries = Array.isArray(answer.json.platformAnalytics) ? answer.json.platformAnalytics : [];
  const entry = entries.length || answer.status !== 202 ? ourEntry({ platforms: entries }, channel._id) : {};
  if (!entry) throw client.fail('WRONG_POST', `Post ${postId} is not a single YouTube post on our channel.`);
  const numbers = entry.syncStatus === 'synced' ? (entry.analytics ?? {}) : {};
  const read = (name) => (Number.isFinite(numbers[name]) ? numbers[name] : null);
  return { postId, publicUrl: entry.platformPostUrl ?? null, status: entry.syncStatus ?? 'pending', views: read('views'), likes: read('likes'), comments: read('comments'), shares: read('shares') };
}

const scrubKey = (text, key) => (key ? String(text).split(key).join('[hidden]') : String(text));

/** The reel lane's adapter (lib/platforms-reel.mjs). `deps.fetch` replaces the network in tests. */
export function youtubeAdapter(deps = {}) {
  const zernio = (ctx) => ({ fetch: ctx.fetch ?? deps.fetch ?? globalThis.fetch, apiKey: ctx.env.ZERNIO_API_KEY, sleep: ctx.sleep ?? deps.sleep, log: ctx.log, isFrozen: ctx.isFrozen });
  return {
    /** [] when ready. Without a connected channel it names that, so the lane skips YouTube and nothing goes red. */
    async missing(env) {
      if (!env.ZERNIO_API_KEY) return ['ZERNIO_API_KEY'];
      try {
        await findChannel(createZernioClient(zernio({ env })));
        return [];
      } catch (err) {
        return [err.code === 'NO_CHANNEL' ? NO_CHANNEL : `a usable YouTube channel in Zernio (${scrubKey(err.message, env.ZERNIO_API_KEY)})`];
      }
    },
    // The key lookup inside the post finds an earlier one, so nothing is looked for here.
    find: async () => ({ state: 'absent' }),
    prepare: async ({ previous }) => ({ keyNo: previous?.keyNo ?? 1 }),
    async publish(ctx, { keyNo = 1 } = {}) {
      let result;
      try {
        result = await postYouTubeShort({ item: ctx.item, bytes: ctx.bytes, keyNo }, zernio(ctx));
      } catch (err) {
        const refused = err.uncertain === false;
        throw Object.assign(new Error(`YouTube${err.code ? ` (${err.code})` : ''}: ${scrubKey(err.message ?? err, ctx.env.ZERNIO_API_KEY)}`, { cause: err }), {
          code: err.code,
          ambiguous: !refused,
          pending: err.code === 'ADDRESS_PENDING',
          postId: err.postId ?? null,
          nextHandle: { keyNo: refused && err.code === 'POST_FAILED' ? keyNo + 1 : keyNo },
        });
      }
      if (!result?.postId) throw Object.assign(new Error('YouTube gave no post id'), { ambiguous: true });
      return { id: result.postId, url: result.publicUrl ?? null };
    },
    async settle(ctx, { keyNo } = {}) {
      try {
        const client = createZernioClient(zernio(ctx));
        client.limit(YOUTUBE_TIME.beforePostMs);
        const channel = await findChannel(client);
        const { post, unread } = await findByKey(client, keyOf(ctx.item, keyNo), channel._id, 2);
        if (unread) return { state: 'unknown', reason: `Zernio's post list could not be read: ${unread}` };
        const url = post ? addressOf(client, post, channel._id) : null;
        return url ? { state: 'live', id: post._id, url } : { state: 'unknown', reason: post ? 'YouTube has not given it a public address yet' : 'Zernio lists no post for this piece, which does not prove that there is none; look at the channel' };
      } catch (err) {
        return { state: 'unknown', reason: scrubKey(err.message ?? err, ctx.env.ZERNIO_API_KEY) };
      }
    },
  };
}
