// Every site link a poster sends carries the outlet it goes to, so the site
// counter (apps/web/lib/campaign-visit.ts) can tell the channels apart.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captionMatches, tagCaptionLinks } from './caption-links.mjs';
import { postToFacebookPage } from './platforms.mjs';
import { facebook as reelFacebook } from './platforms-reel.mjs';
import { facebook as carouselFacebook } from './platforms-carousel.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';
import { campaignVisitScope } from '../../../apps/web/lib/campaign-visit';

const G = 'https://graph.facebook.com/v25.0';
const IG_BODY = 'the long version: https://www.longlivets.com/?era=tloas&utm_source=instagram&utm_medium=social&utm_campaign=thread.';
const FB_BODY = 'the long version: https://www.longlivets.com/?era=tloas&utm_source=facebook&utm_medium=social&utm_campaign=thread.';

afterEach(() => vi.unstubAllGlobals());

describe('tagCaptionLinks', () => {
  it('retags a link for the outlet it is sent to, keeping the campaign and the full stop', () => {
    expect(tagCaptionLinks(IG_BODY, 'facebook')).toBe(FB_BODY);
  });

  it('leaves a caption that is already right byte for byte', () => {
    expect(tagCaptionLinks(IG_BODY, 'instagram')).toBe(IG_BODY);
  });

  it('adds the tags to an untagged link, with or without a scheme', () => {
    expect(tagCaptionLinks('see https://www.longlivets.com/story/a-b now', 'x')).toBe('see https://www.longlivets.com/story/a-b?utm_source=x&utm_medium=social now');
    expect(tagCaptionLinks('see longlivets.com/?lens=fashion&utm_campaign=thread', 'facebook')).toBe('see longlivets.com/?lens=fashion&utm_campaign=thread&utm_source=facebook&utm_medium=social');
  });

  it('never touches the bare address, other sites, or a non-string', () => {
    expect(tagCaptionLinks('more at longlivets.com.', 'facebook')).toBe('more at longlivets.com.');
    expect(tagCaptionLinks('https://example.com/?utm_source=instagram', 'facebook')).toBe('https://example.com/?utm_source=instagram');
    expect(tagCaptionLinks(undefined, 'facebook')).toBeUndefined();
  });

  it('produces links the site counter files under the right channel', () => {
    const url = new URL(tagCaptionLinks(IG_BODY, 'facebook').match(/https:\S+(?=\.$)/)![0]);
    expect(campaignVisitScope('GET', url, new Headers())).toBe('utm-visit:thread:facebook');
  });

  it('recognises a post by its tagged caption or by the drafted one', () => {
    expect(captionMatches(FB_BODY, IG_BODY, 'facebook')).toBe(true);
    expect(captionMatches(IG_BODY, IG_BODY, 'facebook')).toBe(true);
    expect(captionMatches('something else', IG_BODY, 'facebook')).toBe(false);
  });
});

type Call = { url: string; body: string };
function stub(answer: (url: string) => unknown) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body?: unknown } = {}) => {
    calls.push({ url: String(url), body: String(init.body ?? '') });
    const json = answer(String(url));
    if (json === undefined) throw new Error(`unexpected ${url}`);
    return new Response(JSON.stringify(json), { status: 200 });
  }));
  return calls;
}

describe('the Facebook paths send the facebook tag', () => {
  it('a photo cross-posted from Instagram to the Page', async () => {
    const calls = stub((u) => (u.endsWith('/page-1/photos') ? { post_id: 'fb-1' } : undefined));
    await postToFacebookPage({ body: IG_BODY, media: ['/social/a.jpg'] }, { accessToken: 't', facebookPageId: 'page-1' }, 'https://www.longlivets.com');
    expect(JSON.parse(calls[0].body).caption).toBe(FB_BODY);
  });

  const env = { IG_ACCESS_TOKEN: 'ig-token', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: 'page' };
  const tokenOr = (more: (u: string) => unknown) => (u: string) => (u.startsWith(`${G}/page?fields=access_token`) ? { access_token: 'page-token' } : more(u));

  it('a reel on the Page', async () => {
    const ctx = { item: reelItem({ body: IG_BODY }), bytes: REEL_BYTES, file: '/tmp/r.mp4', env, sleep: async () => {}, log: () => {} };
    const live = { status: { video_status: 'ready', publishing_phase: { status: 'complete', publish_status: 'published' } } };
    const calls = stub(tokenOr((u) => (u === `${G}/page/video_reels` ? { success: true } : u.startsWith(`${G}/v1?`) ? live : undefined)));
    await reelFacebook.publish(ctx as never, { videoId: 'v1' });
    expect(JSON.parse(calls.find((c) => c.url === `${G}/page/video_reels`)!.body).description).toBe(FB_BODY);
  });

  it('a carousel on the Page', async () => {
    const ctx = { item: { body: IG_BODY }, env };
    const calls = stub(tokenOr((u) => (u === `${G}/page/feed` ? { id: 'p1' } : undefined)));
    await carouselFacebook.publish(ctx as never, { photoIds: ['a', 'b'] });
    expect(JSON.parse(calls.find((c) => c.url === `${G}/page/feed`)!.body).message).toBe(FB_BODY);
  });
});
