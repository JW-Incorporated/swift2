// YouTube Shorts straight through the YouTube Data API (lib/platforms-youtube.mjs), against a fake Google.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { NOT_CONNECTED, SITE_LINK, UPLOAD_URL, YOUTUBE_TITLE_MAX, isSynthetic, readYouTubeStats, redact, youtubeAdapter, youtubeDescription, youtubeTitle } from './platforms-youtube.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';

type Call = { method: string; url: string; headers: Record<string, string>; body: unknown };
type Video = { id: string; snippet: { tags: string[] }; status: { privacyStatus: string; uploadStatus: string } };
const ENV = { YOUTUBE_CLIENT_ID: 'client-id-123.apps.googleusercontent.com', YOUTUBE_CLIENT_SECRET: 'GOCSPX-secret-456', YOUTUBE_REFRESH_TOKEN: '1//refresh-token-789' };
const ACCESS = 'ya29.access-token-abc';
const SESSION = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=xyz';

/**
 * A fake Google. `lock` is what an unaudited project does: every upload comes back private.
 * `put`: 'ok' | 'drop' (no answer, then the session says it finished) | 'drop-incomplete' | 'drop-silent' | 'refused'.
 */
function google({ lock = false, put = 'ok', token = 'ok', videos = [] as Video[], uploadsList = 'ok' } = {}) {
  const calls: Call[] = [];
  const json = (status: number, value: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers });
  let n = 0;
  const fetch = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, headers: init.headers ?? {}, body: init.body });
    if (url === 'https://oauth2.googleapis.com/token') {
      if (token === 'revoked') return json(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' });
      return json(200, { access_token: ACCESS, expires_in: 3599, token_type: 'Bearer' });
    }
    if (init.headers?.Authorization !== `Bearer ${ACCESS}`) return json(401, { error: { message: 'no auth' } });
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/youtube/v3/channels') return json(200, { items: [{ id: 'UC1', contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (pathname === '/youtube/v3/playlistItems') {
      if (uploadsList === 'broken') return json(500, { error: { message: 'backend error' } });
      return json(200, { items: [...videos].reverse().map((v) => ({ contentDetails: { videoId: v.id } })) });
    }
    if (pathname === '/youtube/v3/videos' && method === 'GET') {
      const ids = (searchParams.get('id') ?? '').split(',');
      const part = searchParams.get('part');
      if (part === 'statistics') return json(200, { items: [{ id: ids[0], statistics: { viewCount: '120', likeCount: '9', commentCount: '2' } }] });
      return json(200, { items: videos.filter((v) => ids.includes(v.id)) });
    }
    if (url === UPLOAD_URL && method === 'POST') return new Response('', { status: 200, headers: { Location: SESSION } });
    if (url === SESSION && method === 'PUT') {
      const probing = (init.headers ?? {})['Content-Range'];
      const make = () => {
        const meta = JSON.parse(String(calls.find((c) => c.url === UPLOAD_URL)!.body));
        const video: Video = { id: `vid0000${++n}`, snippet: { tags: meta.snippet.tags }, status: { privacyStatus: lock ? 'private' : meta.status.privacyStatus, uploadStatus: 'uploaded' } };
        videos.push(video);
        return video;
      };
      if (probing) {
        if (put === 'drop') return json(200, make());
        if (put === 'drop-incomplete') return new Response('', { status: 308, headers: { Range: 'bytes=0-3' } });
        throw new TypeError('fetch failed');
      }
      if (put === 'refused') return json(403, { error: { errors: [{ reason: 'quotaExceeded' }], message: 'quota' } });
      if (put.startsWith('drop')) throw new TypeError('fetch failed');
      return json(201, make());
    }
    return json(404, { error: { message: `unknown route ${pathname}` } });
  };
  return { calls, fetch, videos };
}

const ctx = (fake: ReturnType<typeof google>, item = reelItem({ targets: ['instagram', 'youtube'] }), env: Record<string, string> = ENV) => ({ item, bytes: REEL_BYTES, file: 'x.mp4', env, fetch: fake.fetch, sleep: async () => {}, log: () => {}, isFrozen: async () => false });
const uploads = (fake: ReturnType<typeof google>) => fake.calls.filter((c) => c.url === UPLOAD_URL);
const bytePuts = (fake: ReturnType<typeof google>) => fake.calls.filter((c) => c.url === SESSION && !c.headers['Content-Range']);
const publish = async (fake: ReturnType<typeof google>, c = ctx(fake)) => youtubeAdapter().publish(c, await youtubeAdapter().prepare(c as never));

