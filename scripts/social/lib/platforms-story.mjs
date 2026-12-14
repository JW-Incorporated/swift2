// One adapter per outlet for a daily story, with the calls of lib/platforms-reel.mjs.
//
// A story has no caption, so it cannot be recognised by its words. Both outlets list the
// stories of the account with their times, for 24 hours. So a story that appeared since
// ours could first be sent counts as ours, with a note that says so: that can cost a
// story, never post one twice. What neither list nor container can say stays `unknown`.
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
import { CLOCK_SLACK_MS, graphGet, graphPost, igAuth, listSince, missingOf, pageToken, settled } from './platforms-reel.mjs';
import { definiteAnswerOrAmbiguous } from './platforms-video.mjs';
import { mediaUrlFor } from './queue.mjs';
import { dayOf, isOver } from './story-item.mjs';

const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
/** An hour less than the outlets keep a story listed. */
const LISTED_MS = 23 * 3_600_000;
const nowOf = (ctx) => new Date((ctx.now ?? Date.now)());
/** Right before the call that shows it: late means never. Nothing is sent, so the lane retires it. */
function assertInTime(ctx) {
  if (isOver(ctx.item, nowOf(ctx))) throw new Error(`the day of this story is over (${ctx.item.expiresAt}); it was not sent`);
}

/**
 * The first story on the account since `since`, but never one of the day before: that is
 * yesterday's, which can go out until midnight. listSince looks CLOCK_SLACK_MS further back.
 */
async function firstSince({ item }, since, { query, timeOf, token, what, id, url }) {
  const from = Math.max(Date.parse(since), Date.parse(dayOf(item)) + CLOCK_SLACK_MS);
  const hit = (await listSince(query, timeOf, { scheduledAt: new Date(from).toISOString() }, token, what)).at(-1);
  return hit ? { state: 'live', id: hit[id] ?? null, url: hit[url] ?? null, note: 'Recognised by its time only: a story made by hand looks the same.' } : { state: 'absent' };
}
/** An empty list is a no only while it still reaches back to the try. */
const sinceTry = async (look, ctx, { at }) => {
  const hit = await look(ctx, at);
  return hit.state === 'live' || nowOf(ctx) - Date.parse(at) < LISTED_MS ? hit : { state: 'unknown', reason: 'the list no longer reaches back to it' };
};

const igLook = (ctx, since) => {
  const { token, user } = igAuth(ctx);
  return firstSince(ctx, since, { query: `${user}/stories?fields=id,timestamp,permalink,media_type`, timeOf: (m) => m.timestamp, token, what: 'the Instagram story list', id: 'id', url: 'permalink' });
};
export const instagram = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']),
  find: (ctx) => igLook(ctx, ctx.item.scheduledAt),
  async prepare(ctx) {
    const { token, user } = igAuth(ctx);
    const { id } = await graphPost(`${user}/media`, token, { media_type: 'STORIES', image_url: mediaUrlFor(ctx.item.media[0]) }, 'Instagram story container');
    if (!id) throw new Error('Instagram returned no story container id');
    await waitForContainerReady(GRAPH, token, id, ctx.sleep ? { sleep: ctx.sleep } : {});
    return { containerId: id, at: nowOf(ctx).toISOString() };
  },
  async publish(ctx, { containerId }) {
    const { token, user } = igAuth(ctx);
    assertInTime(ctx);
    const { id } = await publishContainer(`${GRAPH}/${user}`, token, containerId, definiteAnswerOrAmbiguous('Instagram media_publish for a story'));
    return { id, url: await graphGet(`${id}?fields=permalink`, token).then((r) => r.permalink ?? null, () => null) };
  },
  /** The upload itself knows best; the list speaks only where it does not. */
  settle: (ctx, handle) => settled(async () => {
    const status = await graphGet(`${handle.containerId}?fields=status_code`, igAuth(ctx).token).then((r) => r.status_code, () => undefined);
    if (status === 'PUBLISHED') return { state: 'live', id: null, url: null };
    if (status === 'ERROR') return { state: 'absent' };
    const hit = await sinceTry(igLook, ctx, handle);
    if (status === 'FINISHED') return hit.state === 'live' ? { state: 'unknown', reason: 'the upload says it was not published, but a story is up that may be made by hand' } : hit;
    return hit.state === 'absent' ? { state: 'unknown', reason: `the container is ${status ?? 'without a status'}` } : hit;
  }),
};

/** "creation_time" is documented as a UNIX timestamp; a date is read as well. */
const fbTime = ({ creation_time: t }) => (/^\d+$/.test(String(t)) ? new Date(Number(t) * 1000).toISOString() : t);
const fbLook = async (ctx, since) =>
  firstSince(ctx, since, { query: `${ctx.env.FB_PAGE_ID}/stories?fields=post_id,status,creation_time,media_type,media_id,url`, timeOf: fbTime, token: await pageToken(ctx), what: 'the story list of the Page', id: 'post_id', url: 'url' });
/** Not used until STORY_TARGETS (lib/story-item.mjs) allows it. */
export const facebook = {
  missing: missingOf(['IG_ACCESS_TOKEN', 'FB_PAGE_ID']),
  find: (ctx) => fbLook(ctx, ctx.item.scheduledAt),
  async prepare(ctx) {
    const { id } = await graphPost(`${ctx.env.FB_PAGE_ID}/photos`, await pageToken(ctx), { url: mediaUrlFor(ctx.item.media[0]), published: false, alt_text_custom: ctx.item.altText[0] }, 'Facebook story photo');
    if (!id) throw new Error('Facebook returned no photo id');
    return { photoId: id, at: nowOf(ctx).toISOString() };
  },
  async publish(ctx, { photoId }) {
    assertInTime(ctx);
    return publishOnPage(ctx, 'photo_stories', { photo_id: photoId }, 'photo story', (json) => json.success === true && json.post_id);
  },
  settle: (ctx, handle) => settled(() => sinceTry(fbLook, ctx, handle)),
};

export const storyAdapters = () => ({ instagram, facebook });
