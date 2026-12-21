// Uploads one finished reel to our YouTube channel as a Short, straight through the
// YouTube Data API v3 (owner decision 2026-12-20: no paid Zernio slot; docs/social/youtube.md),
// and reads a video's numbers back. The reel lane's adapter, with the five calls every
// reel outlet has (lib/platforms-reel.mjs), plus `notConnected` so that a lane without the
// three secrets goes on without YouTube instead of turning red.
//
// Sign-in: the refresh token from scripts/ops/youtube-auth.mjs, exchanged for an access
// token on every run (POST https://oauth2.googleapis.com/token). Upload: one resumable
// session (POST .../upload/youtube/v3/videos?uploadType=resumable), then one PUT of the bytes.
//
// One video per piece, never two: the video carries a tag made of the piece's id, and
// before any upload the channel's latest uploads are searched for that tag. Every failure
// before the PUT is definite (`uncertain: false`, nothing was created); after it only an
// answer that proves no video exists is definite. Everything else is unclear, and the lane
// settles it later by the same tag instead of uploading again.
//
// An API project Google has not audited may only upload PRIVATE videos. A video that comes
// back private although we asked for public is recorded as posted with a note (the run's
// heads-up shows it once) and is never uploaded again.
import { tagCaptionLinks } from './caption-links.mjs';

export const YOUTUBE_SECRETS = ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN'];
export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX = 5000;
/** YouTube's "Entertainment" category. */
export const YOUTUBE_CATEGORY = '24';
export const SHORTS_TAG = '#Shorts';
export const SITE_LINK = 'https://www.longlivets.com/?utm_source=youtube&utm_medium=social';
export const FAN_MADE_LINE = 'Fan-made and unofficial: Long Live is a fan timeline, not affiliated with Taylor Swift, her team or her labels.';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const API = 'https://www.googleapis.com/youtube/v3';
export const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
/** How many of the latest uploads the tag search reads. One reel a day, so far more than any retry window. */
const RECENT = 50;
const TIMEOUT = { callMs: 30_000, uploadMs: 5 * 60_000 };
const KEY_PREFIX = 'longlive-reel-';
const DEAD = new Set(['failed', 'rejected', 'deleted']);
const VIDEO_ID = /^[\w-]{6,20}$/;

/** What the lane is told when the three secrets are not all set. One line, no value. */
export const NOT_CONNECTED = `${YOUTUBE_SECRETS.join(', ')} are not all set as repo secrets; run scripts/ops/youtube-auth.mjs (docs/social/youtube.md)`;

export class YouTubeError extends Error {
  constructor(code, message, { uncertain = false, postId = null } = {}) {
    super(message);
    this.name = 'YouTubeError';
    this.code = code;
    this.uncertain = uncertain;
    this.postId = postId;
  }
}

const notConnected = (env = {}) => (YOUTUBE_SECRETS.every((name) => typeof env[name] === 'string' && env[name].trim()) ? null : NOT_CONNECTED);

/** `text` with every value in `secrets` replaced. */
export function redact(text, secrets) {
  let out = String(text ?? '');
  for (const secret of secrets) if (typeof secret === 'string' && secret.length >= 4) out = out.split(secret).join('[hidden]');
  return out;
}

/**
 * The title: the caption's first line without links, angle brackets (YouTube refuses them)
 * or a #Shorts of its own, cut at a word boundary, then " #Shorts". At most 100 characters.
 */
