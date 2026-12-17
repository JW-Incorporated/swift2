// The video send paths (issue #7318), against mocked HTTP only. Nothing here
// can reach a platform: `fetch` is stubbed and every unexpected URL throws.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { postToFacebookPage, postToInstagram, postToX } from './platforms.mjs';
import { REELS_POLL_DEFAULTS, postVideoToInstagram, postVideoToX } from './platforms-video.mjs';
import { CONTAINER_POLL_DEFAULTS } from './ig-container.mjs';
import { PHOTO_MEDIA_BASE_URL } from './queue.mjs';

const xCreds = { apiKey: 'ck', apiKeySecret: 'cs', accessToken: 'tok', accessTokenSecret: 'toksec' };
const igCreds = { igUserId: 'ig-user', accessToken: 'ig-token' };
const SITE = 'https://www.longlivets.com';
const VIDEO = '/social/library/video/red-card.mp4';
const VIDEO_URL = `${PHOTO_MEDIA_BASE_URL}${VIDEO}`;
const item = { body: 'the card opens.', media: [VIDEO], mediaKind: 'video', videoId: 'red-card', posterImage: '/social/library/video/red-card.jpg', altText: ['The Red card opening.'] };

const GRAPH = 'https://graph.facebook.com/v25.0';
const X_UPLOAD = 'https://api.x.com/2/media/upload';
const X_TWEETS = 'https://api.twitter.com/2/tweets';

