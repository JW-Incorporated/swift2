// The outlet adapters against a fetch router that throws on any address it does
// not know, so no test can reach a platform.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { facebook, facebookVideoState, instagram } from './platforms-reel.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';

const isFrozen = async () => false;
const env = { IG_ACCESS_TOKEN: 'ig-token', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: 'page' };
const ctx = { item: reelItem(), bytes: REEL_BYTES, file: '/tmp/reel.mp4', env, sleep: async () => {}, log: () => {}, isFrozen };
const G = 'https://graph.facebook.com/v25.0';
type Answer = { status?: number; json?: unknown; raw?: string; location?: string } | Error;
type Call = { method: string; url: string; init: { headers?: Record<string, string>; body?: unknown } };

/** `routes`: "METHOD url-prefix" -> one answer, or a list used in turn (the last one repeats). */
function router(routes: Record<string, Answer | Answer[]>) {
  const calls: Call[] = [];
  const used = new Map<string, number>();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: Call['init'] & { method?: string } = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url: String(url), init });
    const key = Object.keys(routes).filter((k) => `${method} ${url}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (!key) throw new Error(`unexpected ${method} ${url}`);
    const list = [routes[key]].flat() as Answer[];
    const n = used.get(key) ?? 0;
    used.set(key, n + 1);
    const a = list[Math.min(n, list.length - 1)];
    if (a instanceof Error) throw a;
    return new Response(a.raw ?? JSON.stringify(a.json ?? {}), { status: a.status ?? 200, headers: a.location ? { location: a.location } : {} });
  }));
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('instagram', () => {
  const upload = {
    [`POST ${G}/ig/media`]: { json: { id: 'c1', uri: 'https://rupload.facebook.com/ig-api-upload/v25.0/c1' } },
    'POST https://rupload.facebook.com/ig-api-upload/v25.0/c1': { json: { success: true } },
    [`GET ${G}/c1?fields=status_code`]: [{ json: { status_code: 'IN_PROGRESS' } }, { json: { status_code: 'FINISHED' } }],
  };

  it('uploads the verified bytes themselves and waits until Meta is done', async () => {
    const calls = router(upload);
    expect(await instagram.prepare(ctx)).toEqual({ containerId: 'c1' });
    const container = JSON.parse(String(calls[0].init.body));
    expect(container).toMatchObject({ media_type: 'REELS', upload_type: 'resumable', caption: ctx.item.body });
    expect(container).not.toHaveProperty('video_url');
    expect(calls[1].init.body).toBe(REEL_BYTES);
    expect(calls[1].init.headers).toMatchObject({ offset: '0', file_size: String(REEL_BYTES.length) });
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
  });

  it('gives the address instead when Instagram does not take the upload, and publishes nothing', async () => {
    const asset = 'https://release-assets.githubusercontent.com/x?sig=1';
    const calls = router({ [`POST ${G}/ig/media`]: [{ status: 400, json: { error: { message: 'not for this app' } } }, { json: { id: 'c2' } }], 'HEAD https://github.com/JW-Incorporated/swift2/releases/download/social-reels/': { status: 302, location: asset }, [`GET ${G}/c2?fields=status_code`]: { json: { status_code: 'FINISHED' } } });
    expect(await instagram.prepare(ctx)).toEqual({ containerId: 'c2' });
    expect(JSON.parse(String(calls.filter((c) => c.url === `${G}/ig/media`)[1].init.body))).toMatchObject({ video_url: asset, media_type: 'REELS' });
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
  });

  it('never hands Instagram an address outside GitHub', async () => {
    router({ 'HEAD https://github.com/': { status: 302, location: 'https://evil.example/x' } });
    await expect(instagram.prepareBy('address', ctx)).rejects.toThrow(/no address/);
  });

  it('never sends the token to an upload address on another host', async () => {
    const calls = router({ [`POST ${G}/ig/media`]: { json: { id: 'c1', uri: 'https://rupload.facebook.com.evil.example/x' } } });
    await expect(instagram.prepareBy('upload', ctx)).rejects.toThrow(/unexpected host/);
    expect(calls).toHaveLength(1);
  });

  it.each([
    ['a lost connection', new Error('socket hang up'), true],
    ['an error page', { status: 502, raw: '<html>' }, true],
    ['an empty success', { status: 200, raw: '' }, true],
    ['a clear refusal', { status: 400, json: { error: { message: 'bad caption' } } }, false],
  ])('publish: %s is ambiguous: %s', async (_n, answer, ambiguous) => {
    router({ [`POST ${G}/ig/media_publish`]: answer as Answer });
    const err = await instagram.publish(ctx, { containerId: 'c1' }).catch((e: Error) => e);
    expect((err as { ambiguous?: boolean }).ambiguous ?? false).toBe(ambiguous);
  });

  it('a published reel without a readable address is still a published reel', async () => {
    router({ [`POST ${G}/ig/media_publish`]: { json: { id: 'm1' } }, [`GET ${G}/m1`]: { status: 500 } });
    expect(await instagram.publish(ctx, { containerId: 'c1' })).toEqual({ id: 'm1', url: null });
  });

  const listed = (data: unknown) => ({ [`GET ${G}/ig/media?`]: { json: { data } } });
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
  const reel = (id: string, hoursAgo: number, caption = ctx.item.body) => ({ id, caption, media_product_type: 'REELS', permalink: `https://ig/${id}`, timestamp: at(hoursAgo) });
  it('does not take an older reel with the same caption for this one', async () => {
    router(listed([reel('old', 5)]));
    expect(await instagram.find(ctx)).toEqual({ state: 'absent' });
  });
  it('reads on until it has covered the time since the piece could first go out', async () => {
    const late = { ...ctx, item: reelItem({ scheduledAt: at(10) }) };
    const page = (data: unknown, cursor?: string) => ({ json: { data, ...(cursor ? { paging: { next: 'https://x/?access_token=t', cursors: { after: cursor } } } : {}) } });
    const calls = router({ [`GET ${G}/ig/media?`]: [page([reel('a', 1, 'other')], 'c-1'), page([reel('hit', 9)], 'c-2'), page([reel('b', 11)], 'c-3')] });
    expect(await instagram.find(late)).toMatchObject({ state: 'live', id: 'hit' });
    expect(calls.map((c) => new URL(c.url).searchParams.get('after'))).toEqual([null, 'c-1', 'c-2']);
  });
  it.each([
    ['an entry has no time', { data: [{ id: 'x', caption: ctx.item.body, media_product_type: 'REELS' }] }],
    ['the list never ends', { data: [reel('x', 0, 'other')], paging: { next: 'n', cursors: { after: 'same' } } }],
    ['the next page cannot be reached', { data: [reel('x', 0, 'other')], paging: { next: 'n' } }],
  ])('does not say "absent" when %s', async (_n, json) => {
    router({ [`GET ${G}/ig/media?`]: { json } });
    await expect(instagram.find(ctx)).rejects.toThrow();
    router({ [`GET ${G}/ig/media?`]: { json }, [`GET ${G}/c1?`]: { json: { status_code: 'FINISHED' } } });
    expect(await instagram.settle(ctx, { containerId: 'c1' })).toMatchObject({ state: 'unknown' });
  });
  it('finds the piece by its caption, among reels only', async () => {
    router(listed([{ id: 'p', caption: ctx.item.body, media_product_type: 'FEED', timestamp: at(0) }, { id: 'r', caption: ` ${ctx.item.body}\n`, media_product_type: 'REELS', permalink: 'https://ig/r', timestamp: at(0) }]));
    expect(await instagram.find(ctx)).toEqual({ state: 'live', id: 'r', url: 'https://ig/r' });
    router(listed([]));
    expect(await instagram.find(ctx)).toEqual({ state: 'absent' });
  });

  it.each([
    [{ json: { status_code: 'PUBLISHED' } }, 'live'],
    [{ json: { status_code: 'FINISHED' } }, 'absent'],
    [{ json: { status_code: 'EXPIRED' } }, 'absent'],
    [{ json: { status_code: 'IN_PROGRESS' } }, 'unknown'],
    [{ status: 500 }, 'unknown'],
    [new Error('down'), 'unknown'],
  ])('settles container answer %j as %s', async (answer, state) => {
    router({ ...listed([]), [`GET ${G}/c1?fields=status_code`]: answer as Answer });
    expect(await instagram.settle(ctx, { containerId: 'c1' })).toMatchObject({ state });
  });
});

