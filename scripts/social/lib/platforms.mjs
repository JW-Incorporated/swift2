// One function per platform: takes a queue item + credentials, returns
// { id, url }. Each throws on any non-2xx response with the response body
// included, so failures are legible in the Action log and in the item's
// lastError field.

import { oauth1Header } from './oauth1.mjs';
import { waitForContainerReady } from './ig-container.mjs';
import { mediaUrlFor } from './queue.mjs';
import { tagCaptionLinks } from './caption-links.mjs';

export const GRAPH_VERSION = 'v25.0';

// X (Twitter) caps a single tweet at 4 photos — the v1.1 media/upload
// endpoint itself doesn't enforce this (it'll happily accept a 5th upload),
// the v2 tweet create call rejects it, so we check up front rather than
// burning 4 real uploads before finding out.
export const MAX_X_IMAGES = 4;

const X_UPLOAD_URL = 'https://upload.twitter.com/1.1/media/upload.json';
const X_TWEET_URL = 'https://api.twitter.com/2/tweets';
const X_MEDIA_METADATA_URL = 'https://upload.twitter.com/1.1/media/metadata/create.json';

const MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

/** Best-effort content-type from a media path's extension, for the multipart upload. */
export function mimeTypeFor(mediaPath) {
  const ext = String(mediaPath).split('.').pop()?.toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

const STILL_IMAGE_RE = /\.(?:png|jpe?g)$/i;

/**
 * Belt and braces for video (#7318): every image path in this file sends
 * stills only. A library video is sent by lib/platforms-video.mjs; if one ever
 * reaches an image call (a missed dispatch, an edited item, a gate that let
 * something through) it is refused here, before any request, instead of being
 * handed to Instagram as `image_url` or to X's simple image upload.
 */
function assertStillImage(mediaPathOrUrl, where) {
  if (!STILL_IMAGE_RE.test(String(mediaPathOrUrl).split(/[?#]/)[0])) {
    throw new Error(`${where}: refusing to send ${JSON.stringify(String(mediaPathOrUrl))} as an image — only .png/.jpg/.jpeg files go down the image path.`);
  }
}

/**
 * Reads a response body as text once, then best-effort JSON-parses it.
 * Added 2026-08-11 (Codex review round 1 on PR #1900): every error path here
 * used to do `res.json().catch(() => ({}))`, which silently discarded the
 * raw response text the moment a platform returned something non-JSON (an
 * HTML error page, a plain-text rate-limit message) — the resulting error
 * said only `{}`, useless for debugging. `text` is always kept for error
 * messages; `json` is `{}` when parsing fails, so existing `json.foo` field
 * reads stay safe.
 */
export async function parseResponse(res) {
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    // Not JSON — `text` still carries the real body for the error message.
  }
  return { json, text };
}

/**
 * Wraps a fetch() call at the actual publish moment — the request whose
 * failure means "we don't know if this landed," not "we know it didn't."
 * Only used around X's tweet-create call and Instagram's media_publish call
 * (see their call sites below); every OTHER fetch in this file (media
 * uploads, container creation) happens before anything is actually posted,
 * so a failure there is unambiguous — nothing shipped, safe to retry.
 *
 * A network-level throw here (DNS failure, connection reset, timeout) means
 * the request may have reached the platform and actually posted even though
 * this process never saw a response — tagging the error `ambiguous: true`
 * lets post-queue.mjs's catch handler refuse to auto-retry it. Retrying an
 * ambiguous publish failure into a duplicate live post is the exact
 * mechanism behind the real 2026-07-17 triple-post incident (see
 * post-queue.mjs's header).
 *
 * A response that DID come back (even a non-2xx one) is NOT ambiguous —
 * the platform told us definitively what happened, so the normal
 * `!res.ok` handling below covers it with a safe-to-retry error.
 */
export async function publishFetch(url, opts, label) {
  try {
    return await fetch(url, opts);
  } catch (err) {
    const e = new Error(`${label}: transport failure, response unknown (request may have already landed) — ${err.message ?? err}`);
    e.ambiguous = true;
    throw e;
  }
}

/**
 * Uploads one image to X's v1.1 media endpoint (simple, non-chunked upload —
 * fine for the still-photo sizes this pipeline ever queues; a video takes the
 * chunked flow in lib/platforms-video.mjs and is refused here) and returns the
 * resulting media_id_string to attach to the tweet.
 *
 * Deliberately multipart/form-data, not the alternate `media_data` (base64
 * in an x-www-form-urlencoded body) shape: OAuth1 only signs
 * x-www-form-urlencoded bodies, so `media_data` would need the full base64
 * payload folded into the signature base string — correct but needlessly
 * expensive for a multi-hundred-KB image. A multipart body's fields are
 * never part of the OAuth1 signature (per spec), so the Authorization header
 * here signs no body params at all, same as the plain POST /2/tweets below.
 *
 * Not wrapped in publishFetch — an upload failure here means the image never
 * attached to anything visible; nothing was posted, so it's always safe to
 * retry the whole item (the retry re-uploads cleanly, X doesn't care that an
 * earlier attempt's upload is now orphaned).
 */
async function uploadXMedia(mediaPath, creds, mediaBaseUrl) {
  assertStillImage(mediaPath, 'X image upload');
  const imageUrl = mediaUrlFor(mediaPath, mediaBaseUrl);
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) throw new Error(`X media fetch failed for ${imageUrl} (${imgRes.status}) — is it merged AND deployed yet?`);
  const bytes = Buffer.from(await imgRes.arrayBuffer());

  const header = oauth1Header({
    method: 'POST',
    url: X_UPLOAD_URL,
    consumerKey: creds.apiKey,
    consumerSecret: creds.apiKeySecret,
    token: creds.accessToken,
    tokenSecret: creds.accessTokenSecret,
  });
  const form = new FormData();
  form.append('media', new Blob([bytes], { type: mimeTypeFor(mediaPath) }), mediaPath.split('/').pop());
  // No Content-Type header set manually — fetch derives it (with the
  // multipart boundary) from the FormData body itself.
  const res = await fetch(X_UPLOAD_URL, { method: 'POST', headers: { Authorization: header }, body: form });
  const { json: body, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`X media upload failed for ${mediaPath} (${res.status}): ${text}`);
  if (!body.media_id_string) throw new Error(`X media upload for ${mediaPath} returned ${res.status} with no media_id_string: ${text}`);
  return body.media_id_string;
}

/**
 * Attaches alt text to an already-uploaded X media item (docs/social/RULINGS-SOCIAL.md
 * A3/B2 — alt text is now a required schema field). Not wrapped in
 * publishFetch: nothing has been posted yet at this point (the media is
 * uploaded but not attached to a tweet), so a failure here is always safe
 * to retry the whole item. Thrown, not swallowed — an alt-text call that
 * silently failed would ship an inaccessible image with no record of why.
 * OAuth1 signs no body params here either (JSON body, same convention as
 * the tweet-create call below).
 */
async function setXMediaAltText(mediaId, altText, creds) {
  const header = oauth1Header({
    method: 'POST',
    url: X_MEDIA_METADATA_URL,
    consumerKey: creds.apiKey,
    consumerSecret: creds.apiKeySecret,
    token: creds.accessToken,
    tokenSecret: creds.accessTokenSecret,
  });
  const res = await fetch(X_MEDIA_METADATA_URL, {
    method: 'POST',
    headers: { Authorization: header, 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_id: mediaId, alt_text: { text: altText } }),
  });
  if (!res.ok) {
    const { text } = await parseResponse(res);
    throw new Error(`X media alt-text (media/metadata/create) failed for media_id ${mediaId} (${res.status}): ${text}`);
  }
}

/**
 * Posts a tweet via X's v2 API (OAuth1 user context). Text-only when the
 * item has no `media`; otherwise uploads each image (up to MAX_X_IMAGES) via
 * the v1.1 media endpoint first and attaches the resulting media_ids —
 * mirrors postToInstagram's convention of fetching from `mediaBaseUrl` + the
 * item's relative path, so an X image post has the exact same "must be
 * merged AND deployed before scheduledAt" requirement as Instagram.
 */
export async function postToX(item, creds, mediaBaseUrl) {
  if (item.media?.length > MAX_X_IMAGES) {
    throw new Error(`X posts support at most ${MAX_X_IMAGES} images (this draft has ${item.media.length}).`);
  }

  for (const mediaPath of item.media ?? []) assertStillImage(mediaPath, 'X image upload');

  const payload = { text: tagCaptionLinks(item.body, 'x') };
  if (item.media?.length) {
    const mediaIds = [];
    for (const [i, mediaPath] of item.media.entries()) {
      const mediaId = await uploadXMedia(mediaPath, creds, mediaBaseUrl);
      const altText = item.altText?.[i];
      if (altText) await setXMediaAltText(mediaId, altText, creds);
      mediaIds.push(mediaId);
    }
    payload.media = { media_ids: mediaIds };
  }
  return createTweet(payload, creds);
}

/**
 * The tweet-create call itself, shared with the video path
 * (lib/platforms-video.mjs), which alone passes `inspect` to read the answer
 * more strictly. No image caller passes it.
 */
export async function createTweet(payload, creds, inspect) {
  const header = oauth1Header({
    method: 'POST',
    url: X_TWEET_URL,
    consumerKey: creds.apiKey,
    consumerSecret: creds.apiKeySecret,
    token: creds.accessToken,
    tokenSecret: creds.accessTokenSecret,
  });
  // The actual publish moment — see publishFetch's docstring for why this
  // one (and only this one, on the X side) is wrapped.
  const res = await publishFetch(
    X_TWEET_URL,
    { method: 'POST', headers: { Authorization: header, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    'X tweet create',
  );
  const { json: body, text } = await parseResponse(res);
  inspect?.(res, text, body?.data?.id);
  if (!res.ok) throw new Error(`X post failed (${res.status}): ${text}`);
  if (!body?.data?.id) throw new Error(`X post returned ${res.status} with no data.id: ${text}`);
  return { id: body.data.id, url: `https://x.com/longlivetscom/status/${body.data.id}` };
}

/**
 * Posts to Instagram via the Graph API's Content Publishing flow. Requires
 * each media file to already be reachable at a public URL — this repo hosts
 * queued images under apps/web/public/social/**, so `mediaBaseUrl` (the live
 * site origin) + the item's relative path is what Graph API fetches from.
 * That means a queued image needs its PR merged and deployed before its
 * scheduled time — see docs/social/pipeline.md. post-queue.mjs HEAD-checks
 * that before spending an attempt (lib/preflight.mjs).
 *
 * FIXED — #1897 (2026-08-11): every container is now polled to `FINISHED`
 * before it is used, which is the Content Publishing API's actual contract —
 * /media only *starts* Meta's fetch+transcode of the image; publishing
 * before it finishes is what produced error 9007/2207027 and killed
 * social/failed/2026-07-27-all-too-well-scarf-metaphor-ig.json. See
 * lib/ig-container.mjs for the full why, including the trap that the error
 * carries `is_transient: false` while its own user-facing message says to
 * wait. The carousel path needs the wait TWICE: once per child container
 * before the parent can reference it, and once on the parent before
 * /media_publish.
 *
 * `options` is forwarded to the container poller (timeoutMs / intervalMs /
 * fetchImpl / sleep), which is how tests drive this with no network and no
 * real clock.
 */
export async function postToInstagram(item, creds, mediaBaseUrl, options = {}) {
  if (!item.media?.length) throw new Error('Instagram posts require at least one image in `media`.');
  for (const mediaPath of item.media) assertStillImage(mediaPath, 'Instagram image container');

  const graphRoot = `https://graph.facebook.com/${GRAPH_VERSION}`;
  const base = `${graphRoot}/${creds.igUserId}`;
  // The status read is on the CONTAINER's own node, not under the IG user id
  // that /media and /media_publish hang off — hence graphRoot, not base.
  const awaitReady = (id) => waitForContainerReady(graphRoot, creds.accessToken, id, options);

  if (item.media.length === 1) {
    const containerId = await createImageContainer(base, creds.accessToken, mediaUrlFor(item.media[0], mediaBaseUrl), tagCaptionLinks(item.body, 'instagram'), false, item.altText?.[0]);
    await awaitReady(containerId);
    return publishContainer(base, creds.accessToken, containerId);
  }

  // Carousel: one child container per image, then a parent carousel container.
  // Verified against the Graph API v25.0 Content Publishing reference
  // (2026-09, docs/social/RULINGS-SOCIAL.md A3/B2): `alt_text` was added to
  // POST /{ig-user-id}/media for image posts (2025-03-24) and is accepted
  // on carousel child containers the same as a single-image container.
  const childIds = [];
  for (const [i, path] of item.media.entries()) {
    const childId = await createImageContainer(base, creds.accessToken, mediaUrlFor(path, mediaBaseUrl), null, true, item.altText?.[i]);
    await awaitReady(childId);
    childIds.push(childId);
  }
  const parentRes = await fetch(`${base}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      media_type: 'CAROUSEL',
      children: childIds,
      caption: tagCaptionLinks(item.body, 'instagram'),
      access_token: creds.accessToken,
    }),
  });
  const { json: parentBody, text: parentText } = await parseResponse(parentRes);
  if (!parentRes.ok) throw new Error(`Instagram carousel container failed: ${parentText}`);
  if (!parentBody.id) throw new Error(`Instagram carousel container returned ${parentRes.status} with no id: ${parentText}`);
  await awaitReady(parentBody.id);
  return publishContainer(base, creds.accessToken, parentBody.id);
}

/** Not wrapped in publishFetch — a container isn't visible/published yet, so a
 * failure here is always safe to retry (nothing shipped). */
async function createImageContainer(base, accessToken, imageUrl, caption, isCarouselItem = false, altText = undefined) {
  assertStillImage(imageUrl, 'Instagram image container');
  const payload = { image_url: imageUrl, access_token: accessToken };
  if (caption) payload.caption = caption;
  if (isCarouselItem) payload.is_carousel_item = true;
  if (altText) payload.alt_text = altText;
  const res = await fetch(`${base}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const { json: body, text } = await parseResponse(res);
  if (!res.ok) throw new Error(`Instagram media container failed: ${text}`);
  if (!body.id) throw new Error(`Instagram media container returned ${res.status} with no id: ${text}`);
  return body.id;
}

/** The actual publish moment for Instagram — wrapped in publishFetch (see its
 * docstring): a transport failure here means we don't know if the post went
 * live. `inspect` is the video path's stricter reading of the answer (see
 * createTweet); no image caller passes it. */
export async function publishContainer(base, accessToken, creationId, inspect) {
  const res = await publishFetch(
    `${base}/media_publish`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creation_id: creationId, access_token: accessToken }) },
    'Instagram media_publish',
  );
  const { json: body, text } = await parseResponse(res);
  inspect?.(res, text, body.id);
  if (!res.ok) throw new Error(`Instagram publish failed: ${text}`);
  if (!body.id) throw new Error(`Instagram publish returned ${res.status} with no id: ${text}`);
  return { id: body.id, url: `https://www.instagram.com/longlivetscom/` };
}

/**
 * Posts to the linked Facebook Page's own feed. This is a genuinely separate
 * post, not a cross-post flag — Instagram's Graph API has no "also share to
 * Facebook" parameter for automated posts (that toggle is native-app-only),
 * so an Instagram publish and a Facebook Page publish are always two
 * independent API calls. `creds.accessToken` must be a PAGE access token (the
 * poster exchanges IG_ACCESS_TOKEN for one): with a user token Graph answers
 * "(#200) ... publish_actions ... has been deprecated" even when that token
 * carries `pages_manage_posts` (#5820). The user token still needs that scope.
 *
 * Not wrapped in publishFetch: post-queue.mjs's crosspostToFacebook() already
 * never retries this on failure (a Facebook failure is logged and dropped,
 * the Instagram post it rode in on already succeeded). The message still keeps
 * the two apart, because a person reads it: only a 4xx is a refusal. A timeout,
 * a dropped connection, a 5xx or an answer without an id may have posted. The
 * request is time-bounded: the caller records the Instagram post only after
 * this returns, so a hang here must not outlive the run.
 */
export async function postToFacebookPage(item, creds, mediaBaseUrl) {
  if (!item.media?.length) throw new Error('Facebook Page posts require at least one image in `media`.');
  assertStillImage(item.media[0], 'Facebook Page photo');

  const unclear = (detail, cause) =>
    new Error(`no clear answer from the Page, the post may be live: ${detail}`, { cause });
  const base = `https://graph.facebook.com/${GRAPH_VERSION}/${creds.facebookPageId}`;
  const request = {
    method: 'POST',
    signal: globalThis.AbortSignal.timeout(60_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: mediaUrlFor(item.media[0], mediaBaseUrl),
      caption: tagCaptionLinks(item.body, 'facebook'),
      access_token: creds.accessToken,
      // docs/social/RULINGS-SOCIAL.md A3/B2 — same alt text as the Instagram post this
      // cross-posts from (image 1 only — the cross-post is always a
      // degraded single-image copy, A4).
      ...(item.altText?.[0] ? { alt_text_custom: item.altText[0] } : {}),
    }),
  };
  let res, body, text;
  try {
    res = await fetch(`${base}/photos`, request);
    ({ json: body, text } = await parseResponse(res));
  } catch (err) {
    throw unclear(err.message ?? err, err);
  }
  if (res.status >= 500) throw unclear(`HTTP ${res.status}: ${text}`);
  if (!res.ok) throw new Error(`the Page rejected the post (${res.status}): ${text}`);
  const id = body.post_id ?? body.id;
  if (!id) throw unclear(`HTTP ${res.status} with no post_id/id: ${text}`);
  return { id, url: `https://www.facebook.com/${id}` };
}
