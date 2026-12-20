// YouTube Shorts through Zernio (lib/platforms-youtube.mjs), against a fake Zernio.
import { describe, expect, it } from 'vitest';
import { NO_CHANNEL, YOUTUBE_TITLE_MAX, readYouTubeStats, youtubeAdapter, youtubeDescription, youtubeTitle } from './platforms-youtube.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';

type Call = { method: string; url: string; body: Record<string, unknown> | null };
const CHANNEL = { _id: 'chan1', platform: 'youtube', isActive: true };

/** A fake Zernio: `posts` is what it holds; `create` answers the real POST /posts. */
function zernio({ accounts = [CHANNEL] as unknown[], posts = [] as Record<string, unknown>[], create = 'ok' as 'ok' | 'refused' } = {}) {
  const calls: Call[] = [];
  const json = (status: number, value: unknown) => new Response(JSON.stringify(value), { status });
  const fetch = async (url: string, init: { method?: string; body?: string } = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    calls.push({ method, url, body });
    const { pathname, searchParams } = new URL(url);
    if (url.startsWith('https://upload.example/')) return new Response('', { status: 200 });
    if (pathname === '/api/v1/accounts') return json(200, { accounts });
    if (pathname === '/api/v1/accounts/chan1/health') return json(200, { platform: 'youtube', status: 'healthy', tokenStatus: { valid: true }, permissions: { canPost: true } });
    if (pathname === '/api/v1/media/presign') return json(200, { uploadUrl: 'https://upload.example/put', publicUrl: 'https://cdn.example/v.mp4' });
    if (pathname === '/api/v1/posts' && method === 'GET') return json(200, { posts: posts.filter((p) => p.externalId === searchParams.get('externalId')) });
    if (pathname === '/api/v1/posts' && method === 'POST') {
      if (create === 'refused') return json(400, { error: 'bad video' });
      const post = { _id: 'post1', externalId: body.externalId, platforms: [{ platform: 'youtube', accountId: 'chan1', status: 'published', platformPostUrl: 'https://www.youtube.com/shorts/abc' }] };
      posts.push(post);
      return json(201, { post });
    }
    if (pathname === '/api/v1/analytics') return json(200, { platformAnalytics: [{ platform: 'youtube', accountId: 'chan1', syncStatus: 'synced', analytics: { views: 120, likes: 9, comments: 2, shares: 1 } }] });
    return json(404, { error: 'unknown route' });
  };
  return { calls, fetch, posts };
}

const ENV = { ZERNIO_API_KEY: 'zrk_test_key_123' };
const ctx = (fake: ReturnType<typeof zernio>, item = reelItem({ targets: ['instagram', 'youtube'] })) => ({ item, bytes: REEL_BYTES, file: 'x.mp4', env: ENV, fetch: fake.fetch, sleep: async () => {}, log: () => {}, isFrozen: async () => false });
const created = (fake: ReturnType<typeof zernio>) => fake.calls.filter((c) => c.method === 'POST' && c.url.endsWith('/posts'));

describe('the title and the description', () => {
  it('takes the first caption line, as it is when it fits', () => {
    expect(youtubeTitle('the Red era, told in twelve seconds\n\nmore on the site')).toBe('the Red era, told in twelve seconds');
  });

  it('cuts a long first line at a word boundary to 100 characters', () => {
    const line = 'every single era on the site has its own little world and i keep getting lost in them again and again and again';
    const title = youtubeTitle(line);
    expect(title.length).toBeLessThanOrEqual(YOUTUBE_TITLE_MAX);
    expect(title.endsWith('…')).toBe(true);
    expect(line.startsWith(title.slice(0, -1))).toBe(true);
    expect(line[title.length - 1]).toBe(' ');
  });

  it('is never empty, and carries no link or angle bracket', () => {
    expect(youtubeTitle('https://longlivets.com/era/red\nthe second line')).toBe('the second line');
    expect(youtubeTitle('<3 <3')).toBe('3 3');
    expect(youtubeTitle('   \n ')).not.toBe('');
    expect(youtubeTitle('a'.repeat(150))).toHaveLength(YOUTUBE_TITLE_MAX);
  });

  it('the description is the whole caption, its site link tagged as coming from YouTube', () => {
    expect(youtubeDescription('fan-made 🧡\nhttps://longlivets.com/story/red-era-opens')).toBe('fan-made 🧡\nhttps://longlivets.com/story/red-era-opens?utm_source=youtube&utm_medium=social');
  });
});

