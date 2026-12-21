// The video send paths (issue #7318, docs/decisions.md 2026-12-02): one
// library video as an Instagram Reel, or as an X post through the chunked
// media upload. lib/platforms.mjs stays images-only and refuses a video.
//
// Built to the platforms' documentation as read on 2026-12-02:
//  - Instagram: POST /{ig-user-id}/media with media_type=REELS, video_url,
//    caption, share_to_feed; poll the container's status_code to FINISHED;
//    POST /media_publish. `alt_text` is documented as "Reels and stories are
//    not supported", so none is sent.
//    https://developers.facebook.com/docs/instagram-platform/content-publishing
//    https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
//  - X: video is chunked-only, on dedicated v2 paths (the command=INIT style
//    is the previous protocol): POST /2/media/upload/initialize (JSON),
//    POST /2/media/upload/{id}/append (multipart), POST .../{id}/finalize,
//    GET /2/media/upload?command=STATUS&media_id= until processing_info.state
//    is succeeded, then POST /2/tweets. OAuth 1.0a user context is accepted.
//    https://docs.x.com/x-api/media/quickstart/media-upload-chunked
//
// Every call here except the last one happens BEFORE anything is published, so
// a failure in it is safe to retry and, once the retries are spent, safe to
// answer with the poster still (post-queue.mjs). The last call on each
// platform is the shared publish call in lib/platforms.mjs, which alone can
// raise an `ambiguous` error — and for a video it raises one on more than a
// transport failure: see definiteAnswerOrAmbiguous below.

import { oauth1Header } from './oauth1.mjs';
import { tagCaptionLinks } from './caption-links.mjs';
import { waitForContainerReady } from './ig-container.mjs';
import { isLfsPointerBuffer } from './lfs-pointer.mjs';
import { GRAPH_VERSION, createTweet, parseResponse, publishContainer } from './platforms.mjs';
import { mediaUrlFor } from './queue.mjs';
import { isVideoItem } from './video-item.mjs';

/**
 * Reels container poll bounds. A Reel is fetched and transcoded by Meta, which
 * can outlast an image's 90s ceiling; Meta's guidance is to query "once per
 * minute, for no more than 5 minutes", and these are those numbers.
 * Overridable through `options`, like the image poll.
 */
export const REELS_POLL_DEFAULTS = { timeoutMs: 300_000, intervalMs: 60_000 };

const X_MEDIA_UPLOAD_URL = 'https://api.x.com/2/media/upload';
const X_MEDIA_METADATA_URL = 'https://api.x.com/2/media/metadata';
/** X recommends chunks of at most 5MB (8MB is the server limit); its examples use 4MB. */
export const X_VIDEO_CHUNK_BYTES = 4 * 1024 * 1024;
export const X_PROCESSING_TIMEOUT_MS = 300_000;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function requireVideo(item, platform) {
  if (!isVideoItem(item)) throw new Error(`${platform} video post needs exactly one library video in \`media\`.`);
}

/**
 * Reads the platform's answer to a video's FINAL publish call; handed to the
 * shared publish calls in lib/platforms.mjs as their `inspect` hook. A failed
 * video is answered with a DIFFERENT post (the poster still), so anything short
 * of a definite "no" has to stop the item. Only a 4xx carrying a parsed JSON
 * error is a rejection, which may retry and then fall back. A 5xx, an empty or
 * unparseable body on any status, or a 2xx with no post id can all mean the
 * Reel or the tweet is live, so each is raised as `ambiguous`, exactly like a
 * transport failure: no retry, no poster, straight to social/failed/.
 */
export function definiteAnswerOrAmbiguous(call) {
  return (res, text, postId) => {
    if (res.ok && postId) return;
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    const parsedError = parsed !== null && typeof parsed === 'object' && Object.keys(parsed).length > 0;
    if (res.status >= 400 && res.status < 500 && parsedError) return;
    const err = new Error(`${call} answered ${res.status} with ${text ? `"${String(text).slice(0, 300)}"` : 'an empty body'} — not a definite rejection, so the video may be live.`);
    err.ambiguous = true;
    throw err;
  };
}

