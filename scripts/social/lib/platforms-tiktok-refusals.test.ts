// Everything that must stop a TikTok post before it is sent: wrong account,
// wrong file, the daily limit, a refused dry run, SOCIAL_FREEZE.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_ID, account, fakeZernio, mp4, post, tempVideo, type Reply, type Routes } from './fake-zernio.test-helper';
import { postTikTokVideo } from './platforms-tiktok.mjs';
import { readTikTokVideo } from './tiktok-video-file.mjs';

const video = tempVideo();
const input = { videoPath: video, caption: 'the red era, then and now.', idempotencyKey: 'piece-1', dryRun: false };
const reply = (body: unknown, status = 200): Reply => ({ status, body });

async function run(routes: Partial<Routes> = {}, over: Record<string, unknown> = {}) {
  const fake = fakeZernio(routes);
  let result = null;
  let error: (Error & { code: string; uncertain: boolean }) | null = null;
  try {
    result = await postTikTokVideo({ ...input, ...over }, fake.deps);
  } catch (thrown) {
    error = thrown as NonNullable<typeof error>;
  }
  return { ...fake, result, error };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the account', () => {
  const cases: [string, unknown, string][] = [
    ['only another brand', { accounts: [account({ username: 'another.brand' })] }, 'ACCOUNT_NOT_FOUND'],
    ['names that only look like ours', { accounts: [account({ username: 'Long.Live.Taylor2' }), account({ username: 'long.live.taylor' })] }, 'ACCOUNT_NOT_FOUND'],
    ['our name on another platform', { accounts: [account({ platform: 'instagram' })] }, 'ACCOUNT_NOT_FOUND'],
    ['two matches', { accounts: [account(), account({ _id: 'second' })] }, 'ACCOUNT_AMBIGUOUS'],
    ['an entry renamed to us whose address is another account', { accounts: [account({ profileUrl: 'https://www.tiktok.com/@another.brand' })] }, 'ACCOUNT_MISMATCH'],
    ['an incomplete list', { accounts: [account()], pagination: { nextCursor: 'x' } }, 'ACCOUNT_CHECK_FAILED'],
    ['no list', { hello: 1 }, 'ACCOUNT_CHECK_FAILED'],
    ['an account without an id', { accounts: [account({ _id: undefined })] }, 'ACCOUNT_CHECK_FAILED'],
    ['a dead connection', { accounts: [account({ needsReconnection: true })] }, 'ACCOUNT_UNHEALTHY'],
    ['an inactive account', { accounts: [account({ isActive: false })] }, 'ACCOUNT_UNHEALTHY'],
    ['a posting cooldown', { accounts: [account({ rateLimitedUntil: '2999-01-01T00:00:00Z' })] }, 'ACCOUNT_UNHEALTHY'],
  ];
  it.each([
    ['nothing', undefined],
    ['an empty text', ''],
    ['another site', 'https://evil.com/@long.live.taylor2'],
    ['a look-alike site', 'https://www.tiktok.com.evil.com/@long.live.taylor2'],
    ['a short link', 'https://vm.tiktok.com/ZMabc/'],
    ['an address without a name', 'https://www.tiktok.com/'],
    ['plain http', 'http://www.tiktok.com/@long.live.taylor2'],
    ['no address at all', 'long.live.taylor2'],
  ])('refuses when the profile address is %s, and says what else could confirm it', async (_name, profileUrl) => {
    const videos = reply({ posts: [{ permalink: 'https://www.tiktok.com/@long.live.taylor2/video/1' }, { permalink: 'https://www.tiktok.com/@another.brand/video/2' }] });
    const { error, sent } = await run({ accounts: reply({ accounts: [account({ profileUrl, platformUserId: 'open-id-1' })] }), videos });
    expect(error).toMatchObject({ code: 'ACCOUNT_MISMATCH', uncertain: false });
    expect(error?.message).toContain(profileUrl ? 'not an https tiktok.com/@name one' : 'no profile address (profileUrl)');
    expect(error?.message).toContain('is supplied; 1 of its 2 latest TikTok videos');
    expect(error?.message).not.toMatch(/open-id-1|another\.brand|evil/);
    expect([...sent('byKey'), ...sent('presign'), ...sent('create')]).toEqual([]);
  });
  it('accepts our profile address whatever the case of the name', async () => {
    expect((await run({ accounts: reply({ accounts: [account({ profileUrl: 'https://tiktok.com/@Long.Live.Taylor2?lang=en' })] }) })).error).toBeNull();
  });

  it.each(cases)('refuses %s before uploading anything', async (_name, body, code) => {
    const { error, sent } = await run({ accounts: reply(body) });
    expect(error).toMatchObject({ code, uncertain: false });
    expect([...sent('presign'), ...sent('create')]).toEqual([]);
  });

  const good = { platform: 'tiktok', username: 'long.live.taylor2', status: 'healthy', tokenStatus: { valid: true }, permissions: { canPost: true } };
  it.each([
    [{ ...good, status: 'error' }, 'ACCOUNT_UNHEALTHY'],
    [{ ...good, status: undefined }, 'ACCOUNT_UNHEALTHY'],
    [{ ...good, tokenStatus: { valid: false } }, 'ACCOUNT_UNHEALTHY'],
    [{ ...good, permissions: {} }, 'ACCOUNT_UNHEALTHY'],
    [{ ...good, publishingRestriction: { reason: 'suspended' } }, 'ACCOUNT_UNHEALTHY'],
    [{ ...good, username: 'another.brand' }, 'ACCOUNT_MISMATCH'],
  ])('refuses health %j', async (body, code) => {
    const { error, sent } = await run({ health: reply(body) });
    expect(error).toMatchObject({ code, uncertain: false });
    expect(sent('create')).toEqual([]);
  });

  it('lets a health warning through when posting itself is fine, and logs it', async () => {
    const { error, lines } = await run({ health: reply({ ...good, status: 'warning', issues: ['analytics are late'] }) });
    expect(error).toBeNull();
    expect(lines.join()).toContain('analytics are late');
  });

  it.each([
    [{ creator: { canPostMore: false }, privacyLevels: [{ value: 'PUBLIC_TO_EVERYONE' }] }, 'DAILY_LIMIT'],
    [{ privacyLevels: [{ value: 'SELF_ONLY' }] }, 'ACCOUNT_UNHEALTHY'],
    [{ privacyLevels: [{ value: 'PUBLIC_TO_EVERYONE' }], commercialContentTypes: [{ value: 'none' }] }, 'DISCLOSURE_UNAVAILABLE'],
    [{ privacyLevels: [{ value: 'PUBLIC_TO_EVERYONE' }], postingLimits: { maxVideoDurationSec: 5 } }, 'INVALID_VIDEO'],
    [{}, 'ACCOUNT_CHECK_FAILED'],
  ])('refuses creator info %j', async (body, code) => {
    expect((await run({ creator: reply(body) })).error).toMatchObject({ code, uncertain: false });
  });
});

