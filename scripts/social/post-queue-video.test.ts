// A video queue item through the real post-queue.mjs main() (issue #7318):
// the kill switch, the Reels / X chunked send, the poster fallback, and the
// rule that an ambiguous publish failure is never retried or fallen back.
//
// Same harness as post-queue.test.ts: a temp SOCIAL_ROOT, dummy credentials
// and `fetch` stubbed with a router that THROWS on any URL it does not know,
// so nothing here can reach a platform.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PHOTO_MEDIA_BASE_URL, contentHash, mediaDigest, signApproval } from './lib/queue.mjs';
import { mediaReader } from './lib/media-file.mjs';

const VALID_APPROVER = 'discord:100000000000000001';
vi.mock('./lib/approvers.mjs', () => ({ SOCIAL_APPROVERS: [VALID_APPROVER] }));
const KEY = 'test-signing-key-do-not-use-in-prod';

const VIDEO = '/social/library/video/red-card.mp4';
const POSTER = '/social/library/video/red-card.jpg';
const VIDEO_URL = `${PHOTO_MEDIA_BASE_URL}${VIDEO}`;
const POSTER_URL = `${PHOTO_MEDIA_BASE_URL}${POSTER}`;
const GRAPH = 'https://graph.facebook.com/v25.0';
const X_UPLOAD = 'https://api.x.com/2/media/upload';
const X_IMAGE_UPLOAD = 'https://upload.twitter.com/1.1/media/upload.json';
const X_TWEETS = 'https://api.twitter.com/2/tweets';

let root: string;
let tweetCount = 0;
const savedEnv = { ...process.env };

function videoItem(platform: 'instagram' | 'x', overrides: Record<string, unknown> = {}) {
  const item: Record<string, unknown> = {
    platform,
    body: 'the red card opens and scrolls. longlivets.com',
    media: [VIDEO],
    mediaKind: 'video',
    videoId: 'red-card',
    posterImage: POSTER,
    altText: ['The Red era card opening on longlivets.com.'],
    scheduledAt: new Date(Date.now() - 60_000).toISOString(),
    campaign: `video-test-${platform}`,
    ...overrides,
  };
  const unsigned = { v: 2, by: VALID_APPROVER, at: new Date().toISOString(), pr: 1, message: '999', contentHash: contentHash(item) };
  item.approval = { ...unsigned, sig: signApproval(unsigned, KEY) };
  return item;
}

const seed = (name: string, item: Record<string, unknown>) => writeFile(path.join(root, 'social', 'queue', name), JSON.stringify(item, null, 2) + '\n');
const list = (dir: string) => readdir(path.join(root, 'social', dir));
const readJson = async (dir: string, name: string) => JSON.parse(await readFile(path.join(root, 'social', dir, name), 'utf8'));

async function runPoster() {
  vi.resetModules();
  const mod = await import('./post-queue.mjs');
  return mod.main();
}

/** `raw` is the response text verbatim (an HTML error page, an empty body); otherwise `body` is sent as JSON. */
type Res = { status?: number; body?: unknown; raw?: string; bytes?: Uint8Array };
type Call = { url: string; method: string; json: Record<string, unknown> | null };
const ok = (body: unknown = {}): Res => ({ status: 200, body });
const boom = (message: string) => () => {
  throw new Error(message);
};

function toResponse(r: Res) {
  const status = r.status ?? 200;
  const body = r.body ?? {};
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => r.raw ?? JSON.stringify(body),
    arrayBuffer: async () => (r.bytes ?? new Uint8Array([1, 2, 3, 4, 5])).buffer,
    headers: { get: () => null },
  };
}

type Step = Res | (() => Res);
type Steps = Partial<Record<'head' | 'reel' | 'imageContainer' | 'status' | 'publish' | 'facebook' | 'xInit' | 'xFinalize' | 'xStatus' | 'xImageUpload' | 'tweet', Step>>;