export function youtubeTitle(body) {
  const room = YOUTUBE_TITLE_MAX - SHORTS_TAG.length - 1;
  const clean = (line) => line.replace(/https?:\/\/\S+/g, '').replace(/[<>]/g, '').replace(/#shorts\b/gi, '').replace(/\s+/g, ' ').trim();
  let first = String(body ?? '').split('\n').map(clean).find(Boolean) ?? '';
  if (!first) first = 'Long Live: a Taylor Swift fan story';
  if (first.length > room) {
    const cut = first.slice(0, room - 1);
    const space = cut.lastIndexOf(' ');
    first = `${(space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, '')}…`;
  }
  return `${first} ${SHORTS_TAG}`;
}

/** The description: the caption with its site links tagged for YouTube, then the fan-made line and the site link. */
export function youtubeDescription(body) {
  const caption = String(tagCaptionLinks(String(body ?? ''), 'youtube')).replace(/[<>]/g, '').trim();
  const footer = `${FAN_MADE_LINE}\nMore on the site: ${SITE_LINK}`;
  const room = YOUTUBE_DESCRIPTION_MAX - footer.length - 2;
  const text = caption.length > room ? `${caption.slice(0, room - 1)}…` : caption;
  return text ? `${text}\n\n${footer}` : footer;
}

/**
 * True only when the item itself says its media is AI-made or synthetic. Our reels are our
 * own render of the site with music our own code made (docs/social/reels.md), so unknown is false.
 */
export const isSynthetic = (item) => item?.containsSyntheticMedia === true || item?.syntheticMedia === true || item?.madeWith?.aiMedia === true;

const keyOf = (item, keyNo = 1) => `${KEY_PREFIX}${item.reelId}${keyNo > 1 ? `-${keyNo}` : ''}`.toLowerCase();
const shortsUrl = (id) => `https://www.youtube.com/shorts/${id}`;

/** A small client: one access token per run, every message redacted. */
function makeClient({ env = {}, fetch = globalThis.fetch, isFrozen } = {}) {
  const secrets = YOUTUBE_SECRETS.map((name) => env[name]);
  let token = null;
  const clean = (text) => redact(text, secrets);
  const fail = (code, message, options) => new YouTubeError(code, clean(message), options);
  // A resumable session answers an unfinished upload with 308 (no Location): its PUTs must see that, not follow or refuse it.
  const call = async (url, { method = 'GET', headers = {}, body, timeoutMs = TIMEOUT.callMs, auth = true, redirect = 'error' } = {}) => {
    const response = await fetch(url, {
      method,
      headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body,
      redirect,
      signal: globalThis.AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text().catch(() => '');
    let json;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, headers: response.headers, json, text };
  };
  /** Google's error, short and without any secret. */
  const describe = (answer) => {
    const reason = answer.json?.error?.errors?.[0]?.reason ?? (typeof answer.json?.error === 'string' ? answer.json.error : null);
    const message = answer.json?.error?.message ?? answer.json?.error_description ?? '';
    return clean(`HTTP ${answer.status}${reason ? ` ${reason}` : ''}${message ? `: ${String(message).slice(0, 200)}` : ''}`);
  };
  const signIn = async () => {
    const form = new globalThis.URLSearchParams({ client_id: env.YOUTUBE_CLIENT_ID, client_secret: env.YOUTUBE_CLIENT_SECRET, refresh_token: env.YOUTUBE_REFRESH_TOKEN, grant_type: 'refresh_token' });
    let answer;
    try {
      answer = await call(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), auth: false });
    } catch (err) {
      throw fail('TOKEN_FAILED', `Google's sign-in could not be reached: ${err?.message ?? err}`);
    }
    if (answer.status !== 200 || typeof answer.json?.access_token !== 'string') {
      if (answer.json?.error === 'invalid_grant') throw fail('AUTH_REVOKED', 'Google refused the refresh token (invalid_grant): run scripts/ops/youtube-auth.mjs again (docs/social/youtube.md).');
      throw fail('TOKEN_FAILED', `Google gave no access token: ${describe(answer)}.`);
    }
    token = answer.json.access_token;
    secrets.push(token);
  };
  const get = async (path) => {
    if (!token) await signIn();
    return call(`${API}${path}`);
  };
  return { env, secrets, clean, fail, call, describe, signIn, get, isFrozen, token: () => token };
}

/** A video as the tag search needs it. */
const brief = (video) => ({
  id: video.id,
  tags: (video.snippet?.tags ?? []).map((t) => String(t).toLowerCase()),
  privacyStatus: video.status?.privacyStatus ?? null,
  uploadStatus: video.status?.uploadStatus ?? null,
  rejectionReason: video.status?.rejectionReason ?? video.status?.failureReason ?? null,
});

