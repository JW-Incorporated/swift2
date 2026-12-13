// One adapter per outlet for a daily story, with the calls of lib/platforms-reel.mjs.
//
// A story has no caption, so it cannot be recognised by its words. Both outlets list the
// stories of the account with their times, for 24 hours. So any story that appeared since
// ours could first be sent counts as ours: that can cost a story, never post one twice.
// Once the list can no longer answer, an unclear story counts as sent.
//
// Meta's documentation as read on 2026-12-13:
//  - Instagram: a STORIES container with image_url, media_publish; GET /{ig-user}/stories.
//    No stickers, no caption, no alt text.
//    https://developers.facebook.com/docs/instagram-platform/content-publishing
//  - Facebook: POST /{page}/photos with published=false, POST /{page}/photo_stories;
//    GET /{page}/stories with creation_time. https://developers.facebook.com/docs/page-stories-api/
import { waitForContainerReady } from './ig-container.mjs';
import { GRAPH_VERSION, publishContainer } from './platforms.mjs';
import { publishOnPage } from './platforms-carousel.mjs';
import { graphGet, graphPost, igAuth, listSince, missingOf, pageToken, settled } from './platforms-reel.mjs';
import { definiteAnswerOrAmbiguous } from './platforms-video.mjs';
import { mediaUrlFor } from './queue.mjs';

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
/** An hour less than the outlets keep a story listed. */
const LISTED_MS = 23 * 3_600_000;
const nowOf = (ctx) => (ctx.now ?? Date.now)();
/** Right before the call that shows it: late means never. Nothing is sent, so the lane retires it. */
function assertInTime(ctx) {
  if (nowOf(ctx) >= Date.parse(ctx.item.expiresAt)) throw new Error(`the day of this story is over (${ctx.item.expiresAt}); it was not sent`);
}
const first = (hit, id, url) => (hit ? { state: 'live', id: hit[id] ?? null, url: hit[url] ?? null, note: 'Recognised by its time only; a story made by hand looks the same.' } : { state: 'absent' });

/** After an unclear publish. `look(since)` finds a story made since then; `published()` is what else the outlet knows. */
const settleStory = (look, published = async () => null) => async (ctx, handle) => {
  const now = nowOf(ctx);
  const found = await settled(async () => {
    const hit = await look(ctx, handle.at);
    if (hit.state === 'live') return hit;
    const answer = await published(ctx, handle);
    if (answer) return answer;
    return now - Date.parse(handle.at) < LISTED_MS ? hit : { state: 'unknown', reason: 'the list no longer reaches back to it' };
  });
  if (found.state !== 'unknown' || now < Date.parse(ctx.item.expiresAt)) return found;
  return { state: 'live', id: null, url: null, note: `Counted as sent without proof: ${found.reason}` };
};

const igLook = async (ctx, since) =>
  first((await listSince(`${igAuth(ctx).user}/stories?fields=id,timestamp,permalink,media_type`, (m) => m.timestamp, { scheduledAt: since }, igAuth(ctx).token, 'the Instagram story list'))[0], 'id', 'permalink');
export const instagram = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']),
  find: (ctx) => igLook(ctx, ctx.item.scheduledAt),
  async prepare(ctx) {
    const { token, user } = igAuth(ctx);
    const { id } = await graphPost(`${user}/media`, token, { media_type: 'STORIES', image_url: mediaUrlFor(ctx.item.media[0]) }, 'Instagram story container');
    if (!id) throw new Error('Instagram returned no story container id');
    await waitForContainerReady(GRAPH, token, id, ctx.sleep ? { sleep: ctx.sleep } : {});
    return { containerId: id, at: new Date(nowOf(ctx)).toISOString() };
  },
  async publish(ctx, { containerId }) {
    const { token, user } = igAuth(ctx);
    assertInTime(ctx);
    const { id } = await publishContainer(`${GRAPH}/${user}`, token, containerId, definiteAnswerOrAmbiguous('Instagram media_publish for a story'));
    return { id, url: await graphGet(`${id}?fields=permalink`, token).then((r) => r.permalink ?? null, () => null) };
  },
  settle: settleStory(igLook, async (ctx, { containerId }) => {
    const { status_code: status } = await graphGet(`${containerId}?fields=status_code`, igAuth(ctx).token);
    if (status === 'PUBLISHED') return { state: 'live', id: null, url: null };
    return ['FINISHED', 'ERROR', 'EXPIRED'].includes(status) ? null : { state: 'unknown', reason: `the container is ${status ?? 'without a status'}` };
  }),
};

/** "creation_time" is documented as a UNIX timestamp; a date is read as well. */
const fbTime = ({ creation_time: t }) => (/^\d+$/.test(String(t)) ? new Date(Number(t) * 1000).toISOString() : t);
const fbLook = async (ctx, since) =>
  first((await listSince(`${ctx.env.FB_PAGE_ID}/stories?fields=post_id,status,creation_time,media_type,media_id,url`, fbTime, { scheduledAt: since }, await pageToken(ctx), 'the story list of the Page'))[0], 'post_id', 'url');
export const facebook = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'FB_PAGE_ID']),
  find: (ctx) => fbLook(ctx, ctx.item.scheduledAt),
  async prepare(ctx) {
    const { id } = await graphPost(`${ctx.env.FB_PAGE_ID}/photos`, await pageToken(ctx), { url: mediaUrlFor(ctx.item.media[0]), published: false, alt_text_custom: ctx.item.altText[0] }, 'Facebook story photo');
    if (!id) throw new Error('Facebook returned no photo id');
    return { photoId: id, at: new Date(nowOf(ctx)).toISOString() };
  },
  async publish(ctx, { photoId }) {
    assertInTime(ctx);
    const { id } = await publishOnPage(ctx, 'photo_stories', { photo_id: photoId }, 'photo story', (json) => json.success === true && json.post_id);
    return { id };
  },
  settle: settleStory(fbLook),
};

export const storyAdapters = () => ({ instagram, facebook });