/** Routes every call the poster can make for a video item or its poster. */
function stubPlatforms(steps: Steps = {}) {
  const calls: Call[] = [];
  const pick = (key: keyof Steps, fallback: Res) => {
    const step = steps[key] ?? fallback;
    return typeof step === 'function' ? step() : step;
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (rawUrl: string, init: { method?: string; body?: unknown } = {}) => {
      const url = String(rawUrl);
      const method = init.method ?? 'GET';
      const json = typeof init.body === 'string' ? JSON.parse(init.body) : null;
      calls.push({ url, method, json });
      const res = (() => {
        if (method === 'HEAD') return pick('head', ok());
        if (url === `${GRAPH}/dummy-ig-account/media`) return json?.media_type === 'REELS' ? pick('reel', ok({ id: 'reel-1' })) : pick('imageContainer', ok({ id: 'image-1' }));
        if (/^https:\/\/graph\.facebook\.com\/v25\.0\/(reel|image)-1\?fields=status_code/.test(url)) return pick('status', ok({ status_code: 'FINISHED' }));
        if (url === `${GRAPH}/dummy-ig-account/media_publish`) return pick('publish', ok({ id: `ig-post-${json?.creation_id}` }));
        if (url.startsWith(`${GRAPH}/page-1?fields=access_token`)) return ok({ access_token: 'page-token' });
        if (url === `${GRAPH}/page-1/photos`) return pick('facebook', ok({ post_id: 'fb-1' }));
        if (url === VIDEO_URL || url === POSTER_URL) return ok();
        if (url === `${X_UPLOAD}/initialize`) return pick('xInit', ok({ data: { id: '777' } }));
        if (url === `${X_UPLOAD}/777/append`) return ok({ data: { expires_at: 1 } });
        if (url === `${X_UPLOAD}/777/finalize`) return pick('xFinalize', ok({ data: { id: '777', processing_info: { state: 'pending', check_after_secs: 0 } } }));
        if (url === `${X_UPLOAD}?command=STATUS&media_id=777`) return pick('xStatus', ok({ data: { id: '777', processing_info: { state: 'succeeded' } } }));
        if (url === 'https://api.x.com/2/media/metadata') return ok({ data: { id: '777' } });
        if (url === X_IMAGE_UPLOAD) return pick('xImageUpload', ok({ media_id_string: 'poster-media-1' }));
        if (url === 'https://upload.twitter.com/1.1/media/metadata/create.json') return ok();
        if (url === X_TWEETS) return pick('tweet', ok({ data: { id: 'tweet-1' } }));
        throw new Error(`unexpected fetch to ${method} ${url}`);
      })();
      return toResponse(res);
    }),
  );
  return calls;
}

const reelCalls = (calls: Call[]) => calls.filter((c) => c.json?.media_type === 'REELS');
const imageContainerCalls = (calls: Call[]) => calls.filter((c) => typeof c.json?.image_url === 'string');
const urls = (calls: Call[], method: string) => calls.filter((c) => c.method === method).map((c) => c.url);

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'social-poster-video-test-'));
  for (const dir of ['queue', 'posted', 'failed']) await mkdir(path.join(root, 'social', dir), { recursive: true });
  process.env = {
    ...savedEnv,
    X_API_KEY: 'dummy-key',
    X_API_KEY_SECRET: 'dummy-key-secret',
    X_ACCESS_TOKEN: 'dummy-token',
    X_ACCESS_TOKEN_SECRET: 'dummy-token-secret',
    IG_ACCESS_TOKEN: 'dummy-ig-token',
    IG_BUSINESS_ACCOUNT_ID: 'dummy-ig-account',
    SOCIAL_ROOT: root,
    SOCIAL_POSTER_REPORT: path.join(root, 'report.md'),
    SOCIAL_APPROVAL_KEY: KEY,
    SOCIAL_VIDEO_ENABLED: 'true',
    SOCIAL_IG_POLL_INTERVAL_MS: '0',
  };
  for (const name of ['SOCIAL_FREEZE', 'GITHUB_STEP_SUMMARY', 'FB_PAGE_ID', 'SOCIAL_IG_POLL_TIMEOUT_MS', 'SOCIAL_POSTER_NOTIFY']) delete process.env[name];
  process.exitCode = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...savedEnv };
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