/** Our channel's latest uploads, newest first. Throws when they cannot be read: no answer is never "none". */
async function recentUploads(client) {
  const channels = await client.get('/channels?part=contentDetails&mine=true');
  if (channels.status !== 200 || !Array.isArray(channels.json?.items)) throw client.fail('LOOKUP_FAILED', `Our channel could not be read: ${client.describe(channels)}.`);
  if (channels.json.items.length !== 1) throw client.fail('CHANNEL_AMBIGUOUS', `The sign-in sees ${channels.json.items.length} channels, not one; refusing to choose.`);
  const uploads = channels.json.items[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (typeof uploads !== 'string' || !uploads) throw client.fail('LOOKUP_FAILED', 'Our channel names no uploads list.');
  const list = await client.get(`/playlistItems?part=contentDetails&maxResults=${RECENT}&playlistId=${encodeURIComponent(uploads)}`);
  // A channel that has never uploaded has no uploads list yet: YouTube answers 404 playlistNotFound.
  if (list.status === 404 && list.json?.error?.errors?.[0]?.reason === 'playlistNotFound') return [];
  if (list.status !== 200 || !Array.isArray(list.json?.items)) throw client.fail('LOOKUP_FAILED', `Our uploads could not be read: ${client.describe(list)}.`);
  const ids = list.json.items.map((i) => i?.contentDetails?.videoId).filter((id) => typeof id === 'string' && VIDEO_ID.test(id));
  if (!ids.length) return [];
  const videos = await client.get(`/videos?part=snippet,status&id=${ids.join(',')}`);
  if (videos.status !== 200 || !Array.isArray(videos.json?.items)) throw client.fail('LOOKUP_FAILED', `Our uploads could not be read: ${client.describe(videos)}.`);
  return videos.json.items.map(brief);
}

/** The one earlier video with this key, or null. Two are a problem a person must look at. */
async function findByKey(client, key) {
  const hits = (await recentUploads(client)).filter((v) => v.tags.includes(key));
  if (hits.length > 1) throw client.fail('DUPLICATE_VIDEOS', `${hits.length} videos on the channel carry the tag ${key}. Look at the channel.`, { uncertain: true, postId: hits[0].id });
  return hits[0] ?? null;
}

async function readBack(client, id) {
  try {
    const answer = await client.get(`/videos?part=status&id=${encodeURIComponent(id)}`);
    const video = answer.status === 200 ? answer.json?.items?.find((v) => v?.id === id) : null;
    return video ? brief(video) : null;
  } catch {
    return null;
  }
}

/** How the ledger note of a video that Google kept private begins. The reach alarm reads it, so it is one constant. */
export const PRIVATE_NOTE = 'uploaded but PRIVATE:';
/** True for the note of a post that Google locked to private: nobody can see it, so its 0 views say nothing. */
export const isPrivateNote = (note) => typeof note === 'string' && note.startsWith(PRIVATE_NOTE);

/** The ledger note for a video that is not public, or undefined when it is. */
export function privacyNote(video) {
  if (!video) return 'uploaded, but its privacy could not be read back. Look at YouTube Studio; it is not uploaded again';
  if (DEAD.has(video.uploadStatus)) return `uploaded, but YouTube ${video.uploadStatus} it${video.rejectionReason ? ` (${video.rejectionReason})` : ''}. It is not uploaded again; look at YouTube Studio`;
  if (video.privacyStatus === 'public') return undefined;
  if (video.privacyStatus === 'private') return `${PRIVATE_NOTE} YouTube keeps every upload from an API project it has not audited private, until the owner's YouTube API Services audit passes (docs/social/youtube.md). It is not uploaded again; once the audit passes, make it public in YouTube Studio`;
  return `uploaded as "${video.privacyStatus ?? 'unknown'}", not public. It is not uploaded again; look at YouTube Studio`;
}

/** A finished video as the lane records it. `read` is what was read back; null when that failed. */
const asResult = (id, read) => {
  const note = privacyNote(read);
  return { id, url: shortsUrl(id), ...(note ? { note } : {}) };
};

/** The session address must be Google's own upload host; the bytes go nowhere else. */
function sessionOf(client, answer) {
  const location = answer.headers?.get?.('location');
  let url;
  try {
    url = new URL(location);
  } catch {
    throw client.fail('UPLOAD_FAILED', `YouTube opened no upload session: ${client.describe(answer)}.`);
  }
  if (url.protocol !== 'https:' || !['www.googleapis.com', 'youtube.googleapis.com'].includes(url.hostname) || !url.pathname.startsWith('/upload/')) throw client.fail('UPLOAD_REFUSED', 'YouTube named an upload address that is not its own upload host.');
  return url.toString();
}

/** PUTs the bytes. Returns the created video; throws definite only when no video can exist. */
async function sendBytes(client, session, bytes) {
  let put;
  try {
    put = await client.call(session, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes, timeoutMs: TIMEOUT.uploadMs, redirect: 'manual' });
  } catch {
    put = null;
  }
  if (put && put.status >= 200 && put.status < 300) {
    if (typeof put.json?.id === 'string' && VIDEO_ID.test(put.json.id)) return put.json;
    throw client.fail('NO_VIDEO_ID', 'YouTube took the upload but named no video. A later run looks for it by its tag; it is not uploaded again.', { uncertain: true });
  }
  if (put && put.status >= 400 && put.status < 500 && put.status !== 408) throw client.fail('UPLOAD_REFUSED', `YouTube refused the upload, no video was made: ${client.describe(put)}.`);
  // No answer, a 408 or a 5xx: ask the session whether it finished.
  let probe;
  try {
    probe = await client.call(session, { method: 'PUT', headers: { 'Content-Range': `bytes */${bytes.length}` }, body: '', redirect: 'manual' });
  } catch {
    probe = null;
  }
  if (probe && probe.status >= 200 && probe.status < 300 && typeof probe.json?.id === 'string' && VIDEO_ID.test(probe.json.id)) return probe.json;
  const range = probe?.headers?.get?.('range') ?? '';
  const end = Number(/bytes=0-(\d+)/.exec(range)?.[1] ?? -1);
  if (probe?.status === 308 && end < bytes.length - 1) throw client.fail('UPLOAD_INCOMPLETE', 'The upload did not finish, so YouTube made no video.');
  throw client.fail('UPLOAD_UNCLEAR', `The upload got no clear answer (${put ? client.describe(put) : 'no answer'}). A later run looks for it by its tag; it is not uploaded again.`, { uncertain: true });
}