describe('the limit of 15 a day', () => {
  const recent = (count: number, entry = {}) =>
    reply({ posts: Array.from({ length: count }, (_, i) => post({ publishedAt: new Date().toISOString(), ...entry }, { _id: `p${i}`, externalId: undefined })) });
  it('refuses the sixteenth, counting posts Zernio still holds', async () => {
    for (const routes of [recent(15), recent(15, { status: 'pending', publishedAt: undefined })]) {
      const { error, sent } = await run({ recent: routes });
      expect(error).toMatchObject({ code: 'DAILY_LIMIT', uncertain: false });
      expect(error?.message).toContain('the limit is 15');
      expect(sent('presign')).toEqual([]);
    }
  });
  it('does not count failed posts, older posts or another account', async () => {
    for (const routes of [recent(14), recent(15, { status: 'failed' }), recent(15, { publishedAt: '2020-01-01T00:00:00Z' }), recent(15, { accountId: 'other' })]) {
      expect((await run({ recent: routes })).error).toBeNull();
    }
  });
  it('counts held posts whatever their age, once each', async () => {
    const old = { status: 'pending', publishedAt: undefined, platformPostUrl: undefined };
    const { error, sent } = await run({ recent: recent(1), waiting: recent(15, old) });
    expect(error).toMatchObject({ code: 'DAILY_LIMIT', uncertain: false });
    expect(sent('waiting').map((call) => new URL(call.url).searchParams.get('status'))).toEqual(['scheduled', 'publishing']);
    expect((await run({ recent: recent(14), waiting: recent(14, old) })).error).toBeNull();
  });
  it('reads every page, and refuses a list that does not end', async () => {
    const page = (count: number, nextCursor: string | null) => ({ status: 200, body: { posts: Array.from({ length: count }, (_, i) => post({ status: 'pending' }, { _id: `${nextCursor}${i}` })), pagination: { nextCursor } } });
    const two = await run({ recent: [page(8, 'c2'), page(7, null)] });
    expect(two.error).toMatchObject({ code: 'DAILY_LIMIT' });
    expect(two.sent('recent')[1].url).toContain('cursor=c2');
    expect((await run({ recent: page(1, 'again') })).error).toMatchObject({ code: 'LIMIT_CHECK_FAILED', uncertain: false });
  });
  it('asks only for what the docs describe, and leaves out the filter they give for published posts only', async () => {
    const { calls } = await run();
    for (const call of calls.filter((each) => each.method === 'GET' && each.path === '/posts')) {
      const query = Object.fromEntries(new URL(call.url).searchParams);
      expect(Object.keys(query).filter((name) => !['platform', 'view', 'updatedSince', 'status', 'externalId', 'sortBy', 'limit'].includes(name))).toEqual([]);
      expect(query).toMatchObject({ sortBy: 'created-asc', limit: '100' });
    }
  });
  it('refuses when the posts cannot be counted', async () => {
    expect((await run({ waiting: reply({}, 500) })).error).toMatchObject({ code: 'LIMIT_CHECK_FAILED', uncertain: false });
    expect((await run({ recent: reply({}, 500) })).error).toMatchObject({ code: 'LIMIT_CHECK_FAILED', uncertain: false });
  });
});

