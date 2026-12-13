// One adapter per outlet for a reel. All have the same five calls, so the lane
// (lib/reel-lane.mjs) decides and the adapters only talk:
//
//   missing(env)          names of what is not set up; [] = ready
//   find(ctx)             is this piece already there? { state, id, url }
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
import { downloadReel, withReelFile } from './reel-store.mjs';
import { makeGraph, scrub } from './reply-sources.mjs';

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const TIKTOK_MODULE = new URL('./platforms-tiktok.mjs', import.meta.url);
const READ_MS = 60_000;
const UPLOAD_MS = 180_000;
const POLL = { timeoutMs: 300_000, intervalMs: 10_000 };

const ambiguous = (message) => Object.assign(new Error(message), { ambiguous: true });
const missingOf = (names) => (env) => names.filter((n) => !env[n]);
const sameCaption = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim() === String(b ?? '').replace(/\s+/g, ' ').trim();

async function graphGet(pathAndQuery, token) {
  const res = await fetch(`${GRAPH}/${pathAndQuery}`, { headers: { Authorization: `Bearer ${token}` }, signal: globalThis.AbortSignal.timeout(READ_MS) });
  const { json, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`Graph answered ${res.status}: ${scrub(text, token)}`);
  return json;
}

async function graphPost(path, token, body, what) {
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

async function settled(look) {
  try {
    return await look();
  } catch (err) {
    return { state: 'unknown', reason: err.message ?? String(err) };
  }
}

const igAuth = ({ env }) => ({ token: env.IG_ACCESS_TOKEN, user: env.IG_BUSINESS_ACCOUNT_ID });

export const instagram = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']),
  async find(ctx) {
    const { token, user } = igAuth(ctx);
    const { data } = await graphGet(`${user}/media?fields=id,caption,permalink,media_product_type&limit=50`, token);
    if (!Array.isArray(data)) throw new Error('Instagram returned no media list');
    const hit = data.find((m) => m.media_product_type === 'REELS' && sameCaption(m.caption, ctx.item.body));
    return hit ? { state: 'live', id: hit.id, url: hit.permalink ?? null } : { state: 'absent' };
  },
  async prepare(ctx) {
    const { token, user } = igAuth(ctx);
    const body = { media_type: 'REELS', upload_type: 'resumable', caption: ctx.item.body, cover_url: ctx.coverUrl ?? mediaUrlFor(ctx.item.media[0]), share_to_feed: true };
    const { id, uri } = await graphPost(`${user}/media`, token, body, 'Instagram reel container');
    if (!id) throw new Error('Instagram returned no reel container id');
    await ruploadBytes(uri, token, ctx.bytes);
    await waitForContainerReady(GRAPH, token, id, { ...POLL, ...(ctx.sleep ? { sleep: ctx.sleep } : {}) });
    return { containerId: id };
  },
  async publish(ctx, { containerId }) {
    const { token, user } = igAuth(ctx);
    const { id } = await publishContainer(`${GRAPH}/${user}`, token, containerId, definiteAnswerOrAmbiguous('Instagram media_publish for a reel'));
    const url = await graphGet(`${id}?fields=permalink`, token).then((r) => r.permalink ?? null, () => null);
    return { id, url };
  },
  settle: (ctx, { containerId }) =>
    settled(async () => {
      const found = await instagram.find(ctx);
      if (found.state === 'live') return found;
      const { status_code: status } = await graphGet(`${containerId}?fields=status_code`, igAuth(ctx).token);
      if (status === 'PUBLISHED') return { state: 'live', id: null, url: null };
      return ['FINISHED', 'ERROR', 'EXPIRED'].includes(status) ? { state: 'absent' } : { state: 'unknown', reason: `the container is ${status ?? 'without a status'}` };
    }),
};

const pageToken = ({ env }) => makeGraph({ token: env.IG_ACCESS_TOKEN }).exchangePageToken(env.FB_PAGE_ID);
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
    const { data } = await graphGet(`${ctx.env.FB_PAGE_ID}/video_reels?fields=id,description,status&limit=50`, await pageToken(ctx));
    if (!Array.isArray(data)) throw new Error('the Page returned no reel list');
    const hit = data.find((v) => sameCaption(v.description, ctx.item.body) && facebookVideoState(v.status) !== 'absent');
    return hit ? { state: 'live', id: hit.id, url: fbUrl(hit.id) } : { state: 'absent' };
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
        body: JSON.stringify({ upload_phase: 'finish', video_id: videoId, video_state: 'PUBLISHED', description: ctx.item.body }),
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

const tiktokModule = async () => (existsSync(TIKTOK_MODULE) ? import(TIKTOK_MODULE.href) : null);

/**
 * TikTok through lib/platforms-tiktok.mjs. An unclear post is never sent again.
 * When the error named the post, that post is read until it has its public
 * address. Otherwise a dry run with the same key looks it up: the module returns
 * an earlier post instead of rehearsing. Finding none proves nothing, so then a
 * person looks.
 *
 * Zernio keeps a refused post under its key, so after POST_FAILED the next try
 * gets a new one. After any other refusal the key stays.
 */
export function tiktokAdapter(load = tiktokModule) {
  const send = async (ctx, dryRun, { keyNo = 1 } = {}) => {
    const mod = await load();
    if (!mod) throw new Error('lib/platforms-tiktok.mjs is not there');
    const { item, file, env, sleep, log, isFrozen } = ctx;
    const idempotencyKey = `reel:${item.reelId}:tiktok${keyNo > 1 ? `:${keyNo}` : ''}`;
    return mod.postTikTokVideo({ videoPath: file, caption: item.body, idempotencyKey, dryRun }, { fetch: globalThis.fetch, apiKey: env.ZERNIO_API_KEY, sleep, log, isFrozen });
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
          postId: err.postId ?? null,
          nextHandle: { keyNo: refused && err.code === 'POST_FAILED' ? keyNo + 1 : keyNo },
        });
      }
      if (!result?.postId) throw ambiguous('TikTok gave no post id');
      return { id: result.postId, url: result.publicUrl ?? null };
    },
    settle: (ctx, { postId, keyNo } = {}) =>
      settled(async () => {
        const { env, sleep, log } = ctx;
        if (!postId) {
          const found = await withReelFile(await downloadReel(ctx.item), (file) => send({ ...ctx, file }, true, { keyNo }));
          return found?.postId ? { state: 'live', id: found.postId, url: found.publicUrl ?? null } : { state: 'unknown', reason: 'Zernio lists no post for this piece, which does not prove that there is none; look at the account' };
        }
        const read = (await load())?.readTikTokStats;
        if (!read) return { state: 'unknown', reason: 'TikTok cannot be checked from here; look at the account' };
        const { publicUrl, status } = await read({ postId }, { fetch: globalThis.fetch, apiKey: env.ZERNIO_API_KEY, sleep, log });
        return publicUrl ? { state: 'live', id: postId, url: publicUrl } : { state: 'unknown', reason: `the post is ${status ?? 'without a status'} and has no public address` };
      }),
  };
}

export const reelAdapters = () => ({ instagram, facebook, tiktok: tiktokAdapter() });