describe('post-queue video: the kill switch', () => {
  it.each([undefined, '', 'false', '0', 'TRUE', 'yes'])('SOCIAL_VIDEO_ENABLED=%j posts the poster still as a photo, reason video-disabled', async (value) => {
    if (value === undefined) delete process.env.SOCIAL_VIDEO_ENABLED;
    else process.env.SOCIAL_VIDEO_ENABLED = value;
    process.env.FB_PAGE_ID = 'page-1';
    const calls = stubPlatforms();
    await seed('a-ig.json', videoItem('instagram'));

    const outcomes = await runPoster();

    expect(outcomes).toEqual([expect.objectContaining({ kind: 'posted', platform: 'instagram', fallback: 'poster', fallbackReason: 'video-disabled' })]);
    expect(reelCalls(calls)).toHaveLength(0);
    expect(imageContainerCalls(calls).map((c) => c.json)).toEqual([
      expect.objectContaining({ image_url: POSTER_URL, caption: 'the red card opens and scrolls. longlivets.com', alt_text: 'The Red era card opening on longlivets.com.' }),
    ]);
    // Switch off: only the poster has to be live, the video file is never asked for.
    expect(urls(calls, 'HEAD')).toEqual([POSTER_URL]);
    expect(calls.find((c) => c.url.endsWith('/photos'))?.json?.url).toBe(POSTER_URL);
    const posted = await readJson('posted', 'a-ig.json');
    expect(posted).toMatchObject({ fallback: 'poster', fallbackReason: 'video-disabled', media: [VIDEO], mediaKind: 'video', platformPostId: 'ig-post-image-1' });
    expect(await list('queue')).toEqual([]);
    expect(process.exitCode).toBe(0);
  });

  it('switch off on X: the poster goes up through the image upload, never the video upload', async () => {
    delete process.env.SOCIAL_VIDEO_ENABLED;
    const calls = stubPlatforms();
    await seed('a-x.json', videoItem('x'));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', fallback: 'poster', fallbackReason: 'video-disabled' });
    expect(calls.some((c) => c.url.startsWith(X_UPLOAD))).toBe(false);
    expect(urls(calls, 'GET')).toContain(POSTER_URL);
    expect(calls.find((c) => c.url === X_TWEETS)?.json).toEqual({ text: 'the red card opens and scrolls. longlivets.com', media: { media_ids: ['poster-media-1'] } });
  });
});