describe('the dry run', () => {
  it('goes through the service check and never sends the real post', async () => {
    const { result, sent } = await run({}, { dryRun: true });
    expect(result).toEqual({ postId: null, publicUrl: null });
    expect([sent('upload').length, sent('dryRun').length, sent('create').length]).toEqual([1, 1, 0]);
  });
  const no: [string, Reply, string][] = [
    ['a no', reply({ dryRun: true, canPublish: false, tiktok: [{ accountId: ACCOUNT_ID, canPublish: false, reason: 'at capacity' }] }), 'at capacity'],
    ['a yes for another account', reply({ dryRun: true, canPublish: true, tiktok: [{ accountId: 'other', canPublish: true, reason: 'fine' }] }), ''],
    ['an answer that is no dry run', reply({ canPublish: true, tiktok: [{ accountId: ACCOUNT_ID, canPublish: true }] }), ''],
    ['an error', reply({ error: 'bad settings' }, 400), 'bad settings'],
    ['no answer', 'network', 'ECONNRESET'],
  ];
  it.each(no)('%s stops the real post too', async (_name, dryRun, text) => {
    const { error, sent } = await run({ dryRun });
    expect(error).toMatchObject({ code: 'DRY_RUN_REFUSED', uncertain: false });
    expect(error?.message).toContain(text);
    expect(sent('create')).toEqual([]);
  });
  it('raises the alarm if the service posts on a dry run', async () => {
    const { error } = await run({ dryRun: reply({ post: post() }, 201) }, { dryRun: true });
    expect(error).toMatchObject({ code: 'DRY_RUN_POSTED', uncertain: true, postId: 'post1' });
  });
});

describe('the upload', () => {
  it.each(['http://bucket.example/v.mp4', 'https://user:pw@bucket.example/v.mp4', 'nonsense'])('refuses the address %s', async (uploadUrl) => {
    const { error, sent } = await run({ presign: reply({ uploadUrl, publicUrl: 'https://media.zernio.com/v.mp4' }) });
    expect(error).toMatchObject({ code: 'UPLOAD_REFUSED', uncertain: false });
    expect(sent('upload')).toEqual([]);
  });
  it('retries a failed upload, but not a redirected one', async () => {
    expect((await run({ upload: ['network', reply('', 503), reply('')] })).error).toBeNull();
    const redirects: Reply[] = [reply('', 302), { status: 0, type: 'opaqueredirect', body: '' }];
    for (const upload of redirects) {
      const { error, sent } = await run({ upload });
      expect(error).toMatchObject({ code: 'UPLOAD_FAILED', uncertain: false });
      expect([sent('upload').length, sent('create').length]).toEqual([1, 0]);
    }
  });
});

