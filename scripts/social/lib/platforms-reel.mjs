// One adapter per outlet for a reel. All have the same five calls, so the lane
// (lib/reel-lane.mjs) decides and the adapters only talk:
//
//   missing(env)          names of what is not set up; [] = ready
//   find(ctx)             is this piece already there? { state, id, url, handle }.
//                         Only posts made after the piece could first be sent count
//   prepare(ctx)          upload. Nothing is visible yet. Returns a small `handle`
//   publish(ctx, handle)  the one call that makes it visible. { id, url }
//   settle(ctx, handle)   after an unclear publish: { state, id, url, reason }
//
// `state` is live | absent | unknown. `unknown` is never treated as absent. An
// error with `ambiguous: true` means: it may be live, do not send it again.
// ctx = { item, bytes, file, env, sleep, log, isFrozen, previous }. `previous` is
// the handle of an earlier failed try. Meta gets the verified bytes
// themselves, not an address, so the approved file is the file that is posted.
import { existsSync } from 'node:fs';
import { GRAPH_VERSION, parseResponse, publishContainer, publishFetch } from './platforms.mjs';
import { definiteAnswerOrAmbiguous } from './platforms-video.mjs';
import { waitForContainerReady } from './ig-container.mjs';
import { mediaUrlFor } from './queue.mjs';
import { tagCaptionLinks } from './caption-links.mjs';
import { captionMatches } from './reel-item.mjs';
import { downloadReel, reelDirectUrl, withReelFile } from './reel-store.mjs';
import { makeGraph, scrub } from './reply-sources.mjs';
import { youtubeAdapter } from './platforms-youtube.mjs';

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const TIKTOK_MODULE = new URL('./platforms-tiktok.mjs', import.meta.url);
const READ_MS = 60_000;
const UPLOAD_MS = 180_000;
const POLL = { timeoutMs: 300_000, intervalMs: 10_000 };

const ambiguous = (message) => Object.assign(new Error(message), { ambiguous: true });
export const missingOf = (names) => (env) => names.filter((n) => !env[n]);
/** A platform's clock may differ a little from ours. */
export const CLOCK_SLACK_MS = 2 * 60_000;
const MAX_PAGES = 20;

export async function graphGet(pathAndQuery, token) {
  const res = await fetch(`${GRAPH}/${pathAndQuery}`, { headers: { Authorization: `Bearer ${token}` }, signal: globalThis.AbortSignal.timeout(READ_MS) });
  const { json, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`Graph answered ${res.status}: ${scrub(text, token)}`);
  return json;
}

export async function graphPost(path, token, body, what) {
  const res = await fetch(`${GRAPH}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: globalThis.AbortSignal.timeout(READ_MS),
  });
  const { json, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${scrub(text, token)}`);
  return json;
}

/** Sends the bytes to Meta's upload host. The address comes from Graph's answer, so the host is checked before the token goes out. */
async function ruploadBytes(uri, token, bytes) {
  if (!String(uri).startsWith('https://rupload.facebook.com/')) throw new Error('Graph returned an upload address on an unexpected host; nothing was sent');
  const res = await fetch(uri, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(bytes.length), 'Content-Type': 'application/octet-stream' },
    body: bytes,
    signal: globalThis.AbortSignal.timeout(UPLOAD_MS),
  });
  const { json, text } = await parseResponse(res);
  if (!res.ok || json.success !== true) throw new Error(`video upload failed (${res.status}): ${scrub(text, token)}`);
}

export async function settled(look) {
  try {
    return await look();
  } catch (err) {
    return { state: 'unknown', reason: err.message ?? String(err) };
  }
}

/**
 * Every entry of a newest-first Graph list since the piece could first be sent.
 * Throws when it cannot look that far back: a search with a hole proves nothing.
 */