describe('post-queue video: Instagram Reels', () => {
  it('switch on: publishes the Reel, records no fallback, cross-posts the POSTER to Facebook', async () => {
    process.env.FB_PAGE_ID = 'page-1';
    const calls = stubPlatforms();
    await seed('a-ig.json', videoItem('instagram'));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', platform: 'instagram', facebookUrl: 'https://www.facebook.com/fb-1' });
    expect(outcomes[0]).not.toHaveProperty('fallback');
    expect(reelCalls(calls).map((c) => c.json)).toEqual([expect.objectContaining({ media_type: 'REELS', video_url: VIDEO_URL, share_to_feed: true })]);
    expect(imageContainerCalls(calls)).toHaveLength(0);
    // The deploy-lag preflight covers the video and the poster it may fall back to.
    expect(urls(calls, 'HEAD')).toEqual([VIDEO_URL, POSTER_URL]);
    expect(calls.find((c) => c.url.endsWith('/photos'))?.json).toMatchObject({ url: POSTER_URL, alt_text_custom: 'The Red era card opening on longlivets.com.' });
    const posted = await readJson('posted', 'a-ig.json');
    expect(posted.platformPostId).toBe('ig-post-reel-1');
    expect(posted).not.toHaveProperty('fallback');
  });

  it('a video that is not live yet WAITS (no attempt spent), like an image', async () => {
    const calls = stubPlatforms({ head: { status: 404 } });
    await seed('a-ig.json', videoItem('instagram'));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'waiting' });
    expect(calls.every((c) => c.method === 'HEAD')).toBe(true);
    expect((await readJson('queue', 'a-ig.json')).attempts).toBeUndefined();
  });

  it('container error with attempts left: RETRIES the video, no poster yet', async () => {
    const calls = stubPlatforms({ reel: { status: 400, body: { error: { message: 'video format not supported' } } } });
    await seed('a-ig.json', videoItem('instagram', { attempts: 1 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'retrying', attempts: 2 });
    expect(imageContainerCalls(calls)).toHaveLength(0);
    expect(calls.some((c) => c.url.includes('media_publish'))).toBe(false);
    expect((await readJson('queue', 'a-ig.json')).attempts).toBe(2);
    expect(await list('posted')).toEqual([]);
  });

  it('container error on the LAST attempt: posts the poster, fallback recorded with the reason', async () => {
    const calls = stubPlatforms({ reel: { status: 400, body: { error: { message: 'video format not supported' } } } });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', fallback: 'poster' });
    expect(outcomes[0].fallbackReason).toMatch(/Instagram Reels container failed.*video format not supported/);
    expect(reelCalls(calls)).toHaveLength(1);
    expect(imageContainerCalls(calls).map((c) => c.json?.image_url)).toEqual([POSTER_URL]);
    const posted = await readJson('posted', 'a-ig.json');
    expect(posted).toMatchObject({ fallback: 'poster', platformPostId: 'ig-post-image-1', attempts: 2 });
    expect(posted.fallbackReason).toMatch(/video format not supported/);
    expect(await list('failed')).toEqual([]);
    expect(await list('queue')).toEqual([]);
    expect(process.exitCode).toBe(0); // the day's post went out
    const report = await readFile(path.join(root, 'report.md'), 'utf8');
    expect(report).toMatch(/VIDEO could not be published, so its poster still was posted instead/);
  });

  it('three failing runs end in a poster post, never a missing post', async () => {
    stubPlatforms({ reel: { status: 500, body: { error: { message: 'An unknown error occurred' } } } });
    await seed('a-ig.json', videoItem('instagram'));

    const kinds = [];
    for (let run = 0; run < 3; run += 1) kinds.push((await runPoster())[0].kind);

    expect(kinds).toEqual(['retrying', 'retrying', 'posted']);
    expect(await readJson('posted', 'a-ig.json')).toMatchObject({ fallback: 'poster' });
  });

  it('processing timeout on the last attempt: falls back to the poster', async () => {
    process.env.SOCIAL_IG_POLL_TIMEOUT_MS = '1';
    let polls = 0;
    // The Reel never finishes; the poster's own container is ready at once.
    const calls = stubPlatforms({ status: () => ok({ status_code: (polls += 1) && reelPolling(calls) ? 'IN_PROGRESS' : 'FINISHED' }) });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(polls).toBeGreaterThan(0);
    expect(outcomes[0]).toMatchObject({ kind: 'posted', fallback: 'poster' });
    expect(outcomes[0].fallbackReason).toMatch(/still "IN_PROGRESS"/);
    expect(calls.filter((c) => c.url.includes('media_publish')).map((c) => c.json?.creation_id)).toEqual(['image-1']);
  });

  it('processing ERROR on the last attempt: falls back to the poster', async () => {
    const calls = stubPlatforms({ status: () => ok(reelPolling(calls) ? { status_code: 'ERROR', status: 'Error: unsupported video' } : { status_code: 'FINISHED' }) });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', fallback: 'poster' });
    expect(outcomes[0].fallbackReason).toMatch(/terminal status ERROR/);
  });

  it('publish TRANSPORT error: ambiguous — moved to failed/, never retried, NO poster fallback (even on the last attempt)', async () => {
    const calls = stubPlatforms({ publish: boom('socket hang up') });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'failed' });
    expect(outcomes[0].error).toMatch(/NOT auto-retried/);
    expect(imageContainerCalls(calls)).toHaveLength(0);
    expect(calls.filter((c) => c.url.includes('media_publish'))).toHaveLength(1);
    expect(await list('posted')).toEqual([]);
    expect(await readJson('failed', 'a-ig.json')).toMatchObject({ lastError: 'ambiguous' });
    expect(process.exitCode).toBe(1);
  });

  it('the poster fallback itself failing ends in failed/, with both errors on the record', async () => {
    stubPlatforms({ reel: { status: 400, body: { error: { message: 'video format not supported' } } }, imageContainer: { status: 400, body: { error: { message: 'image too small' } } } });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'failed', attempts: 3 });
    const failed = await readJson('failed', 'a-ig.json');
    expect(failed.failureReason).toMatch(/poster fallback failed: .*image too small.*after the video failed: .*video format not supported/);
    expect(failed).not.toHaveProperty('fallback');
  });

  it('a transport error on the POSTER\'s publish is ambiguous too', async () => {
    const calls = stubPlatforms({ reel: { status: 400, body: { error: { message: 'nope' } } }, publish: boom('ECONNRESET') });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'failed' });
    expect(await readJson('failed', 'a-ig.json')).toMatchObject({ lastError: 'ambiguous' });
    expect(calls.filter((c) => c.url.includes('media_publish'))).toHaveLength(1);
  });
});