describe('what is refused before any call', () => {
  it.each([
    [{ dryRun: undefined }, 'INVALID_INPUT'],
    [{ dryRun: 'false' }, 'INVALID_INPUT'],
    [{ idempotencyKey: '' }, 'INVALID_INPUT'],
    [{ idempotencyKey: 'x'.repeat(201) }, 'INVALID_INPUT'],
    [{ caption: ' ' }, 'INVALID_INPUT'],
    [{ caption: 'x'.repeat(2201) }, 'INVALID_INPUT'],
    [{ disclosure: 'brand_content' }, 'INVALID_INPUT'],
    [{ videoPath: `${video}.missing` }, 'INVALID_VIDEO'],
    [{ videoPath: undefined }, 'INVALID_VIDEO'],
    [{ videoPath: tempVideo(mp4({ width: 1920, height: 1080 })) }, 'INVALID_VIDEO'],
  ])('%j', async (over, code) => {
    const { error, calls } = await run({}, over);
    expect(error).toMatchObject({ code, uncertain: false });
    expect(calls).toEqual([]);
  });
  it('a real post under SOCIAL_FREEZE, while a dry run still works', async () => {
    vi.stubEnv('SOCIAL_FREEZE', 'true');
    const real = await run();
    expect(real.error).toMatchObject({ code: 'FROZEN', uncertain: false });
    expect(real.calls).toEqual([]);
    expect((await run({}, { dryRun: true })).error).toBeNull();
  });
  it('a freeze set while the video was uploading', async () => {
    const fake = fakeZernio();
    const send = fake.deps.fetch;
    const fetch: typeof send = async (url, init) => {
      if (init?.method === 'PUT') vi.stubEnv('SOCIAL_FREEZE', 'true');
      return send(url, init);
    };
    await expect(postTikTokVideo(input, { ...fake.deps, fetch })).rejects.toMatchObject({ code: 'FROZEN', uncertain: false });
    expect([fake.sent('dryRun').length, fake.sent('create').length]).toEqual([1, 0]);
  });
  it('a freeze seen by a live read, and a live read that fails', async () => {
    for (const second of [async () => true, async () => Promise.reject(new Error('no access'))]) {
      const fake = fakeZernio();
      const isFrozen = vi.fn().mockResolvedValueOnce(false).mockImplementation(second);
      await expect(postTikTokVideo(input, { ...fake.deps, isFrozen })).rejects.toMatchObject({ code: 'FROZEN', uncertain: false });
      expect([isFrozen.mock.calls.length, fake.sent('create').length]).toEqual([2, 0]);
    }
  });
  it('a missing key', async () => {
    await expect(postTikTokVideo(input, { ...fakeZernio().deps, apiKey: '' })).rejects.toMatchObject({ code: 'NO_API_KEY', uncertain: false });
  });
});

describe('readTikTokVideo', () => {
  const read = (bytes: Buffer) => readTikTokVideo(tempVideo(bytes));
  it.each([[{}], [{ width: 720, height: 1280 }], [{ width: 608, height: 1080 }], [{ seconds: 3 }], [{ seconds: 60 }]])('accepts %j', async (shape) => {
    const bytes = mp4(shape);
    expect((await read(bytes)).bytes.equals(bytes)).toBe(true);
  });
  it.each([
    [{ seconds: 2.9 }, /runs 2.90 s/],
    [{ seconds: 60.1 }, /runs 60.10 s/],
    [{ width: 1080, height: 1080 }, /not upright 9:16/],
    [{ width: 360, height: 640 }, /not upright 9:16/],
    [{ rotated: true }, /rotated/],
    [{ tracks: 0 }, /0 video tracks/],
    [{ tracks: 2 }, /2 video tracks/],
    [{ bytes: 100 }, /only \d+ bytes/],
  ])('refuses %j', async (shape, message) => {
    await expect(read(mp4(shape))).rejects.toThrow(message);
  });
  it('refuses a cut-off file, a file that is no mp4, an LFS pointer and a folder', async () => {
    await expect(read(mp4().subarray(0, 15_000))).rejects.toThrow('cut short');
    await expect(read(Buffer.alloc(20_000, 'x'))).rejects.toThrow('not a readable mp4');
    await expect(read(Buffer.from('version https://git-lfs.github.com/spec/v1\n'))).rejects.toThrow('LFS pointer');
    await expect(readTikTokVideo('.')).rejects.toThrow('no such file');
  });
});