export async function listSince(query, timeOf, item, token, what) {
  const since = Date.parse(item.scheduledAt) - CLOCK_SLACK_MS;
  const found = [];
  let after = '';
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, paging } = await graphGet(`${query}&limit=50${after && `&after=${encodeURIComponent(after)}`}`, token);
    if (!Array.isArray(data)) throw new Error(`${what} returned no list`);
    const times = data.map((entry) => Date.parse(timeOf(entry)));
    if (times.some(Number.isNaN)) throw new Error(`${what} returned an entry without a time`);
    found.push(...data.filter((_, i) => times[i] >= since));
    // A pinned or odd entry may be out of order, so only a whole page of older ones ends the search.
    if (!paging?.next || (times.length && times.every((t) => t < since))) return found;
    after = paging.cursors?.after;
    if (!after) throw new Error(`${what} has a next page but does not say where`);
  }
  throw new Error(`${what} could not be read back to ${item.scheduledAt}`);
}

export const igAuth = ({ env }) => ({ token: env.IG_ACCESS_TOKEN, user: env.IG_BUSINESS_ACCOUNT_ID });

/** After an unclear Instagram publish: the account first, then what the container says of itself. */
export const settleContainer = (find) => (ctx, { containerId }) =>
  settled(async () => {
    const found = await find(ctx);
    if (found.state === 'live') return found;
    const { status_code: status } = await graphGet(`${containerId}?fields=status_code`, igAuth(ctx).token);
    if (status === 'PUBLISHED') return { state: 'live', id: null, url: null };
    return ['FINISHED', 'ERROR', 'EXPIRED'].includes(status) ? { state: 'absent' } : { state: 'unknown', reason: `the container is ${status ?? 'without a status'}` };
  });

export const instagram = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']),
  async find(ctx) {
    const { token, user } = igAuth(ctx);
    const data = await listSince(`${user}/media?fields=id,caption,permalink,media_product_type,timestamp`, (m) => m.timestamp, ctx.item, token, 'Instagram');
    const hit = data.find((m) => m.media_product_type === 'REELS' && captionMatches(m.caption, ctx.item.body, 'instagram'));
    return hit ? { state: 'live', id: hit.id, url: hit.permalink ?? null } : { state: 'absent' };
  },
  /**
   * One of two ways to hand the video over. `upload` sends the checked bytes; Meta
   * documents it "only for apps that have implemented Facebook Login for Business"
   * and does not say whether ours counts. `address` lets Meta fetch the file.
   */
  async prepareBy(route, ctx) {
    const { token, user } = igAuth(ctx);
    const source = route === 'upload' ? { upload_type: 'resumable' } : { video_url: await reelDirectUrl(ctx.item) };
    const body = { media_type: 'REELS', ...source, caption: tagCaptionLinks(ctx.item.body, 'instagram'), cover_url: ctx.coverUrl ?? mediaUrlFor(ctx.item.media[0]), share_to_feed: true };
    const { id, uri } = await graphPost(`${user}/media`, token, body, 'Instagram reel container');
    if (!id) throw new Error('Instagram returned no reel container id');
    if (route === 'upload') await ruploadBytes(uri, token, ctx.bytes);
    await waitForContainerReady(GRAPH, token, id, { ...POLL, ...(ctx.sleep ? { sleep: ctx.sleep } : {}) });
    return { containerId: id };
  },
  routes: ['upload', 'address'],
  /** Nothing is visible before `publish`, so trying the second way can never post twice. */
  async prepare(ctx) {
    try {
      return await instagram.prepareBy('upload', ctx);
    } catch (first) {
      (ctx.log ?? console.log)(`social-poster: Instagram did not take the upload (${scrub(first.message, ctx.env.IG_ACCESS_TOKEN)}); giving it the address instead.`);
      return instagram.prepareBy('address', ctx).catch((second) => {
        throw new Error(`neither way worked. Upload: ${first.message}. Address: ${second.message}`, { cause: second });
      });
    }
  },
  async publish(ctx, { containerId }) {
    const { token, user } = igAuth(ctx);
    const { id } = await publishContainer(`${GRAPH}/${user}`, token, containerId, definiteAnswerOrAmbiguous('Instagram media_publish for a reel'));
    const url = await graphGet(`${id}?fields=permalink`, token).then((r) => r.permalink ?? null, () => null);
    return { id, url };
  },
  settle: settleContainer((ctx) => instagram.find(ctx)),
};