/** True while the most recent container created was the Reel (so a status poll is the Reel's). */
function reelPolling(calls: Call[]) {
  const containers = calls.filter((c) => c.url.endsWith('/dummy-ig-account/media'));
  return containers[containers.length - 1]?.json?.media_type === 'REELS';
}

describe('post-queue video: X chunked upload', () => {
  it('switch on: INIT/APPEND/FINALIZE/STATUS then the tweet with the video media id', async () => {
    const calls = stubPlatforms();
    await seed('a-x.json', videoItem('x'));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', platform: 'x', url: 'https://x.com/longlivetscom/status/tweet-1' });
    expect(outcomes[0]).not.toHaveProperty('fallback');
    expect(calls.find((c) => c.url === `${X_UPLOAD}/initialize`)?.json).toEqual({ media_type: 'video/mp4', total_bytes: 5, media_category: 'tweet_video' });
    expect(calls.find((c) => c.url === X_TWEETS)?.json).toEqual({ text: 'the red card opens and scrolls. longlivets.com', media: { media_ids: ['777'] } });
    expect(calls.some((c) => c.url === X_IMAGE_UPLOAD)).toBe(false);
  });

  it.each([
    ['processing failed', { xStatus: ok({ data: { id: '777', processing_info: { state: 'failed' } } }) }, /X video processing failed/],
    ['INIT refused', { xInit: { status: 403, body: { title: 'Forbidden', detail: 'video upload not permitted' } } }, /X video INIT failed \(403\)/],
    ['FINALIZE refused', { xFinalize: { status: 400, body: { title: 'Invalid Request' } } }, /X video FINALIZE failed \(400\)/],
    ['the tweet REJECTED with a response (not a transport error)', { tweet: () => (tweetCount++ === 0 ? { status: 403, body: { detail: 'This user is not allowed to post a video longer than 2 minutes.' } } : ok({ data: { id: 'tweet-2' } })) }, /X post failed \(403\)/],
  ] as [string, Steps, RegExp][])('%s on the last attempt: posts the poster as a photo', async (_name, steps, reason) => {
    tweetCount = 0;
    const calls = stubPlatforms(steps);
    await seed('a-x.json', videoItem('x', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted', fallback: 'poster' });
    expect(outcomes[0].fallbackReason).toMatch(reason);
    expect(calls.filter((c) => c.url === X_IMAGE_UPLOAD)).toHaveLength(1);
    const tweets = calls.filter((c) => c.url === X_TWEETS);
    expect(tweets[tweets.length - 1].json).toEqual({ text: 'the red card opens and scrolls. longlivets.com', media: { media_ids: ['poster-media-1'] } });
    expect(await readJson('posted', 'a-x.json')).toMatchObject({ fallback: 'poster', media: [VIDEO] });
  });

  it('processing failed with attempts left: retries, no poster', async () => {
    const calls = stubPlatforms({ xStatus: ok({ data: { id: '777', processing_info: { state: 'failed' } } }) });
    await seed('a-x.json', videoItem('x'));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'retrying', attempts: 1 });
    expect(calls.some((c) => c.url === X_TWEETS || c.url === X_IMAGE_UPLOAD)).toBe(false);
  });

  it('tweet-create TRANSPORT error: ambiguous — failed/, no retry, NO poster fallback', async () => {
    const calls = stubPlatforms({ tweet: boom('ECONNRESET') });
    await seed('a-x.json', videoItem('x', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'failed' });
    expect(calls.some((c) => c.url === X_IMAGE_UPLOAD)).toBe(false);
    expect(calls.filter((c) => c.url === X_TWEETS)).toHaveLength(1);
    expect(await readJson('failed', 'a-x.json')).toMatchObject({ lastError: 'ambiguous' });
    expect(await list('posted')).toEqual([]);
  });
});

const HTML_502 = '<html><body><h1>502 Bad Gateway</h1></body></html>';
const publishCalls = (calls: Call[]) => calls.filter((c) => c.url.includes('media_publish'));
const tweetCalls = (calls: Call[]) => calls.filter((c) => c.url === X_TWEETS);