/** Publishes `item`'s library video as an Instagram Reel shared to the feed. Returns `{ id, url }`. */
export async function postVideoToInstagram(item, creds, mediaBaseUrl, options = {}) {
  requireVideo(item, 'Instagram');
  const graphRoot = `https://graph.facebook.com/${GRAPH_VERSION}`;
  const base = `${graphRoot}/${creds.igUserId}`;
  const res = await fetch(`${base}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      media_type: 'REELS',
      video_url: mediaUrlFor(item.media[0], mediaBaseUrl),
      caption: tagCaptionLinks(item.body, 'instagram'),
      share_to_feed: true,
      access_token: creds.accessToken,
    }),
  });
  const { json: body, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`Instagram Reels container failed: ${text}`);
  if (!body.id) throw new Error(`Instagram Reels container returned ${res.status} with no id: ${text}`);
  await waitForContainerReady(graphRoot, creds.accessToken, body.id, { ...REELS_POLL_DEFAULTS, ...options });
  return publishContainer(base, creds.accessToken, body.id, definiteAnswerOrAmbiguous('Instagram media_publish for a Reel'));
}

/** One OAuth 1.0a user-context call to X's media API. Query `params` are signed; JSON and multipart bodies never are. */
async function xMediaCall(method, url, creds, { params, json, form } = {}) {
  const header = oauth1Header({
    method,
    url,
    consumerKey: creds.apiKey,
    consumerSecret: creds.apiKeySecret,
    token: creds.accessToken,
    tokenSecret: creds.accessTokenSecret,
    ...(params ? { params } : {}),
  });
  const res = await fetch(params ? `${url}?${new globalThis.URLSearchParams(params)}` : url, {
    method,
    headers: { Authorization: header, ...(json ? { 'Content-Type': 'application/json' } : {}) },
    ...(json ? { body: JSON.stringify(json) } : form ? { body: form } : {}),
  });
  return { res, ...(await parseResponse(res)) };
}

async function waitForXProcessing(mediaId, firstInfo, creds, { timeoutMs = X_PROCESSING_TIMEOUT_MS, sleep = defaultSleep, now = () => Date.now() }) {
  const deadline = now() + timeoutMs;
  let info = firstInfo;
  // No processing_info at all means the media is ready to attach.
  while (info && info.state !== 'succeeded') {
    if (info.state === 'failed') throw new Error(`X video processing failed for media ${mediaId}: ${JSON.stringify(info)}`);
    if (now() >= deadline) {
      throw new Error(`X video ${mediaId} was still "${info.state}" after ${Math.round(timeoutMs / 1000)}s of processing — giving up before the post.`);
    }
    const waitSecs = Number(info.check_after_secs);
    await sleep((Number.isFinite(waitSecs) ? Math.min(Math.max(waitSecs, 0), 30) : 5) * 1000);
    const { res, json, text } = await xMediaCall('GET', X_MEDIA_UPLOAD_URL, creds, { params: { command: 'STATUS', media_id: mediaId } });
    if (!res.ok) throw new Error(`X video STATUS check failed for media ${mediaId} (${res.status}): ${text}`);
    info = json.data?.processing_info;
  }
}

/** Uploads `item`'s library video to X in chunks and waits for processing. Returns the media id. */
async function uploadXVideo(item, creds, mediaBaseUrl, options) {
  const videoUrl = mediaUrlFor(item.media[0], mediaBaseUrl);
  const fetched = await fetch(videoUrl);
  if (!fetched.ok) throw new Error(`X video fetch failed for ${videoUrl} (${fetched.status}) — is it merged yet?`);
  const bytes = Buffer.from(await fetched.arrayBuffer());
  if (bytes.length === 0 || isLfsPointerBuffer(bytes)) throw new Error(`X video fetch for ${videoUrl} did not return the video file (${bytes.length} bytes).`);

  const init = await xMediaCall('POST', `${X_MEDIA_UPLOAD_URL}/initialize`, creds, {
    json: { media_type: 'video/mp4', total_bytes: bytes.length, media_category: 'tweet_video' },
  });
  if (!init.res.ok) throw new Error(`X video INIT failed (${init.res.status}): ${init.text}`);
  const mediaId = init.json.data?.id;
  if (!mediaId) throw new Error(`X video INIT returned ${init.res.status} with no data.id: ${init.text}`);

  const chunkBytes = options.chunkBytes ?? X_VIDEO_CHUNK_BYTES;
  for (let offset = 0, segment = 0; offset < bytes.length; offset += chunkBytes, segment += 1) {
    const form = new FormData();
    form.append('segment_index', String(segment));
    form.append('media', new Blob([bytes.subarray(offset, offset + chunkBytes)], { type: 'application/octet-stream' }), 'chunk');
    const append = await xMediaCall('POST', `${X_MEDIA_UPLOAD_URL}/${mediaId}/append`, creds, { form });
    if (!append.res.ok) throw new Error(`X video APPEND failed at segment ${segment} (${append.res.status}): ${append.text}`);
  }

  const finalize = await xMediaCall('POST', `${X_MEDIA_UPLOAD_URL}/${mediaId}/finalize`, creds);
  if (!finalize.res.ok) throw new Error(`X video FINALIZE failed (${finalize.res.status}): ${finalize.text}`);
  await waitForXProcessing(mediaId, finalize.json.data?.processing_info, creds, options);
  return mediaId;
}

/**
 * Alt text for the uploaded video. X's metadata reference does not say which
 * media types take alt text, so this is best-effort: a refusal is logged and
 * the post goes ahead, where an image's alt-text failure stops the post.
 */
async function trySetXVideoAltText(mediaId, altText, creds) {
  try {
    const { res, text } = await xMediaCall('POST', X_MEDIA_METADATA_URL, creds, { json: { id: mediaId, metadata: { alt_text: { text: altText } } } });
    if (!res.ok) console.warn(`social-poster: X did not accept alt text for video ${mediaId} (${res.status}): ${text} — posting without it.`);
  } catch (err) {
    console.warn(`social-poster: X alt-text call for video ${mediaId} failed: ${err.message ?? err} — posting without it.`);
  }
}

/**
 * Posts `item`'s library video to X. `options`: `timeoutMs` / `sleep` / `now`
 * for the processing poll and `chunkBytes`, all for tests. Returns `{ id, url }`.
 */
export async function postVideoToX(item, creds, mediaBaseUrl, options = {}) {
  requireVideo(item, 'X');
  const mediaId = await uploadXVideo(item, creds, mediaBaseUrl, options);
  if (item.altText?.[0]) await trySetXVideoAltText(mediaId, item.altText[0], creds);
  return createTweet({ text: tagCaptionLinks(item.body, 'x'), media: { media_ids: [mediaId] } }, creds, definiteAnswerOrAmbiguous('X tweet create for a video'));
}