export const pageToken = ({ env }) => makeGraph({ token: env.IG_ACCESS_TOKEN }).exchangePageToken(env.FB_PAGE_ID);
const fbUrl = (id) => `https://www.facebook.com/reel/${id}`;

/** live | absent | unknown from a Page video's `status`. Anything not clearly one of the first two is unknown. */
export function facebookVideoState(status) {
  const publishing = status?.publishing_phase ?? {};
  if (publishing.publish_status === 'published' || /^complete/.test(publishing.status ?? '')) return 'live';
  const phases = [status?.uploading_phase, status?.processing_phase, publishing];
  if (phases.some((p) => p?.status === 'error') || ['error', 'expired', 'upload_failed'].includes(status?.video_status) || publishing.publish_status === 'error') return 'absent';
  return publishing.status === 'not_started' && status?.video_status === 'upload_complete' ? 'absent' : 'unknown';
}

export const facebook = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'FB_PAGE_ID']),
  async find(ctx) {
    const data = await listSince(`${ctx.env.FB_PAGE_ID}/video_reels?fields=id,description,status,created_time`, (v) => v.created_time, ctx.item, await pageToken(ctx), 'the Page');
    const hits = data.filter((v) => captionMatches(v.description, ctx.item.body, 'facebook')).map((v) => ({ id: v.id, state: facebookVideoState(v.status) }));
    const live = hits.find((h) => h.state === 'live');
    if (live) return { state: 'live', id: live.id, url: fbUrl(live.id) };
    const open = hits.find((h) => h.state === 'unknown');
    return open ? { state: 'unknown', handle: { videoId: open.id }, reason: `video ${open.id} is not clearly published or refused` } : { state: 'absent' };
  },
  async prepare(ctx) {
    const token = await pageToken(ctx);
    const start = await graphPost(`${ctx.env.FB_PAGE_ID}/video_reels`, token, { upload_phase: 'start' }, 'Facebook reel start');
    if (!start.video_id) throw new Error('Facebook returned no video id');
    await ruploadBytes(start.upload_url, token, ctx.bytes);
    return { videoId: start.video_id };
  },
  async publish(ctx, { videoId }) {
    const token = await pageToken(ctx);
    const res = await publishFetch(
      `${GRAPH}/${ctx.env.FB_PAGE_ID}/video_reels`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ upload_phase: 'finish', video_id: videoId, video_state: 'PUBLISHED', description: tagCaptionLinks(ctx.item.body, 'facebook') }),
        signal: globalThis.AbortSignal.timeout(READ_MS),
      },
      'Facebook reel finish',
    );
    const { json, text } = await parseResponse(res);
    definiteAnswerOrAmbiguous('Facebook reel finish')(res, scrub(text, token), json.success === true);
    if (!res.ok) throw new Error(`Facebook refused the reel (${res.status}): ${scrub(text, token)}`);
    // "success" only means accepted: the Page still processes the video, and can refuse it then.
    const sleep = ctx.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    for (let waited = 0; waited < POLL.timeoutMs; waited += POLL.intervalMs) {
      const { status } = await graphGet(`${videoId}?fields=status`, token).catch(() => ({}));
      const state = facebookVideoState(status);
      if (state === 'live') return { id: videoId, url: fbUrl(videoId) };
      if (state === 'absent' && status?.publishing_phase?.status !== 'not_started') throw new Error(`Facebook could not process the reel: ${JSON.stringify(status)}`);
      await sleep(POLL.intervalMs);
    }
    throw ambiguous('Facebook accepted the reel but had not published it after five minutes');
  },
  settle: (ctx, { videoId }) =>
    settled(async () => {
      const { status } = await graphGet(`${videoId}?fields=status`, await pageToken(ctx));
      const state = facebookVideoState(status);
      return { state, id: videoId, url: fbUrl(videoId), reason: `the video is ${status?.video_status ?? 'without a status'}` };
    }),
};