/**
 * Uploads `bytes` as a Short for reel `item`. Returns `{ id, url, note? }`; throws YouTubeError.
 * `deps`: `{ env, fetch, isFrozen }`.
 */
export async function postYouTubeShort({ item, bytes, keyNo = 1 }, deps = {}) {
  const client = makeClient(deps);
  const key = keyOf(item, keyNo);
  let session;
  try {
    if (!bytes?.length) throw client.fail('INVALID_VIDEO', 'There is no video to post.');
    if (typeof item?.reelId !== 'string' || !item.reelId) throw client.fail('INVALID_INPUT', 'The piece has no reelId.');
    if (notConnected(client.env)) throw client.fail('NOT_CONNECTED', NOT_CONNECTED);
    await client.signIn();
    const earlier = await findByKey(client, key);
    if (earlier) {
      if (DEAD.has(earlier.uploadStatus)) throw client.fail('VIDEO_REJECTED', `The earlier upload of this piece was ${earlier.uploadStatus} by YouTube${earlier.rejectionReason ? ` (${earlier.rejectionReason})` : ''}. It is not uploaded again; look at YouTube Studio.`, { postId: earlier.id });
      return asResult(earlier.id, earlier);
    }
    const metadata = {
      snippet: { title: youtubeTitle(item.body), description: youtubeDescription(item.body), tags: [key, 'Taylor Swift', 'fan made'], categoryId: YOUTUBE_CATEGORY },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: isSynthetic(item) },
    };
    const frozen = await Promise.resolve(client.isFrozen?.()).catch(() => 'unknown');
    if (frozen) throw client.fail('FROZEN', frozen === true ? 'SOCIAL_FREEZE is set: nothing is uploaded.' : 'SOCIAL_FREEZE could not be read, so nothing is uploaded.');
    const opened = await client.call(UPLOAD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(bytes.length), 'X-Upload-Content-Type': 'video/mp4' },
      body: JSON.stringify(metadata),
    });
    if (opened.status !== 200) throw client.fail('UPLOAD_FAILED', `YouTube opened no upload session: ${client.describe(opened)}.`);
    session = sessionOf(client, opened);
    client.secrets.push(session);
  } catch (err) {
    // Nothing has been sent that could become a video.
    if (err instanceof YouTubeError) throw err;
    throw client.fail('BEFORE_UPLOAD', `Stopped before the upload, nothing was made: ${err?.message ?? err}`);
  }
  const video = await sendBytes(client, session, bytes);
  // Read back what YouTube made of it; the upload's own answer when that read fails.
  return asResult(video.id, (await readBack(client, video.id)) ?? (video.status?.privacyStatus ? brief(video) : null));
}