describe('the title and the description', () => {
  it('takes the first caption line and ends with #Shorts', () => {
    expect(youtubeTitle('the Red era, told in twelve seconds\n\nmore on the site')).toBe('the Red era, told in twelve seconds #Shorts');
  });

  it('cuts a long first line at a word boundary, #Shorts included in the 100', () => {
    const line = 'every single era on the site has its own little world and i keep getting lost in them again and again and again';
    const title = youtubeTitle(line);
    expect(title.length).toBeLessThanOrEqual(YOUTUBE_TITLE_MAX);
    expect(title.endsWith('… #Shorts')).toBe(true);
    expect(youtubeTitle('a'.repeat(150)).length).toBeLessThanOrEqual(YOUTUBE_TITLE_MAX);
  });

  it('is never empty, and carries no link, angle bracket or second #Shorts', () => {
    expect(youtubeTitle('https://longlivets.com/era/red\nthe second line')).toBe('the second line #Shorts');
    expect(youtubeTitle('<3 #shorts')).toBe('3 #Shorts');
    expect(youtubeTitle('   \n ')).toMatch(/^\S.* #Shorts$/);
  });

  it('the description says fan-made and unofficial and links the site, tagged as coming from YouTube', () => {
    const d = youtubeDescription('fan-made 🧡\nhttps://longlivets.com/story/red-era-opens');
    expect(d).toContain('https://longlivets.com/story/red-era-opens?utm_source=youtube&utm_medium=social');
    expect(d).toMatch(/Fan-made and unofficial/);
    expect(d).toContain(SITE_LINK);
    expect(SITE_LINK).toBe('https://www.longlivets.com/?utm_source=youtube&utm_medium=social');
    expect(youtubeDescription('a'.repeat(6000)).length).toBeLessThanOrEqual(5000);
  });

  it('declares synthetic media only when the item says its media is AI-made', () => {
    expect(isSynthetic(reelItem())).toBe(false);
    expect(isSynthetic(reelItem({ containsSyntheticMedia: true }))).toBe(true);
  });
});

describe('the adapter', () => {
  it('signs in with the refresh token, opens a resumable session, then PUTs the bytes', async () => {
    const fake = google();
    const c = ctx(fake, reelItem({ targets: ['youtube'], body: 'twelve eras, twelve worlds\nhttps://longlivets.com/era/red' }));
    expect(await publish(fake, c)).toEqual({ id: 'vid00001', url: 'https://www.youtube.com/shorts/vid00001' });
    const token = fake.calls[0];
    expect(token.url).toBe('https://oauth2.googleapis.com/token');
    expect(Object.fromEntries(new URLSearchParams(String(token.body)))).toEqual({ client_id: ENV.YOUTUBE_CLIENT_ID, client_secret: ENV.YOUTUBE_CLIENT_SECRET, refresh_token: ENV.YOUTUBE_REFRESH_TOKEN, grant_type: 'refresh_token' });
    const [init] = uploads(fake);
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${ACCESS}`, 'X-Upload-Content-Length': String(REEL_BYTES.length), 'X-Upload-Content-Type': 'video/mp4' });
    expect(JSON.parse(String(init.body))).toMatchObject({
      snippet: { title: 'twelve eras, twelve worlds #Shorts', categoryId: '24', tags: expect.arrayContaining(['longlive-reel-twelve-worlds']) },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
    });
    const [put] = bytePuts(fake);
    expect(put.body).toBe(REEL_BYTES);
    expect(put.headers['Content-Type']).toBe('video/mp4');
  });

  it('a video Google locked to private is recorded as posted with a note, and is never uploaded again', async () => {
    const fake = google({ lock: true });
    const first = await publish(fake);
    expect(first).toMatchObject({ id: 'vid00001', url: 'https://www.youtube.com/shorts/vid00001' });
    expect(first.note).toMatch(/PRIVATE/);
    expect(first.note).toMatch(/audit/);
    const again = await publish(fake);
    expect(again).toEqual(first);
    expect(uploads(fake)).toHaveLength(1);
  });

  it('never uploads a piece twice: the tag on the earlier video finds it', async () => {
    const fake = google();
    await publish(fake);
    expect(await publish(fake)).toEqual({ id: 'vid00001', url: 'https://www.youtube.com/shorts/vid00001' });
    expect(uploads(fake)).toHaveLength(1);
  });

  it('a dropped upload that finished is found by asking the session, not sent again', async () => {
    const fake = google({ put: 'drop' });
    expect(await publish(fake)).toMatchObject({ id: 'vid00001' });
    expect(bytePuts(fake)).toHaveLength(1);
  });

  it('a dropped upload the session calls incomplete is definite: the lane may try again', async () => {
    const err = await publish(google({ put: 'drop-incomplete' })).catch((e) => e);
    expect(err).toMatchObject({ code: 'UPLOAD_INCOMPLETE', ambiguous: false });
  });

  it('the real fetch hands the session\'s 308 back instead of throwing, so an incomplete upload stays definite', async () => {
    // A real local server stands in for the session address: a mock Response would hide how fetch treats a 308.
    const server = createServer((req, res) => {
      if (req.headers['content-range']) res.writeHead(308, { Range: 'bytes=0-3' }).end();
      else res.writeHead(503).end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const local = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    const fake = google();
    const realFetch = globalThis.fetch;
    const fetch = (url: string, init: Record<string, unknown> = {}) => (url === SESSION ? realFetch(local, init as RequestInit) : fake.fetch(url, init as never));
    try {
      const err = await youtubeAdapter().publish({ ...ctx(fake), fetch } as never, { keyNo: 1 }).catch((e) => e);
      expect(err).toMatchObject({ code: 'UPLOAD_INCOMPLETE', ambiguous: false });
    } finally {
      server.close();
    }
  });

  it('a dropped upload with no answer at all is unclear, so the lane never sends it again', async () => {
    const err = await publish(google({ put: 'drop-silent' })).catch((e) => e);
    expect(err).toMatchObject({ code: 'UPLOAD_UNCLEAR', ambiguous: true });
  });

  it('a refused upload made no video and is definite', async () => {
    const err = await publish(google({ put: 'refused' })).catch((e) => e);
    expect(err).toMatchObject({ code: 'UPLOAD_REFUSED', ambiguous: false });
  });

  it('when the uploads cannot be read, nothing is uploaded and the failure is definite', async () => {
    const fake = google({ uploadsList: 'broken' });
    const err = await publish(fake).catch((e) => e);
    expect(err).toMatchObject({ code: 'LOOKUP_FAILED', ambiguous: false });
    expect(uploads(fake)).toHaveLength(0);
  });

  it('under the freeze nothing is uploaded', async () => {
    const fake = google();
    const err = await youtubeAdapter().publish({ ...ctx(fake), isFrozen: async () => true }, { keyNo: 1 }).catch((e) => e);
    expect(err).toMatchObject({ code: 'FROZEN', ambiguous: false });
    expect(uploads(fake)).toHaveLength(0);
  });

  it('without the three secrets it is not connected: one line, no network, no red', async () => {
    const fake = google();
    const adapter = youtubeAdapter({ fetch: fake.fetch });
    expect(adapter.notConnected({})).toBe(NOT_CONNECTED);
    expect(adapter.notConnected({ ...ENV, YOUTUBE_REFRESH_TOKEN: '' })).toBe(NOT_CONNECTED);
    expect(adapter.notConnected(ENV)).toBeNull();
    expect(await adapter.missing({})).toEqual([NOT_CONNECTED]);
    expect(await adapter.missing(ENV)).toEqual([]);
    expect(NOT_CONNECTED.split('\n')).toHaveLength(1);
    expect(fake.calls).toHaveLength(0);
  });

  it('a revoked refresh token says to sign in again, and never prints a secret', async () => {
    const fake = google({ token: 'revoked' });
    const err = await publish(fake).catch((e) => e);
    expect(err).toMatchObject({ code: 'AUTH_REVOKED', ambiguous: false });
    expect(err.message).toMatch(/youtube-auth\.mjs/);
    for (const secret of [...Object.values(ENV), ACCESS]) expect(err.message).not.toContain(secret);
  });

  it('redacts secrets and the access token from any message', async () => {
    expect(redact(`bad ${ENV.YOUTUBE_REFRESH_TOKEN} and ${ENV.YOUTUBE_CLIENT_SECRET}`, Object.values(ENV))).toBe('bad [hidden] and [hidden]');
    // Google echoing the token back in an error still never reaches the message.
    const leaky = async (url: string, init: { method?: string } = {}) => {
      if (url.includes('oauth2')) return new Response(JSON.stringify({ access_token: ACCESS }), { status: 200 });
      if (url.includes('/channels')) return new Response(JSON.stringify({ error: { message: `token ${ACCESS} secret ${ENV.YOUTUBE_CLIENT_SECRET}` } }), { status: 500 });
      return new Response('{}', { status: init.method === 'POST' ? 200 : 404 });
    };
    const err = await youtubeAdapter().publish({ ...ctx(google()), fetch: leaky }, { keyNo: 1 }).catch((e) => e);
    expect(err.message).toMatch(/\[hidden\]/);
    for (const secret of [...Object.values(ENV), ACCESS]) expect(err.message).not.toContain(secret);
  });

  it('settles an unclear try by its tag, and never calls an unknown one absent', async () => {
    const fake = google({ lock: true });
    const adapter = youtubeAdapter();
    expect((await adapter.settle(ctx(fake), { keyNo: 1 })).state).toBe('unknown');
    await publish(fake);
    const look = await adapter.settle(ctx(fake), { keyNo: 1 });
    expect(look).toMatchObject({ state: 'live', id: 'vid00001', url: 'https://www.youtube.com/shorts/vid00001' });
    expect(look.note).toMatch(/PRIVATE/);
  });

  it('reads the numbers back; YouTube offers no share count', async () => {
    expect(await readYouTubeStats({ postId: 'vid00001' }, { fetch: google().fetch, env: ENV })).toMatchObject({ views: 120, likes: 9, comments: 2, shares: null });
  });
});