/** At most 9 minutes: the rest of the wait for the address is a later run's, so news is never held up long. */
const TIKTOK_TIME = { beforePostMs: 4 * 60_000, afterPostMs: 5 * 60_000 };
const LOOKUP_TIME = { beforePostMs: 2 * 60_000, afterPostMs: 2 * 60_000 };
const tiktokModule = async () => (existsSync(TIKTOK_MODULE) ? import(TIKTOK_MODULE.href) : null);

/**
 * TikTok through lib/platforms-tiktok.mjs. An unclear post is never sent again. A
 * dry run with the same key looks it up: the module returns an earlier post
 * instead of rehearsing. Finding none proves nothing, so then a person looks.
 *
 * Zernio keeps a refused post under its key, so after POST_FAILED the next try
 * gets a new one. After any other refusal the key stays.
 */
export function tiktokAdapter(load = tiktokModule) {
  const send = async (ctx, dryRun, { keyNo = 1, time = TIKTOK_TIME } = {}) => {
    const mod = await load();
    if (!mod) throw new Error('lib/platforms-tiktok.mjs is not there');
    const { item, file, env, sleep, log, isFrozen } = ctx;
    const idempotencyKey = `reel:${item.reelId}:tiktok${keyNo > 1 ? `:${keyNo}` : ''}`;
    return mod.postTikTokVideo({ videoPath: file, caption: tagCaptionLinks(item.body, 'tiktok'), idempotencyKey, dryRun }, { fetch: ctx.fetch ?? globalThis.fetch, apiKey: env.ZERNIO_API_KEY, sleep, log, isFrozen, time });
  };
  return {
    missing: async (env) => [...missingOf(['ZERNIO_API_KEY'])(env), ...((await load()) ? [] : ['scripts/social/lib/platforms-tiktok.mjs'])],
    find: async () => ({ state: 'absent' }),
    prepare: async ({ previous }) => ({ keyNo: previous?.keyNo ?? 1 }),
    rehearse: (ctx) => send(ctx, true),
    async publish(ctx, { keyNo = 1 } = {}) {
      let result;
      try {
        result = await send(ctx, false, { keyNo });
      } catch (err) {
        // Only an explicit `uncertain: false` says that nothing was posted.
        const refused = err.uncertain === false;
        throw Object.assign(new Error(`TikTok${err.code ? ` (${err.code})` : ''}: ${scrub(err.message ?? err, ctx.env.ZERNIO_API_KEY)}`, { cause: err }), {
          code: err.code,
          ambiguous: !refused,
          // Accepted, and TikTok needs a few more minutes: the normal case, not a failure.
          pending: err.code === 'ADDRESS_PENDING',
          postId: err.postId ?? null,
          nextHandle: { keyNo: refused && err.code === 'POST_FAILED' ? keyNo + 1 : keyNo },
        });
      }
      if (!result?.postId) throw ambiguous('TikTok gave no post id');
      return { id: result.postId, url: result.publicUrl ?? null };
    },
    settle: (ctx, { keyNo } = {}) =>
      settled(async () => {
        const found = await withReelFile(await downloadReel(ctx.item), (file) => send({ ...ctx, file }, true, { keyNo, time: LOOKUP_TIME }));
        return found?.postId ? { state: 'live', id: found.postId, url: found.publicUrl ?? null } : { state: 'unknown', reason: 'Zernio lists no post for this piece, which does not prove that there is none; look at the account' };
      }),
  };
}

export const reelAdapters = () => ({ instagram, facebook, tiktok: tiktokAdapter(), youtube: youtubeAdapter() });