/** One video's numbers: views, likes, comments; YouTube offers no share count. */
export async function readYouTubeStats({ postId } = {}, deps = {}) {
  const client = makeClient(deps);
  if (typeof postId !== 'string' || !VIDEO_ID.test(postId)) throw client.fail('INVALID_INPUT', 'postId is missing or malformed.');
  if (notConnected(client.env)) throw client.fail('NOT_CONNECTED', NOT_CONNECTED);
  const answer = await client.get(`/videos?part=statistics&id=${encodeURIComponent(postId)}`);
  if (answer.status !== 200 || !Array.isArray(answer.json?.items)) throw client.fail('STATS_FAILED', `The numbers could not be read: ${client.describe(answer)}.`);
  const video = answer.json.items.find((v) => v?.id === postId);
  if (!video) throw client.fail('WRONG_POST', `YouTube lists no video ${postId}.`);
  const read = (name) => {
    const n = Number(video.statistics?.[name]);
    return video.statistics?.[name] !== undefined && Number.isFinite(n) ? n : null;
  };
  return { postId, publicUrl: shortsUrl(postId), status: 'synced', views: read('viewCount'), likes: read('likeCount'), comments: read('commentCount'), shares: null };
}

/** The reel lane's adapter (lib/platforms-reel.mjs). `deps.fetch` replaces the network in tests. */
export function youtubeAdapter(deps = {}) {
  const using = (ctx) => ({ env: ctx.env, fetch: ctx.fetch ?? deps.fetch ?? globalThis.fetch, isFrozen: ctx.isFrozen });
  const hide = (env, text) => redact(text, YOUTUBE_SECRETS.map((name) => env?.[name]));
  return {
    /** A reason when the three secrets are not set: the lane then goes on without YouTube, quietly. */
    notConnected,
    async missing(env) {
      return notConnected(env) ? [NOT_CONNECTED] : [];
    },
    // The tag search inside the upload finds an earlier one, so nothing is looked for here.
    find: async () => ({ state: 'absent' }),
    prepare: async ({ previous }) => ({ keyNo: previous?.keyNo ?? 1 }),
    async publish(ctx, { keyNo = 1 } = {}) {
      let result;
      try {
        result = await postYouTubeShort({ item: ctx.item, bytes: ctx.bytes, keyNo }, using(ctx));
      } catch (err) {
        const refused = err?.uncertain === false;
        throw Object.assign(new Error(`YouTube${err?.code ? ` (${err.code})` : ''}: ${hide(ctx.env, err?.message ?? err)}`), {
          code: err?.code,
          ambiguous: !refused,
          postId: err?.postId ?? null,
          nextHandle: { keyNo },
        });
      }
      if (!result?.id) throw Object.assign(new Error('YouTube gave no video id'), { ambiguous: true });
      return result;
    },
    async settle(ctx, { keyNo, postId } = {}) {
      try {
        const client = makeClient(using(ctx));
        await client.signIn();
        const video = postId && VIDEO_ID.test(postId) ? await readBack(client, postId) : await findByKey(client, keyOf(ctx.item, keyNo));
        if (!video) return { state: 'unknown', reason: 'the channel shows no video with this piece\'s tag, which does not prove there is none; look at the channel' };
        if (DEAD.has(video.uploadStatus)) return { state: 'unknown', reason: `YouTube ${video.uploadStatus} the upload; look at YouTube Studio` };
        return { state: 'live', ...asResult(video.id, video) };
      } catch (err) {
        return { state: 'unknown', reason: hide(ctx.env, err?.message ?? err) };
      }
    },
  };
}
