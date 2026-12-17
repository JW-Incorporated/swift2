// One adapter per outlet for a carousel, with the calls of lib/platforms-reel.mjs.
// On both outlets every slide is uploaded first, unseen, and ONE last call shows
// them all together. So a refused slide or a half upload leaves nothing visible.
//
// Meta's documentation as read on 2026-12-13:
//  - Instagram: a container per slide (is_carousel_item, alt_text), a CAROUSEL
//    container with the caption, media_publish.
//    https://developers.facebook.com/docs/instagram-platform/content-publishing
//  - Facebook: POST /{page}/photos with published=false per slide, then one
//    POST /{page}/feed with attached_media. Unused photos go away after a day.
//    https://developers.facebook.com/docs/graph-api/reference/page/photos/
import { waitForContainerReady } from './ig-container.mjs';
import { GRAPH_VERSION, parseResponse, publishContainer, publishFetch } from './platforms.mjs';
import { graphGet, graphPost, igAuth, listSince, missingOf, pageToken, settleContainer, settled } from './platforms-reel.mjs';
import { definiteAnswerOrAmbiguous } from './platforms-video.mjs';
import { mediaUrlFor } from './queue.mjs';
import { tagCaptionLinks } from './caption-links.mjs';
import { captionMatches } from './reel-item.mjs';
import { scrub } from './reply-sources.mjs';

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const READ_MS = 60_000;

/** Uploads the slides one by one, in order; the first refusal stops the piece. */
async function uploadSlides(item, upload) {
  const ids = [];
  for (const [i, media] of item.media.entries()) {
    const { id } = await upload(mediaUrlFor(media), item.altText[i], `slide ${i + 1} of ${item.media.length}`);
    if (!id) throw new Error(`slide ${i + 1} of ${item.media.length} got no id`);
    ids.push(id);
  }
  return ids;
}

export const instagram = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']),
  async find(ctx) {
    const { token, user } = igAuth(ctx);
    const data = await listSince(`${user}/media?fields=id,caption,permalink,media_type,timestamp`, (m) => m.timestamp, ctx.item, token, 'Instagram');
    const hit = data.find((m) => m.media_type === 'CAROUSEL_ALBUM' && captionMatches(m.caption, ctx.item.body, 'instagram'));
    return hit ? { state: 'live', id: hit.id, url: hit.permalink ?? null } : { state: 'absent' };
  },
  async prepare(ctx) {
    const { token, user } = igAuth(ctx);
    const ready = (id) => waitForContainerReady(GRAPH, token, id, ctx.sleep ? { sleep: ctx.sleep } : {});
    const children = await uploadSlides(ctx.item, (url, alt, what) => graphPost(`${user}/media`, token, { image_url: url, is_carousel_item: true, alt_text: alt }, `Instagram ${what}`));
    for (const id of children) await ready(id);
    const { id } = await graphPost(`${user}/media`, token, { media_type: 'CAROUSEL', children, caption: tagCaptionLinks(ctx.item.body, 'instagram') }, 'Instagram carousel container');
    if (!id) throw new Error('Instagram returned no carousel container id');
    await ready(id);
    return { containerId: id };
  },
  async publish(ctx, { containerId }) {
    const { token, user } = igAuth(ctx);
    const { id } = await publishContainer(`${GRAPH}/${user}`, token, containerId, definiteAnswerOrAmbiguous('Instagram media_publish for a carousel'));
    const url = await graphGet(`${id}?fields=permalink`, token).then((r) => r.permalink ?? null, () => null);
    return { id, url };
  },
  settle: settleContainer((ctx) => instagram.find(ctx)),
};

/** The one call that shows a piece on the Page. `idOf` reads the id out of a clear yes; no clear answer is ambiguous. */
export async function publishOnPage(ctx, edge, body, what, idOf) {
  const token = await pageToken(ctx);
  const res = await publishFetch(
    `${GRAPH}/${ctx.env.FB_PAGE_ID}/${edge}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: globalThis.AbortSignal.timeout(READ_MS) },
    `Facebook ${what}`,
  );
  const { json, text } = await parseResponse(res);
  definiteAnswerOrAmbiguous(`Facebook ${what}`)(res, scrub(text, token), idOf(json));
  if (!res.ok) throw new Error(`Facebook refused the ${what} (${res.status}): ${scrub(text, token)}`);
  return { id: idOf(json) };
}

export const facebook = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'FB_PAGE_ID']),
  async find(ctx) {
    const data = await listSince(`${ctx.env.FB_PAGE_ID}/published_posts?fields=id,message,permalink_url,created_time`, (p) => p.created_time, ctx.item, await pageToken(ctx), 'the Page');
    const hit = data.find((p) => captionMatches(p.message, ctx.item.body, 'facebook'));
    return hit ? { state: 'live', id: hit.id, url: hit.permalink_url ?? `https://www.facebook.com/${hit.id}` } : { state: 'absent' };
  },
  async prepare(ctx) {
    const token = await pageToken(ctx);
    return { photoIds: await uploadSlides(ctx.item, (url, alt, what) => graphPost(`${ctx.env.FB_PAGE_ID}/photos`, token, { url, published: false, alt_text_custom: alt }, `Facebook ${what}`)) };
  },
  async publish(ctx, { photoIds }) {
    const { id } = await publishOnPage(ctx, 'feed', { message: tagCaptionLinks(ctx.item.body, 'facebook'), attached_media: photoIds.map((id) => ({ media_fbid: id })) }, 'post with several photos', (json) => json.id);
    return { id, url: `https://www.facebook.com/${id}` };
  },
  settle: (ctx) => settled(() => facebook.find(ctx)),
};

export const carouselAdapters = () => ({ instagram, facebook });