describe('the adapter', () => {
  it('names what is missing: the key, then the channel until the owner connects it', async () => {
    expect(await youtubeAdapter().missing({})).toEqual(['ZERNIO_API_KEY']);
    expect(await youtubeAdapter({ fetch: zernio({ accounts: [] }).fetch }).missing(ENV)).toEqual([NO_CHANNEL]);
    expect((await youtubeAdapter({ fetch: zernio({ accounts: [CHANNEL, { ...CHANNEL, _id: 'chan2' }] }).fetch }).missing(ENV))[0]).toMatch(/refusing to choose/);
    expect(await youtubeAdapter({ fetch: zernio().fetch }).missing(ENV)).toEqual([]);
  });

  it('posts a public Short, not made for kids, with the title and the tagged caption', async () => {
    const fake = zernio();
    const c = ctx(fake, reelItem({ targets: ['youtube'], body: 'twelve eras, twelve worlds\nfan-made: https://longlivets.com/era/red' }));
    const adapter = youtubeAdapter();
    expect(await adapter.publish(c, await adapter.prepare(c))).toEqual({ id: 'post1', url: 'https://www.youtube.com/shorts/abc' });
    const [post] = created(fake);
    expect(post.body).toMatchObject({
      content: 'twelve eras, twelve worlds\nfan-made: https://longlivets.com/era/red?utm_source=youtube&utm_medium=social',
      externalId: 'longlive-youtube-reel:twelve-worlds',
      mediaItems: [{ type: 'video', url: 'https://cdn.example/v.mp4' }],
      platforms: [{ platform: 'youtube', accountId: 'chan1', platformSpecificData: { title: 'twelve eras, twelve worlds', visibility: 'public', madeForKids: false, categoryId: '24' } }],
      publishNow: true,
    });
  });

  it('never posts a piece twice: its key finds the earlier post', async () => {
    const fake = zernio();
    const adapter = youtubeAdapter();
    await adapter.publish(ctx(fake), { keyNo: 1 });
    expect(await adapter.publish(ctx(fake), { keyNo: 1 })).toEqual({ id: 'post1', url: 'https://www.youtube.com/shorts/abc' });
    expect(created(fake)).toHaveLength(1);
  });

  it('a definite refusal is not ambiguous, so the lane may try again', async () => {
    const err = await youtubeAdapter().publish(ctx(zernio({ create: 'refused' })), { keyNo: 1 }).catch((e) => e);
    expect(err).toMatchObject({ code: 'POST_REFUSED', ambiguous: false });
  });

  it('under the freeze nothing is created', async () => {
    const fake = zernio();
    const err = await youtubeAdapter().publish({ ...ctx(fake), isFrozen: async () => true }, { keyNo: 1 }).catch((e) => e);
    expect(err).toMatchObject({ code: 'FROZEN', ambiguous: false });
    expect(created(fake)).toHaveLength(0);
  });

  it('settles an unclear try by its key, and never calls an unknown one absent', async () => {
    const fake = zernio();
    const adapter = youtubeAdapter();
    expect((await adapter.settle(ctx(fake), { keyNo: 1 })).state).toBe('unknown');
    await adapter.publish(ctx(fake), { keyNo: 1 });
    expect(await adapter.settle(ctx(fake), { keyNo: 1 })).toEqual({ state: 'live', id: 'post1', url: 'https://www.youtube.com/shorts/abc' });
  });

  it('reads the numbers back', async () => {
    expect(await readYouTubeStats({ postId: 'post1' }, { fetch: zernio().fetch, apiKey: ENV.ZERNIO_API_KEY })).toMatchObject({ views: 120, likes: 9, comments: 2, shares: 1, status: 'synced' });
  });
});