describe('facebook', () => {
  const token = { [`GET ${G}/page?fields=access_token`]: { json: { access_token: 'page-token' } } };
  const finish = `POST ${G}/page/video_reels`;
  const status = (s: unknown) => ({ json: { status: s } });
  const live = status({ video_status: 'ready', publishing_phase: { status: 'complete', publish_status: 'published' } });
  const busy = status({ video_status: 'processing', processing_phase: { status: 'in_progress' }, publishing_phase: { status: 'not_started' } });

  it('starts, uploads the bytes with the Page token, and publishes nothing in prepare', async () => {
    const calls = router({ ...token, [finish]: { json: { video_id: 'v1', upload_url: 'https://rupload.facebook.com/video-upload/v25.0/v1' } }, 'POST https://rupload.facebook.com/': { json: { success: true } } });
    expect(await facebook.prepare(ctx)).toEqual({ videoId: 'v1' });
    expect(calls.map((c) => c.init.headers?.Authorization)).toContain('OAuth page-token');
    expect(calls.some((c) => String(c.init.body).includes('finish'))).toBe(false);
  });

  it('is posted only when the Page says it is published, not when it says "success"', async () => {
    router({ ...token, [finish]: { json: { success: true } }, [`GET ${G}/v1`]: [busy, busy, live] });
    expect(await facebook.publish(ctx, { videoId: 'v1' })).toEqual({ id: 'v1', url: 'https://www.facebook.com/reel/v1' });
  });

  it.each([
    ['processing fails', { json: { success: true } }, status({ video_status: 'error', processing_phase: { status: 'error' } }), false],
    ['processing never ends', { json: { success: true } }, busy, true],
    ['the answer is lost', new Error('reset'), live, true],
    ['it refuses', { status: 400, json: { error: { message: 'no' } } }, live, false],
  ])('publish when %s', async (_n, answer, after, ambiguous) => {
    router({ ...token, [finish]: answer as Answer, [`GET ${G}/v1`]: after });
    const err = await facebook.publish(ctx, { videoId: 'v1' }).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as { ambiguous?: boolean }).ambiguous ?? false).toBe(ambiguous);
  });

  it.each([
    ['published', { video_status: 'ready', publishing_phase: { publish_status: 'published' } }, 0, { state: 'live', id: 'v1' }],
    ['without a status', undefined, 0, { state: 'unknown', handle: { videoId: 'v1' } }],
    ['still processing', { video_status: 'processing' }, 0, { state: 'unknown', handle: { videoId: 'v1' } }],
    ['refused', { video_status: 'error' }, 0, { state: 'absent' }],
    ['published before this piece could go out', { video_status: 'ready', publishing_phase: { publish_status: 'published' } }, 5, { state: 'absent' }],
  ])('a video with this caption that is %s', async (_n, s, hoursAgo, expected) => {
    router({ ...token, [`GET ${G}/page/video_reels?`]: { json: { data: [{ id: 'v1', description: ctx.item.body, status: s, created_time: new Date(Date.now() - hoursAgo * 3_600_000).toISOString() }] } } });
    expect(await facebook.find(ctx)).toMatchObject(expected);
  });

  it.each([
    [undefined, 'unknown'],
    [{ video_status: 'processing' }, 'unknown'],
    [{ video_status: 'upload_complete', publishing_phase: { status: 'not_started' } }, 'absent'],
    [{ video_status: 'ready', publishing_phase: { publish_status: 'published' } }, 'live'],
    [{ video_status: 'ready', publishing_phase: { publish_status: 'error' } }, 'absent'],
  ])('reads %j as %s', (s, state) => expect(facebookVideoState(s)).toBe(state));
});
