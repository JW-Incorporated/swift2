// The TikTok adapter through the REAL connector (platforms-tiktok.mjs), with the
// connector's own fake Zernio behind fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEY, PUBLIC_URL, fakeZernio, mp4, post, tempVideo } from './fake-zernio.test-helper.ts';
import { postTikTokVideo } from './platforms-tiktok.mjs';
import { tiktokAdapter } from './platforms-reel.mjs';
import { rehearsalAdapters } from '../rehearse-reel.mjs';
import { reelUrl, sha256 } from './reel-store.mjs';
import { reelItem } from './reel-test-item.ts';

const BYTES = mp4();
const base = reelItem();
const item = { ...base, video: { ...base.video, sha256: sha256(BYTES), bytes: BYTES.length } };
const FIRST = 'longlive-tiktok-reel:twelve-worlds:tiktok';
const adapter = tiktokAdapter();
type Err = Error & { code: string; ambiguous: boolean; pending: boolean; nextHandle: { keyNo: number } };

function world(routes: object = {}) {
  const fake = fakeZernio(routes as never);
  const fetched = vi.fn(async (url: string, init?: never) => (url === reelUrl(item) ? new Response(new Uint8Array(BYTES)) : fake.deps.fetch(url, init)));
  vi.stubGlobal('fetch', fetched);
  const ctx = { item, file: tempVideo(BYTES), env: { ZERNIO_API_KEY: KEY }, sleep: fake.deps.sleep, log: () => {}, isFrozen: async () => false };
  const keys = () => fake.sent('create').map((c) => c.body?.externalId);
  return { fake, ctx, keys };
}
const failing = async (ctx: object, handle?: object) => (await adapter.publish(ctx as never, handle as never).catch((e: unknown) => e)) as Err;
const created = (entry: object) => ({ create: { status: 201, body: { post: post({ platformPostUrl: undefined, ...entry }) } }, read: { status: 200, body: { post: post({ platformPostUrl: undefined, ...entry }) } } });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('tiktok, through the real connector', () => {
  it('posts once, under the key of the piece', async () => {
    const { ctx, keys } = world();
    expect(await adapter.missing(ctx.env)).toEqual([]);
    expect(await adapter.publish(ctx as never, await adapter.prepare(ctx as never))).toEqual({ id: 'post1', url: PUBLIC_URL });
    expect(keys()).toEqual([FIRST]);
  });

  it('posts the reel with the "Promotional content" label and its own caption, which says fan-made', async () => {
    const fanMade = { ...item, body: 'every era has its own little world. this is fan-made 🧡' };
    const { ctx, fake } = world();
    await adapter.publish({ ...ctx, item: fanMade } as never, await adapter.prepare(ctx as never));
    const [create] = fake.sent('create');
    expect(create.body?.content).toBe(fanMade.body);
    expect(create.body?.tiktokSettings).toMatchObject({ commercialContentType: 'brand_organic', privacy_level: 'PUBLIC_TO_EVERYONE' });
  });

  it('tags the site link in the caption as coming from TikTok', async () => {
    const linked = { ...item, body: 'every era, mapped: https://www.longlivets.com/blank-spaces?utm_campaign=reel. fan-made 🧡' };
    const { ctx, fake } = world();
    await adapter.publish({ ...ctx, item: linked } as never, await adapter.prepare(ctx as never));
    const [create] = fake.sent('create');
    expect(create.body?.content).toBe('every era, mapped: https://www.longlivets.com/blank-spaces?utm_campaign=reel&utm_source=tiktok&utm_medium=social. fan-made 🧡');
  });

  it('rehearses without creating a post', async () => {
    const { ctx, keys, fake } = world();
    await adapter.rehearse(ctx as never);
    expect(fake.sent('dryRun')).toHaveLength(1);
    expect(keys()).toEqual([]);
  });

  it('a reel rehearsal lets no real post out, not even when the connector tries to send one', async () => {
    const { ctx, keys, fake } = world();
    const { tiktok } = rehearsalAdapters({ tiktok: adapter } as never, { upload: true } as never);
    await tiktok.prepare(ctx);
    expect(fake.sent('dryRun')).toHaveLength(1);
    const broken = tiktokAdapter(async () => ({ postTikTokVideo: (input: object, deps: object) => postTikTokVideo({ ...input, dryRun: false } as never, deps as never) }) as never);
    await expect(rehearsalAdapters({ tiktok: broken } as never, { upload: true } as never).tiktok.prepare(ctx)).rejects.toThrow();
    expect(keys()).toEqual([]);
  });

  it.each([['set', async () => true], ['unreadable', async () => { throw new Error('403'); }]])('posts nothing when the freeze is %s', async (_n, isFrozen) => {
    const { ctx, keys } = world();
    expect(await failing({ ...ctx, isFrozen })).toMatchObject({ code: 'FROZEN', ambiguous: false });
    expect(keys()).toEqual([]);
  });

  it('takes a new key only after TikTok refused the post for certain', async () => {
    const { ctx, keys } = world(created({ status: 'failed', errorCategory: 'platform_rejected' }));
    const err = await failing(ctx, await adapter.prepare(ctx as never));
    expect(err).toMatchObject({ code: 'POST_FAILED', ambiguous: false, nextHandle: { keyNo: 2 } });
    await failing(ctx, await adapter.prepare({ ...ctx, previous: err.nextHandle } as never));
    expect(keys()).toEqual([FIRST, `${FIRST}:2`]);
    const before = world({ upload: { status: 500 } });
    expect(await failing(before.ctx)).toMatchObject({ code: 'UPLOAD_FAILED', ambiguous: false, nextHandle: { keyNo: 1 } });
  });

  it.each([
    ['held by Zernio', created({ status: 'pending', errorMessage: 'queued' }), { code: 'POST_HELD', pending: false }],
    ['without an answer', { create: 'network' }, { code: 'POST_UNCONFIRMED', pending: false }],
    ['waiting for its address', created({ status: 'published' }), { code: 'ADDRESS_PENDING', pending: true }],
  ])('a post %s may be live', async (_n, routes, expected) => {
    const { ctx, keys, fake } = world(routes);
    const start = fake.clock.now;
    vi.spyOn(Date, 'now').mockImplementation(() => fake.clock.now); // the adapter runs on the real clock
    expect(await failing(ctx)).toMatchObject({ ambiguous: true, ...expected });
    expect(fake.clock.now - start).toBeLessThanOrEqual(9 * 60_000); // the connector alone would take up to 20
    expect(keys()).toEqual([FIRST]);
  });

  it('an error that does not say whether it was posted counts as perhaps live', async () => {
    const { ctx } = world();
    const silent = tiktokAdapter(async () => ({ postTikTokVideo: async () => { throw new Error('boom'); } }) as never);
    await expect(silent.publish(ctx as never)).rejects.toMatchObject({ ambiguous: true, nextHandle: { keyNo: 1 } });
  });

  it('is looked up by its key and never created a second time', async () => {
    const found = world({ byKey: { status: 200, body: { posts: [post({}, { externalId: FIRST })] } } });
    expect(await adapter.settle(found.ctx as never, { keyNo: 1 })).toEqual({ state: 'live', id: 'post1', url: PUBLIC_URL });
    const none = world();
    expect(await adapter.settle(none.ctx as never, { keyNo: 1 })).toMatchObject({ state: 'unknown' });
    const down = world({ accounts: { status: 500 } });
    expect(await adapter.settle(down.ctx as never, { keyNo: 1 })).toMatchObject({ state: 'unknown' });
    for (const w of [found, none, down]) expect(w.keys()).toEqual([]);
  });

  it('says what is missing while the key is not there', async () => {
    expect(await adapter.missing({})).toEqual(['ZERNIO_API_KEY']);
    expect(await tiktokAdapter(async () => null).missing({ ZERNIO_API_KEY: 'x' })).toEqual(['scripts/social/lib/platforms-tiktok.mjs']);
  });
});

it('the connector keeps to a shorter time when the caller asks for one', async () => {
  const fake = fakeZernio(created({ status: 'published' }) as never);
  const start = fake.clock.now;
  const time = { beforePostMs: 4 * 60_000, afterPostMs: 5 * 60_000 };
  await expect(postTikTokVideo({ videoPath: tempVideo(), caption: 'c', idempotencyKey: 'k', dryRun: false }, { ...fake.deps, isFrozen: async () => false, time })).rejects.toMatchObject({ code: 'ADDRESS_PENDING', uncertain: true });
  expect(fake.clock.now - start).toBeLessThanOrEqual(9 * 60_000);
  expect(fake.clock.now - start).toBeGreaterThan(4 * 60_000);
});