describe('post-queue video: only a DEFINITE rejection of the final publish call may retry or fall back', () => {
  it.each([
    ['503 with a JSON error', { status: 503, body: { error: { message: 'Service temporarily unavailable', code: 2 } } }],
    ['502 with an HTML page', { status: 502, raw: HTML_502 }],
    ['500 with an empty body', { status: 500, raw: '' }],
    ['400 with an unparseable body', { status: 400, raw: 'Bad Request' }],
    ['200 with an empty body', { status: 200, raw: '' }],
    ['200 with no post id', { status: 200, body: { success: true } }],
  ] as [string, Res][])('video + %s on media_publish: ambiguous — failed/, no retry, no poster call', async (_name, answer) => {
    for (const attempts of [0, 2]) {
      const calls = stubPlatforms({ publish: answer });
      await seed('a-ig.json', videoItem('instagram', { attempts }));

      const outcomes = await runPoster();

      expect(outcomes[0]).toMatchObject({ kind: 'failed' });
      expect(outcomes[0].error).toMatch(/NOT auto-retried/);
      expect(outcomes[0].error).toMatch(/Instagram media_publish for a Reel answered \d{3}.*the video may be live/);
      expect(imageContainerCalls(calls)).toHaveLength(0);
      expect(publishCalls(calls).map((c) => c.json?.creation_id)).toEqual(['reel-1']);
      expect(await list('queue')).toEqual([]);
      expect(await list('posted')).toEqual([]);
      const failed = await readJson('failed', 'a-ig.json');
      expect(failed).toMatchObject({ lastError: 'ambiguous', attempts: attempts + 1 });
      expect(failed).not.toHaveProperty('fallback');
      expect(process.exitCode).toBe(1);
      await rm(path.join(root, 'social', 'failed', 'a-ig.json'));
    }
  });

  it.each([
    ['500 with a JSON error', { status: 500, body: { title: 'Internal Server Error', status: 500 } }],
    ['503 with an HTML page', { status: 503, raw: HTML_502 }],
    ['403 with an empty body', { status: 403, raw: '' }],
    ['201 with no data.id', { status: 201, body: { data: {} } }],
  ] as [string, Res][])('video + %s on tweet create: ambiguous — failed/, no retry, no poster call', async (_name, answer) => {
    for (const attempts of [0, 2]) {
      const calls = stubPlatforms({ tweet: answer });
      await seed('a-x.json', videoItem('x', { attempts }));

      const outcomes = await runPoster();

      expect(outcomes[0]).toMatchObject({ kind: 'failed' });
      expect(outcomes[0].error).toMatch(/X tweet create for a video answered \d{3}.*the video may be live/);
      expect(calls.some((c) => c.url === X_IMAGE_UPLOAD)).toBe(false);
      expect(tweetCalls(calls).map((c) => c.json?.media)).toEqual([{ media_ids: ['777'] }]);
      expect(await list('queue')).toEqual([]);
      expect(await list('posted')).toEqual([]);
      expect(await readJson('failed', 'a-x.json')).toMatchObject({ lastError: 'ambiguous', attempts: attempts + 1 });
      await rm(path.join(root, 'social', 'failed', 'a-x.json'));
    }
  });

  it('video + 400 with a parsed error on media_publish: retries the video, then posts the poster on the last attempt', async () => {
    const rejected = { status: 400, body: { error: { message: 'The video file you selected is in a format that we don\'t support.', code: 352 } } };
    let calls: Call[] = [];
    const steps: Steps = { publish: () => (publishCalls(calls).length === 1 ? rejected : ok({ id: 'ig-post-poster' })) };
    await seed('a-ig.json', videoItem('instagram'));

    const kinds = [];
    for (let run = 0; run < 2; run += 1) {
      calls = stubPlatforms(steps);
      const outcomes = await runPoster();
      kinds.push(outcomes[0].kind);
      expect(imageContainerCalls(calls)).toHaveLength(0);
      expect(publishCalls(calls)).toHaveLength(1);
      expect((await readJson('queue', 'a-ig.json')).lastError).toMatch(/Instagram publish failed: .*format that we don't support/);
    }
    calls = stubPlatforms(steps);
    const last = await runPoster();

    expect([...kinds, last[0].kind]).toEqual(['retrying', 'retrying', 'posted']);
    expect(last[0]).toMatchObject({ fallback: 'poster' });
    expect(last[0].fallbackReason).toMatch(/Instagram publish failed/);
    expect(publishCalls(calls).map((c) => c.json?.creation_id)).toEqual(['reel-1', 'image-1']);
    expect(imageContainerCalls(calls).map((c) => c.json?.image_url)).toEqual([POSTER_URL]);
    expect(await readJson('posted', 'a-ig.json')).toMatchObject({ fallback: 'poster', platformPostId: 'ig-post-poster' });
    expect(await list('failed')).toEqual([]);
  });

  it('video + 400 with a parsed error on tweet create: retries the video, then posts the poster on the last attempt', async () => {
    const rejected = { status: 400, body: { title: 'Invalid Request', detail: 'One or more parameters to your request was invalid.', errors: [{ message: 'Your media IDs are invalid.' }] } };
    let calls: Call[] = [];
    const steps: Steps = { tweet: () => (tweetCalls(calls).length === 1 ? rejected : ok({ data: { id: 'tweet-poster' } })) };
    await seed('a-x.json', videoItem('x'));

    const kinds = [];
    for (let run = 0; run < 2; run += 1) {
      calls = stubPlatforms(steps);
      const outcomes = await runPoster();
      kinds.push(outcomes[0].kind);
      expect(calls.some((c) => c.url === X_IMAGE_UPLOAD)).toBe(false);
      expect(tweetCalls(calls)).toHaveLength(1);
      expect((await readJson('queue', 'a-x.json')).lastError).toMatch(/X post failed \(400\)/);
    }
    calls = stubPlatforms(steps);
    const last = await runPoster();

    expect([...kinds, last[0].kind]).toEqual(['retrying', 'retrying', 'posted']);
    expect(last[0]).toMatchObject({ fallback: 'poster', url: 'https://x.com/longlivetscom/status/tweet-poster' });
    expect(last[0].fallbackReason).toMatch(/X post failed \(400\)/);
    expect(tweetCalls(calls).map((c) => c.json?.media)).toEqual([{ media_ids: ['777'] }, { media_ids: ['poster-media-1'] }]);
    expect(await list('failed')).toEqual([]);
  });
});

describe('post-queue video: an IMAGE item\'s publish failures are exactly what they were (pinned)', () => {
  const photo = (platform: 'instagram' | 'x', overrides: Record<string, unknown> = {}) =>
    videoItem(platform, { media: ['/social/2026/scarf.jpg'], mediaKind: 'photo', videoId: undefined, posterImage: undefined, ...overrides });

  it.each([
    ['503 with a JSON error', { status: 503, body: { error: { message: 'Service temporarily unavailable' } } }, 'Instagram publish failed: {"error":{"message":"Service temporarily unavailable"}}'],
    ['502 with an HTML page', { status: 502, raw: HTML_502 }, `Instagram publish failed: ${HTML_502}`],
    ['200 with an empty body', { status: 200, raw: '' }, 'Instagram publish returned 200 with no id:'],
  ] as [string, Res, string][])('image + %s on media_publish: an ordinary retry, never ambiguous, failed/ only after the third attempt', async (_name, answer, message) => {
    await seed('a-ig.json', photo('instagram'));

    const seen = [];
    for (let run = 0; run < 3; run += 1) {
      const calls = stubPlatforms({ publish: answer });
      const outcomes = await runPoster();
      seen.push([outcomes[0].kind, outcomes[0].attempts]);
      expect(publishCalls(calls)).toHaveLength(1);
      expect(reelCalls(calls)).toHaveLength(0);
      if (run < 2) expect((await readJson('queue', 'a-ig.json')).lastError).toBe(message);
    }

    expect(seen).toEqual([
      ['retrying', 1],
      ['retrying', 2],
      ['failed', 3],
    ]);
    const failed = await readJson('failed', 'a-ig.json');
    expect(failed).toMatchObject({ attempts: 3, lastError: message });
    expect(failed.failureReason).not.toMatch(/NOT auto-retried/);
    expect(await list('posted')).toEqual([]);
  });

  it('image + 500 on tweet create: an ordinary retry with the same error text, never ambiguous', async () => {
    const calls = stubPlatforms({ tweet: { status: 500, raw: '' } });
    // A plain image item (the stub serves this jpg); one image is not a video item.
    await seed('a-x.json', photo('x', { media: [POSTER] }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'retrying', attempts: 1 });
    expect(calls.some((c) => c.url.startsWith(X_UPLOAD))).toBe(false);
    expect(tweetCalls(calls).map((c) => c.json?.media)).toEqual([{ media_ids: ['poster-media-1'] }]);
    expect(await readJson('queue', 'a-x.json')).toMatchObject({ attempts: 1, lastError: 'X post failed (500):' });
    expect(await list('failed')).toEqual([]);
  });

  it('a video\'s POSTER fallback is an image send: a 503 on the poster\'s own publish is an ordinary failure, not ambiguous', async () => {
    const calls = stubPlatforms({ reel: { status: 400, body: { error: { message: 'nope' } } }, publish: { status: 503, body: { error: { message: 'unavailable' } } } });
    await seed('a-ig.json', videoItem('instagram', { attempts: 2 }));

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'failed', attempts: 3 });
    expect(publishCalls(calls).map((c) => c.json?.creation_id)).toEqual(['image-1']);
    const failed = await readJson('failed', 'a-ig.json');
    expect(failed.lastError).not.toBe('ambiguous');
    expect(failed.failureReason).toMatch(/poster fallback failed: Instagram publish failed/);
  });
});

