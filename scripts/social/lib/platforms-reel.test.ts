// The outlet adapters against a fetch router that throws on any address it does
// not know, so no test can reach a platform.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { facebook, facebookVideoState, instagram, tiktokAdapter } from './platforms-reel.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';

const isFrozen = async () => false;
const env = { IG_ACCESS_TOKEN: 'ig-token', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: 'page', ZERNIO_API_KEY: 'z-key' };
const ctx = { item: reelItem(), bytes: REEL_BYTES, file: '/tmp/reel.mp4', env, sleep: async () => {}, log: () => {}, isFrozen };
const G = 'https://graph.facebook.com/v25.0';
type Answer = { status?: number; json?: unknown; raw?: string } | Error;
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
    return new Response(a.raw ?? JSON.stringify(a.json ?? {}), { status: a.status ?? 200 });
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

  it('never sends the token to an upload address on another host', async () => {
    const calls = router({ [`POST ${G}/ig/media`]: { json: { id: 'c1', uri: 'https://rupload.facebook.com.evil.example/x' } } });
    await expect(instagram.prepare(ctx)).rejects.toThrow(/unexpected host/);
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
  it('finds the piece by its caption, among reels only', async () => {
    router(listed([{ id: 'p', caption: ctx.item.body, media_product_type: 'FEED' }, { id: 'r', caption: ` ${ctx.item.body}\n`, media_product_type: 'REELS', permalink: 'https://ig/r' }]));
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
    [undefined, 'unknown'],
    [{ video_status: 'processing' }, 'unknown'],
    [{ video_status: 'upload_complete', publishing_phase: { status: 'not_started' } }, 'absent'],
    [{ video_status: 'ready', publishing_phase: { publish_status: 'published' } }, 'live'],
    [{ video_status: 'ready', publishing_phase: { publish_status: 'error' } }, 'absent'],
  ])('reads %j as %s', (s, state) => expect(facebookVideoState(s)).toBe(state));
});

describe('tiktok, through the other builder\'s module', () => {
  const stub = (impl: (...a: never[]) => unknown) => {
    const postTikTokVideo = vi.fn(impl as never);
    return { postTikTokVideo, adapter: tiktokAdapter(async () => ({ postTikTokVideo }) as never) };
  };

  it('calls it with exactly the agreed arguments', async () => {
    const { adapter, postTikTokVideo } = stub(async () => ({ postId: 't1', publicUrl: 'https://tt/1' }));
    expect(await adapter.publish(ctx)).toEqual({ id: 't1', url: 'https://tt/1' });
    expect(postTikTokVideo.mock.calls[0]).toEqual([
      { videoPath: '/tmp/reel.mp4', caption: ctx.item.body, idempotencyKey: 'reel:twelve-worlds:tiktok', dryRun: false },
      { fetch: globalThis.fetch, apiKey: 'z-key', sleep: ctx.sleep, log: ctx.log, isFrozen },
    ]);
    await adapter.rehearse(ctx);
    expect((postTikTokVideo.mock.calls[1] as unknown as [{ dryRun: boolean }])[0].dryRun).toBe(true);
  });

  it.each([[true, true], [undefined, true], [false, false]])('uncertain: %s means may be live: %s', async (uncertain, ambiguous) => {
    const { adapter } = stub(async () => { throw Object.assign(new Error('x z-key'), { code: 'E', uncertain }); });
    const err = (await adapter.publish(ctx).catch((e: Error) => e)) as Error & { ambiguous: boolean };
    expect(err.ambiguous).toBe(ambiguous);
    expect(err.message).not.toContain('z-key');
  });

  it.each([
    ['a held post', { code: 'POST_HELD', uncertain: true }, 1, true],
    ['a refused post, which keeps its key', { code: 'POST_FAILED', uncertain: false }, 2, false],
    ['a doubtful refusal', { code: 'POST_FAILED', uncertain: true }, 1, true],
    ['a failure before the post', { code: 'UPLOAD_FAILED', uncertain: false }, 1, false],
  ])('after %s the right key comes next', async (_n, failure, keyNo, ambiguous) => {
    const { adapter, postTikTokVideo } = stub(async () => { throw Object.assign(new Error('x'), failure); });
    const first = await adapter.prepare({ ...ctx, previous: undefined });
    const err = (await adapter.publish(ctx, first).catch((e: Error) => e)) as Error & { nextHandle: { keyNo: number } };
    expect(err).toMatchObject({ ambiguous, nextHandle: { keyNo }, code: failure.code });
    await adapter.publish(ctx, await adapter.prepare({ ...ctx, previous: err.nextHandle })).catch(() => {});
    const keys = (postTikTokVideo.mock.calls as unknown as [{ idempotencyKey: string }][]).map(([a]) => a.idempotencyKey);
    expect(keys).toEqual(['reel:twelve-worlds:tiktok', `reel:twelve-worlds:tiktok${keyNo === 2 ? ':2' : ''}`]);
  });

  it('looks a nameless unclear post up with a dry run under the same key, never a real one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(REEL_BYTES)));
    const { adapter, postTikTokVideo } = stub(vi.fn().mockResolvedValueOnce({ postId: null, publicUrl: null }).mockResolvedValueOnce({ postId: 'z1', publicUrl: 'https://tt/1' }).mockRejectedValue(new Error('down')));
    const states = [];
    for (let i = 0; i < 3; i += 1) states.push((await adapter.settle(ctx, { keyNo: 2 } as never)).state);
    expect(states).toEqual(['unknown', 'live', 'unknown']);
    for (const [input] of postTikTokVideo.mock.calls as unknown as [object][]) expect(input).toMatchObject({ dryRun: true, idempotencyKey: 'reel:twelve-worlds:tiktok:2' });
  });

  it('treats an answer without a post id as unclear', async () => {
    await expect(stub(async () => ({})).adapter.publish(ctx)).rejects.toMatchObject({ ambiguous: true });
  });

  it('settles a named post by reading it, never by sending it again', async () => {
    const postTikTokVideo = vi.fn(async () => { throw Object.assign(new Error('no address yet'), { code: 'ADDRESS_PENDING', uncertain: true, postId: 'z9' }); });
    const readTikTokStats = vi.fn().mockResolvedValueOnce({ publicUrl: null, status: 'pending' }).mockResolvedValueOnce({ publicUrl: 'https://tt/9' }).mockRejectedValueOnce(new Error('down'));
    const adapter = tiktokAdapter(async () => ({ postTikTokVideo, readTikTokStats }) as never);
    await expect(adapter.publish(ctx)).rejects.toMatchObject({ ambiguous: true, postId: 'z9' });
    const states = [];
    for (let i = 0; i < 3; i += 1) states.push(await adapter.settle(ctx, { postId: 'z9' }));
    expect(states.map((s) => s.state)).toEqual(['unknown', 'live', 'unknown']);
    expect(states[1]).toMatchObject({ id: 'z9', url: 'https://tt/9' });
    expect(postTikTokVideo).toHaveBeenCalledTimes(1);
  });

  it('says what is missing while the module or the key is not there', async () => {
    expect(await tiktokAdapter(async () => null).missing({})).toEqual(['ZERNIO_API_KEY', 'scripts/social/lib/platforms-tiktok.mjs']);
  });
});