function jsonResponse(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body), json: async () => body };
}
const textResponse = (status: number, text: string) => ({ ok: status >= 200 && status < 300, status, text: async () => text });
const bytesResponse = (bytes: Uint8Array) => ({ ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
const noWait = { sleep: async () => {} };

type Call = { url: string; method: string; body: unknown; headers: Record<string, string> };

/** Stubs fetch with `route(call)`; records every call. An unrouted URL throws. */
function stub(route: (call: Call) => unknown) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, opts: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
      const call = { url: String(url), method: opts.method ?? 'GET', body: opts.body, headers: opts.headers ?? {} };
      calls.push(call);
      const res = await route(call);
      if (res === undefined) throw new Error(`unexpected fetch to ${call.method} ${call.url}`);
      return res;
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('postVideoToInstagram — Reels', () => {
  const igRoute = (over: { container?: unknown; status?: unknown[]; publish?: unknown | (() => unknown) } = {}) => {
    const statuses = [...(over.status ?? [jsonResponse(200, { status_code: 'FINISHED' })])];
    return (c: Call) => {
      if (c.url === `${GRAPH}/ig-user/media`) return over.container ?? jsonResponse(200, { id: 'reel-1' });
      if (c.url.startsWith(`${GRAPH}/reel-1?fields=status_code`)) return statuses.length > 1 ? statuses.shift() : statuses[0];
      if (c.url === `${GRAPH}/ig-user/media_publish`) return typeof over.publish === 'function' ? over.publish() : (over.publish ?? jsonResponse(200, { id: 'ig-post-1' }));
      return undefined;
    };
  };

  it('creates a REELS container from the video URL, waits for FINISHED, then publishes', async () => {
    const calls = stub(igRoute({ status: [jsonResponse(200, { status_code: 'IN_PROGRESS' }), jsonResponse(200, { status_code: 'FINISHED' })] }));
    const result = await postVideoToInstagram(item, igCreds, SITE, noWait);

    expect(result.id).toBe('ig-post-1');
    expect(calls.map((c) => `${c.method} ${c.url.split('?')[0]}`)).toEqual([
      `POST ${GRAPH}/ig-user/media`,
      `GET ${GRAPH}/reel-1`,
      `GET ${GRAPH}/reel-1`,
      `POST ${GRAPH}/ig-user/media_publish`,
    ]);
    // Exactly the documented Reels fields: no image_url, and no alt_text (Reels do not take one).
    expect(JSON.parse(calls[0].body as string)).toEqual({ media_type: 'REELS', video_url: VIDEO_URL, caption: 'the card opens.', share_to_feed: true, access_token: 'ig-token' });
    expect(JSON.parse(calls[3].body as string)).toEqual({ creation_id: 'reel-1', access_token: 'ig-token' });
  });

  it('sends site links tagged for Instagram', async () => {
    const calls = stub(igRoute());
    await postVideoToInstagram({ ...item, body: 'more: https://www.longlivets.com/?era=red&utm_campaign=thread' }, igCreds, SITE, noWait);
    expect(JSON.parse(calls[0].body as string).caption).toBe('more: https://www.longlivets.com/?era=red&utm_campaign=thread&utm_source=instagram&utm_medium=social');
  });

  it('gives a Reel a longer processing ceiling than an image, without changing the image default', () => {
    expect(REELS_POLL_DEFAULTS.timeoutMs).toBeGreaterThan(CONTAINER_POLL_DEFAULTS.timeoutMs);
    expect(REELS_POLL_DEFAULTS).toEqual({ timeoutMs: 300_000, intervalMs: 60_000 });
    expect(CONTAINER_POLL_DEFAULTS).toEqual({ timeoutMs: 90_000, intervalMs: 3_000 });
  });

  it('a container error is an ordinary (retryable) failure and nothing is published', async () => {
    const calls = stub(igRoute({ container: jsonResponse(400, { error: { message: 'The video file you selected is in a format that we don\'t support.', code: 352 } }) }));
    const err = await postVideoToInstagram(item, igCreds, SITE, noWait).catch((e) => e);
    expect(err.message).toMatch(/Instagram Reels container failed: .*format that we don't support/);
    expect(err.ambiguous).toBeUndefined();
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
  });

  it('a container that Meta fails to process (ERROR) is retryable and never published', async () => {
    const calls = stub(igRoute({ status: [jsonResponse(200, { status_code: 'ERROR', status: 'Error: 2207026 unsupported video' })] }));
    const err = await postVideoToInstagram(item, igCreds, SITE, noWait).catch((e) => e);
    expect(err.message).toMatch(/terminal status ERROR/);
    expect(err.ambiguous).toBeUndefined();
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
  });

  it('a container still IN_PROGRESS at the ceiling times out (retryable), using the caller\'s timeout', async () => {
    let clock = 0;
    const calls = stub(igRoute({ status: [jsonResponse(200, { status_code: 'IN_PROGRESS' })] }));
    const err = await postVideoToInstagram(item, igCreds, SITE, { sleep: async (ms: number) => void (clock += ms), now: () => clock }).catch((e) => e);
    expect(err.message).toMatch(/still "IN_PROGRESS" after 300s/);
    expect(err.ambiguous).toBeUndefined();
    expect(calls.filter((c) => c.method === 'GET')).toHaveLength(6); // once a minute for five minutes
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
  });

  it('a transport failure on media_publish is AMBIGUOUS — the Reel may be live', async () => {
    stub(igRoute({ publish: () => { throw new Error('socket hang up'); } }));
    const err = await postVideoToInstagram(item, igCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBe(true);
    expect(err.message).toMatch(/Instagram media_publish: transport failure/);
  });

  it.each([
    ['503 with a JSON error', jsonResponse(503, { error: { message: 'Service temporarily unavailable' } })],
    ['502 with an HTML page', textResponse(502, '<html>Bad Gateway</html>')],
    ['400 with an empty body', textResponse(400, '')],
    ['200 with no id', jsonResponse(200, { success: true })],
  ])('media_publish answering %s is AMBIGUOUS for a Reel', async (_name, publish) => {
    stub(igRoute({ publish }));
    const err = await postVideoToInstagram(item, igCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBe(true);
    expect(err.message).toMatch(/Instagram media_publish for a Reel answered \d{3} .*the video may be live/);
  });

  it('media_publish answering a 4xx with a parsed error is a definite rejection: retryable, not ambiguous', async () => {
    stub(igRoute({ publish: jsonResponse(400, { error: { message: 'Media ID is not available', code: 9007 } }) }));
    const err = await postVideoToInstagram(item, igCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBeUndefined();
    expect(err.message).toBe('Instagram publish failed: {"error":{"message":"Media ID is not available","code":9007}}');
  });

  it('refuses an item that is not exactly one library video', async () => {
    const calls = stub(() => undefined);
    await expect(postVideoToInstagram({ ...item, media: ['/social/a.jpg'] }, igCreds, SITE)).rejects.toThrow(/exactly one library video/);
    await expect(postVideoToX({ ...item, media: [VIDEO, '/social/a.jpg'] }, xCreds, SITE)).rejects.toThrow(/exactly one library video/);
    expect(calls).toHaveLength(0);
  });
});

describe('postVideoToX — chunked upload', () => {
  const video = new Uint8Array(10).map((_, i) => i + 1);
  const xRoute = (over: { init?: unknown; append?: (segment: string) => unknown; finalize?: unknown; status?: unknown[]; metadata?: unknown | (() => unknown); tweet?: unknown | (() => unknown); file?: unknown } = {}) => {
    const statuses = [...(over.status ?? [])];
    return (c: Call) => {
      if (c.url === VIDEO_URL) return over.file ?? bytesResponse(video);
      if (c.url === `${X_UPLOAD}/initialize`) return over.init ?? jsonResponse(200, { data: { id: '777', media_key: '7_777', expires_after_secs: 86400 } });
      if (c.url === `${X_UPLOAD}/777/append`) return over.append?.(String((c.body as FormData).get('segment_index'))) ?? jsonResponse(200, { data: { expires_at: 1 } });
      if (c.url === `${X_UPLOAD}/777/finalize`) return over.finalize ?? jsonResponse(200, { data: { id: '777', processing_info: { state: 'pending', check_after_secs: 1 } } });
      if (c.url === `${X_UPLOAD}?command=STATUS&media_id=777`) return statuses.length > 1 ? statuses.shift() : (statuses[0] ?? jsonResponse(200, { data: { id: '777', processing_info: { state: 'succeeded', progress_percent: 100 } } }));
      if (c.url === 'https://api.x.com/2/media/metadata') return typeof over.metadata === 'function' ? over.metadata() : (over.metadata ?? jsonResponse(200, { data: { id: '777' } }));
      if (c.url === X_TWEETS) return typeof over.tweet === 'function' ? over.tweet() : (over.tweet ?? jsonResponse(200, { data: { id: '42' } }));
      return undefined;
    };
  };

  it('INIT, APPEND in order, FINALIZE, poll STATUS to succeeded, then the tweet with the media id', async () => {
    const slept: number[] = [];
    const calls = stub(xRoute({ status: [jsonResponse(200, { data: { id: '777', processing_info: { state: 'in_progress', check_after_secs: 2, progress_percent: 40 } } }), jsonResponse(200, { data: { id: '777', processing_info: { state: 'succeeded', progress_percent: 100 } } })] }));

    const result = await postVideoToX(item, xCreds, SITE, { chunkBytes: 4, sleep: async (ms: number) => void slept.push(ms) });

    expect(result).toEqual({ id: '42', url: 'https://x.com/longlivetscom/status/42' });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `GET ${VIDEO_URL}`,
      `POST ${X_UPLOAD}/initialize`,
      `POST ${X_UPLOAD}/777/append`,
      `POST ${X_UPLOAD}/777/append`,
      `POST ${X_UPLOAD}/777/append`,
      `POST ${X_UPLOAD}/777/finalize`,
      `GET ${X_UPLOAD}?command=STATUS&media_id=777`,
      `GET ${X_UPLOAD}?command=STATUS&media_id=777`,
      'POST https://api.x.com/2/media/metadata',
      `POST ${X_TWEETS}`,
    ]);
    expect(JSON.parse(calls[1].body as string)).toEqual({ media_type: 'video/mp4', total_bytes: 10, media_category: 'tweet_video' });
    const appended = calls.filter((c) => c.url.endsWith('/append')).map((c) => c.body as FormData);
    expect(appended.map((f) => f.get('segment_index'))).toEqual(['0', '1', '2']);
    expect(appended.map((f) => (f.get('media') as Blob).size)).toEqual([4, 4, 2]);
    const joined = Buffer.concat(await Promise.all(appended.map(async (f) => Buffer.from(await (f.get('media') as Blob).arrayBuffer()))));
    expect([...joined]).toEqual([...video]);
    // check_after_secs from FINALIZE (1s) then from the first STATUS (2s).
    expect(slept).toEqual([1000, 2000]);
    // Same OAuth 1.0a user-context signing as the image path, on every X call.
    for (const c of calls.slice(1)) expect(c.headers.Authorization).toMatch(/^OAuth .*oauth_consumer_key="ck".*oauth_signature=/);
    expect(calls[2].headers['Content-Type']).toBeUndefined(); // fetch sets the multipart boundary itself
    expect(JSON.parse(calls[8].body as string)).toEqual({ id: '777', metadata: { alt_text: { text: 'The Red card opening.' } } });
    expect(JSON.parse(calls[9].body as string)).toEqual({ text: 'the card opens.', media: { media_ids: ['777'] } });
  });

  it('sends site links tagged for X', async () => {
    const calls = stub(xRoute({ finalize: jsonResponse(200, { data: { id: '777' } }) }));
    await postVideoToX({ ...item, body: 'more: https://www.longlivets.com/?era=red&utm_campaign=thread' }, xCreds, SITE, noWait);
    expect(JSON.parse(calls.find((c) => c.url === X_TWEETS)!.body as string).text).toBe('more: https://www.longlivets.com/?era=red&utm_campaign=thread&utm_source=x&utm_medium=social');
  });

  it('a FINALIZE with no processing_info is ready at once (no STATUS poll)', async () => {
    const calls = stub(xRoute({ finalize: jsonResponse(200, { data: { id: '777' } }) }));
    await postVideoToX(item, xCreds, SITE, noWait);
    expect(calls.some((c) => c.url.includes('command=STATUS'))).toBe(false);
  });

  it('processing "failed" is a retryable failure and no tweet is created', async () => {
    const calls = stub(xRoute({ status: [jsonResponse(200, { data: { id: '777', processing_info: { state: 'failed', progress_percent: 0 } } })] }));
    const err = await postVideoToX(item, xCreds, SITE, noWait).catch((e) => e);
    expect(err.message).toMatch(/X video processing failed for media 777/);
    expect(err.ambiguous).toBeUndefined();
    expect(calls.some((c) => c.url === X_TWEETS)).toBe(false);
  });

  it('processing that never finishes times out before the tweet', async () => {
    let clock = 0;
    const calls = stub(xRoute({ status: [jsonResponse(200, { data: { id: '777', processing_info: { state: 'in_progress', check_after_secs: 10 } } })] }));
    const err = await postVideoToX(item, xCreds, SITE, { timeoutMs: 25_000, sleep: async (ms: number) => void (clock += ms), now: () => clock }).catch((e) => e);
    expect(err.message).toMatch(/still "in_progress" after 25s/);
    expect(calls.some((c) => c.url === X_TWEETS)).toBe(false);
  });

  it.each([
    ['INIT', { init: jsonResponse(403, { title: 'Forbidden', detail: 'not permitted' }) }, /X video INIT failed \(403\).*not permitted/],
    ['INIT without an id', { init: jsonResponse(200, { data: {} }) }, /INIT returned 200 with no data\.id/],
    ['APPEND', { append: (segment: string) => (segment === '1' ? jsonResponse(500, { title: 'boom' }) : undefined) }, /X video APPEND failed at segment 1 \(500\)/],
    ['FINALIZE', { finalize: jsonResponse(400, { title: 'Invalid Request' }) }, /X video FINALIZE failed \(400\)/],
    ['STATUS', { status: [jsonResponse(503, { title: 'unavailable' })] }, /X video STATUS check failed for media 777 \(503\)/],
    ['the video download', { file: { ok: false, status: 404 } }, /X video fetch failed .*\(404\)/],
    ['a Git LFS pointer in place of the video', { file: bytesResponse(new TextEncoder().encode('version https://git-lfs.github.com/spec/v1\noid sha256:abc\nsize 3\n')) }, /did not return the video file/],
  ])('%s failing is retryable and creates no tweet', async (_name, over, message) => {
    const calls = stub(xRoute(over as never));
    const err = await postVideoToX(item, xCreds, SITE, { ...noWait, chunkBytes: 4 }).catch((e) => e);
    expect(err.message).toMatch(message);
    expect(err.ambiguous).toBeUndefined();
    expect(calls.some((c) => c.url === X_TWEETS)).toBe(false);
  });

  it('a transport failure on the tweet-create call is AMBIGUOUS — the post may be live', async () => {
    stub(xRoute({ tweet: () => { throw new Error('ECONNRESET'); } }));
    const err = await postVideoToX(item, xCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBe(true);
    expect(err.message).toMatch(/X tweet create: transport failure/);
  });

  it.each([
    ['500 with a JSON error', jsonResponse(500, { title: 'Internal Server Error' })],
    ['503 with an HTML page', textResponse(503, '<html>Service Unavailable</html>')],
    ['403 with an empty body', textResponse(403, '')],
    ['201 with no data.id', jsonResponse(201, { data: {} })],
  ])('the tweet-create call answering %s is AMBIGUOUS for a video', async (_name, tweet) => {
    stub(xRoute({ tweet }));
    const err = await postVideoToX(item, xCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBe(true);
    expect(err.message).toMatch(/X tweet create for a video answered \d{3} .*the video may be live/);
  });

  it('the tweet-create call answering a 4xx with a parsed error is a definite rejection: retryable, not ambiguous', async () => {
    stub(xRoute({ tweet: jsonResponse(403, { title: 'Forbidden', detail: 'You are not permitted to perform this action.' }) }));
    const err = await postVideoToX(item, xCreds, SITE, noWait).catch((e) => e);
    expect(err.ambiguous).toBeUndefined();
    expect(err.message).toMatch(/^X post failed \(403\): /);
  });

  it('alt text is best-effort: a refusal or a network error is logged and the video still posts', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    stub(xRoute({ metadata: jsonResponse(400, { title: 'alt text is not supported for this media' }) }));
    expect((await postVideoToX(item, xCreds, SITE, noWait)).id).toBe('42');
    stub(xRoute({ metadata: () => { throw new Error('ETIMEDOUT'); } }));
    expect((await postVideoToX(item, xCreds, SITE, noWait)).id).toBe('42');
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe('the image paths refuse a video (belt and braces)', () => {
  it('Instagram never receives an .mp4 as image_url', async () => {
    const calls = stub(() => undefined);
    await expect(postToInstagram(item, igCreds, SITE)).rejects.toThrow(/Instagram image container: refusing to send .*red-card\.mp4.* as an image/);
    await expect(postToInstagram({ body: 'x', media: ['/social/a.jpg', VIDEO] }, igCreds, SITE)).rejects.toThrow(/refusing to send/);
    expect(calls).toHaveLength(0); // refused before any request, even as slide 2 of a carousel
  });

  it('X\'s simple image upload never fetches or uploads an .mp4', async () => {
    const calls = stub(() => undefined);
    await expect(postToX(item, xCreds, SITE)).rejects.toThrow(/X image upload: refusing to send .*red-card\.mp4/);
    expect(calls).toHaveLength(0);
  });

  it('the Facebook Page photo never receives an .mp4, and takes the poster still', async () => {
    const calls = stub((c) => (c.url === `${GRAPH}/page-1/photos` ? jsonResponse(200, { post_id: 'fb-1' }) : undefined));
    const fb = { accessToken: 'ig-token', facebookPageId: 'page-1' };
    await expect(postToFacebookPage(item, fb, SITE)).rejects.toThrow(/Facebook Page photo: refusing to send/);
    expect(calls).toHaveLength(0);
    await postToFacebookPage({ ...item, media: ['/social/library/video/red-card.jpg'] }, fb, SITE);
    expect(JSON.parse(calls[0].body as string).url).toBe(`${PHOTO_MEDIA_BASE_URL}/social/library/video/red-card.jpg`);
  });

  it.each(['/social/a.gif', '/social/a.webp', '/social/a.mov', '/social/a', '/social/a.png.mp4'])('refuses %s; png/jpg/jpeg (any case) still pass', async (bad) => {
    stub((c) => {
      if (c.url === `${GRAPH}/ig-user/media`) return jsonResponse(200, { id: 'c1' });
      if (c.url.startsWith(`${GRAPH}/c1?`)) return jsonResponse(200, { status_code: 'FINISHED' });
      if (c.url === `${GRAPH}/ig-user/media_publish`) return jsonResponse(200, { id: 'p1' });
      return undefined;
    });
    await expect(postToInstagram({ body: 'x', media: [bad] }, igCreds, SITE)).rejects.toThrow(/only \.png\/\.jpg\/\.jpeg/);
    for (const good of ['/social/a.png', '/social/a.jpg', '/social/a.JPEG']) {
      expect((await postToInstagram({ body: 'x', media: [good] }, igCreds, SITE)).id).toBe('p1');
    }
  });
});