describe('post-queue video: an image item is untouched by the switch', () => {
  it.each(['true', undefined])('SOCIAL_VIDEO_ENABLED=%j: a photo posts as a photo with no fallback field', async (value) => {
    if (value === undefined) delete process.env.SOCIAL_VIDEO_ENABLED;
    const calls = stubPlatforms();
    const item = videoItem('instagram', { media: ['/social/2026/scarf.jpg'], mediaKind: 'photo', videoId: undefined, posterImage: undefined });
    await seed('a-ig.json', item);

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'posted' });
    expect(outcomes[0]).not.toHaveProperty('fallback');
    expect(reelCalls(calls)).toHaveLength(0);
    expect(await readJson('posted', 'a-ig.json')).not.toHaveProperty('fallback');
  });
});

describe('post-queue video: the tree-auto stamp signs the video AND the poster', () => {
  async function seedStamped() {
    const dir = path.join(root, 'apps', 'web', 'public', 'social', 'library', 'video');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'red-card.mp4'), 'version https://git-lfs.github.com/spec/v1\noid sha256:' + 'a'.repeat(64) + '\nsize 4200000\n');
    await writeFile(path.join(dir, 'red-card.jpg'), 'version https://git-lfs.github.com/spec/v1\noid sha256:' + 'b'.repeat(64) + '\nsize 180000\n');
    const item = videoItem('instagram');
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: new Date().toISOString(), pr: 1, message: 'run 1', contentHash: contentHash(item), mediaDigest: mediaDigest(item, mediaReader(root)) };
    item.approval = { ...unsigned, sig: signApproval(unsigned, KEY) };
    await seed('a-ig.json', item);
    return dir;
  }

  it('a stamped video item posts', async () => {
    stubPlatforms();
    await seedStamped();
    expect((await runPoster())[0]).toMatchObject({ kind: 'posted' });
  });

  it.each(['red-card.jpg', 'red-card.mp4'])('swapping %s after the stamp voids it: nothing is sent', async (file) => {
    const calls = stubPlatforms();
    const dir = await seedStamped();
    await writeFile(path.join(dir, file), 'version https://git-lfs.github.com/spec/v1\noid sha256:' + 'c'.repeat(64) + '\nsize 1\n');

    const outcomes = await runPoster();

    expect(outcomes[0]).toMatchObject({ kind: 'unapproved' });
    expect(outcomes[0].error).toMatch(/media changed \(or is missing\) since the tree-auto approval/);
    expect(calls).toHaveLength(0);
  });

  it('a missing poster file voids it too', async () => {
    const calls = stubPlatforms();
    const dir = await seedStamped();
    await rm(path.join(dir, 'red-card.jpg'));

    expect((await runPoster())[0]).toMatchObject({ kind: 'unapproved' });
    expect(calls).toHaveLength(0);
  });
});
