// The TikTok connector's path to a real post, against a fake Zernio. Nothing
// here can reach a network. Refusals before the post: platforms-tiktok-refusals.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_ID, API, KEY, PUBLIC_URL, fakeZernio, post, tempVideo, type Reply, type Routes } from './fake-zernio.test-helper';
import { postTikTokVideo, readTikTokStats, TIKTOK_LOOKUP, TIKTOK_POLL, TIKTOK_TIME } from './platforms-tiktok.mjs';

type Failure = Error & { code: string; uncertain: boolean; postId: string | null };
const input = { videoPath: tempVideo(), caption: 'the red era, then and now.', idempotencyKey: 'piece-1', dryRun: false };

/** Runs the connector; returns what it gave or threw, and what it sent. */
async function run(routes: Partial<Routes> = {}, over: Record<string, unknown> = {}) {
  const fake = fakeZernio(routes);
  let result = null;
  let error: Failure | null = null;
  try {
    result = await postTikTokVideo({ ...input, ...over }, fake.deps);
  } catch (thrown) {
    error = thrown as Failure;
  }
  return { ...fake, result, error };
}
const reply = (body: unknown, status = 200): Reply => ({ status, body });

afterEach(() => {
  vi.useRealTimers();
});

describe('a real post', () => {
  it('sends the documented calls in order and returns the public address', async () => {
    const { result, calls, sent } = await run();
    expect(result).toEqual({ postId: 'post1', publicUrl: PUBLIC_URL });
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      'GET /accounts',
      'GET /posts',
      `GET /accounts/${ACCOUNT_ID}/health`,
      `GET /accounts/${ACCOUNT_ID}/tiktok/creator-info`,
      'GET /posts',
      'GET /posts',
      'GET /posts',
      'POST /media/presign',
      'PUT /temp/v.mp4',
      'POST /posts',
      'POST /posts',
    ]);
    const [create] = sent('create');
    expect(create.headers['Idempotency-Key']).toBe('longlive-tiktok-piece-1');
    expect(create.body).toEqual({
      content: input.caption,
      externalId: 'longlive-tiktok-piece-1',
      mediaItems: [{ type: 'video', url: 'https://media.zernio.com/temp/v.mp4' }],
      platforms: [{ platform: 'tiktok', accountId: ACCOUNT_ID }],
      publishNow: true,
      tiktokSettings: {
        privacy_level: 'PUBLIC_TO_EVERYONE',
        allow_comment: true,
        allow_duet: true,
        allow_stitch: true,
        commercialContentType: 'brand_organic',
        content_preview_confirmed: true,
        express_consent_given: true,
      },
    });
    const [rehearsal] = sent('dryRun');
    expect(rehearsal.body).toEqual({ ...create.body, dryRun: true });
    expect(rehearsal.headers).not.toHaveProperty('Idempotency-Key');
  });

  it('gives the key to zernio.com only and lets no call follow a redirect', async () => {
    const { calls, sent } = await run();
    for (const call of calls) {
      expect(call.init.redirect).toBe('manual');
      expect(JSON.stringify(call.headers).includes(KEY)).toBe(call.url.startsWith(`${API}/`));
    }
    expect(sent('upload')[0].headers).toEqual({ 'Content-Type': 'video/mp4' });
  });

  it('turns off what the creator turned off in the app, and passes the disclosure on', async () => {
    const creator = reply({ privacyLevels: [{ value: 'PUBLIC_TO_EVERYONE' }], postingLimits: { interactionSettings: { allow_stitch: { enabled: false } } } });
    const { sent } = await run({ creator }, { disclosure: 'none', allowDuet: false });
    expect(sent('create')[0].body?.tiktokSettings).toMatchObject({ allow_comment: true, allow_duet: false, allow_stitch: false, commercialContentType: 'none' });
  });

  it('waits until the address exists, through failed reads', async () => {
    const waiting = { post: post({ status: 'uploading', platformPostUrl: null }) };
    const { result, sent } = await run({ create: reply(waiting, 201), read: ['network', reply({}, 500), reply(waiting), reply({ post: post() })] });
    expect(result?.publicUrl).toBe(PUBLIC_URL);
    expect([sent('read').length, sent('create').length]).toEqual([4, 1]);
  });

  it('stops waiting after a fixed number of reads and says the video may be public', async () => {
    const waiting = { post: post({ platformPostUrl: null }) };
    const { error, sent } = await run({ create: reply(waiting, 201), read: reply(waiting) });
    expect(error).toMatchObject({ code: 'ADDRESS_PENDING', uncertain: true, postId: 'post1' });
    expect(sent('read')).toHaveLength(TIKTOK_POLL.tries);
  });
});

describe('the time budget', () => {
  const minutes = (count: number) => count * 60_000;
  it('does not send the real post when the checks and the upload used up their part', async () => {
    const dryRun = { ...(reply({ dryRun: true, canPublish: true, tiktok: [{ accountId: ACCOUNT_ID, canPublish: true }] }) as object), takes: minutes(9) } as Reply;
    const { error, sent } = await run({ dryRun });
    expect(error).toMatchObject({ code: 'OUT_OF_TIME', uncertain: false });
    expect(sent('create')).toEqual([]);
  });
  it('starts no further call once the time is used up', async () => {
    const { error, sent } = await run({ accounts: { status: 503, takes: minutes(9) } });
    expect(error).toMatchObject({ code: 'ACCOUNT_CHECK_FAILED', uncertain: false });
    expect([sent('accounts').length, sent('byKey').length]).toEqual([1, 0]);
  });
  it.each([
    ['slow reads', { takes: minutes(3) }],
    ['endless waiting', {}],
  ])('ends within the documented 20 minutes: %s', async (_name, slow) => {
    const waiting = { status: 201, body: { post: post({ platformPostUrl: null }) } };
    const fake = fakeZernio({ create: { ...waiting, takes: minutes(3) }, read: { ...waiting, status: 200, ...slow } });
    const start = fake.clock.now;
    await expect(postTikTokVideo(input, fake.deps)).rejects.toMatchObject({ code: 'ADDRESS_PENDING', uncertain: true });
    // One reply may overrun in this fake; a real one is cut off by the timer.
    expect(fake.clock.now - start).toBeLessThanOrEqual(TIKTOK_TIME.beforePostMs + TIKTOK_TIME.afterPostMs);
    expect(TIKTOK_TIME.beforePostMs + TIKTOK_TIME.afterPostMs).toBe(minutes(20));
  });
  it('cuts a hanging call off at the deadline, not at its own timeout', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fake = fakeZernio({ byKey: { status: 200, body: { posts: [] }, takes: TIKTOK_TIME.beforePostMs - 5000 }, health: 'hang' });
    const outcome = postTikTokVideo(input, fake.deps).catch((error: unknown) => error);
    while (fake.sent('health').length === 0) await new Promise((resolve) => setImmediate(resolve));
    fake.clock.now += 5000;
    await vi.advanceTimersByTimeAsync(5000);
    expect(await outcome).toMatchObject({ code: 'ACCOUNT_CHECK_FAILED', message: expect.stringContaining('the time for this run is used up') });
    expect(fake.sent('health')).toHaveLength(1);
  });
});

describe('the answer to the real post', () => {
  it.each([400, 401, 402, 403, 404, 422, 429])('a documented %i refusal created nothing', async (status) => {
    const { error, sent } = await run({ create: reply({ error: 'no' }, status) });
    expect(error).toMatchObject({ code: status === 429 ? 'RATE_LIMITED' : 'POST_REFUSED', uncertain: false });
    expect(sent('create')).toHaveLength(1);
  });

  const unclear: [string, Reply][] = [
    ['a dropped connection', 'network'],
    ['a 500', reply({ error: 'oops' }, 500)],
    ['a 400 page that is not JSON', reply('<html>', 400)],
    ['a 201 without a post', reply({}, 201)],
    ['a redirect', reply('', 307)],
    ['a key still in use', reply({ error: 'x', code: 'idempotency_conflict' }, 409)],
  ];
  it.each(unclear)('%s: looks the post up by its key and never posts twice', async (_name, create) => {
    const found = await run({ create, byKey: [reply({ posts: [] }), reply({ posts: [] }), reply({ posts: [post()] })] });
    expect(found.result).toEqual({ postId: 'post1', publicUrl: PUBLIC_URL });
    expect(found.sent('byKey')[1].url).toContain('externalId=longlive-tiktok-piece-1');
    const lost = await run({ create });
    expect(lost.error).toMatchObject({ code: 'POST_UNCONFIRMED', uncertain: true });
    expect(lost.sent('byKey')).toHaveLength(1 + TIKTOK_LOOKUP.tries);
    expect([found.sent('create').length, lost.sent('create').length]).toEqual([1, 1]);
  });

  it('gives up on a post that never answers, and calls it uncertain', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fake = fakeZernio({ create: 'hang' });
    const outcome = postTikTokVideo(input, fake.deps).catch((error: unknown) => error);
    while (fake.sent('create').length === 0) await new Promise((resolve) => setImmediate(resolve));
    await vi.advanceTimersByTimeAsync(180_000);
    expect(await outcome).toMatchObject({ code: 'POST_UNCONFIRMED', uncertain: true });
    expect(fake.sent('create')).toHaveLength(1);
  });

  it('reports duplicate content as possibly public', async () => {
    const create = reply({ error: 'dup', code: 'duplicate_content', details: { existingPostId: 'old1' } }, 409);
    expect((await run({ create })).error).toMatchObject({ code: 'DUPLICATE_CONTENT', uncertain: true, postId: 'old1' });
  });

  it('reports a post the service holds for later as possibly public', async () => {
    const held = post({ status: 'pending', platformPostUrl: null, errorMessage: 'This post is queued (#1) and will publish automatically after 2026-12-14.' });
    expect((await run({ create: reply({ post: held }, 201) })).error).toMatchObject({ code: 'POST_HELD', uncertain: true, postId: 'post1' });
  });

  it.each([
    ['pending', undefined],
    ['pending', 'Publishing is paused until the payment method is updated.'],
    ['waiting_for_something_new', undefined],
    [undefined, undefined],
  ])('a post left in state %s (%s) is reported as held, not as at TikTok', async (status, errorMessage) => {
    const body = { post: post({ status, platformPostUrl: null, errorMessage }) };
    const { error } = await run({ create: reply(body, 201), read: reply(body) });
    expect(error).toMatchObject({ code: 'POST_HELD', uncertain: true, postId: 'post1' });
    expect(error?.message).toContain('may publish it by itself');
  });

  it('accepts our address whatever the case of the name', async () => {
    const publicUrl = 'https://www.tiktok.com/@Long.Live.Taylor2/video/1';
    expect((await run({ create: reply({ post: post({ platformPostUrl: publicUrl }) }, 201) })).result).toEqual({ postId: 'post1', publicUrl });
  });

  it.each([
    [{ status: 'failed', platformPostUrl: null, errorCategory: 'platform_rejected' }, 'POST_FAILED', false],
    [{ status: 'failed', platformPostUrl: null, errorCategory: 'platform_error' }, 'POST_FAILED', true],
    [{ status: 'failed', platformPostUrl: null }, 'POST_FAILED', true],
    [{ status: 'failed', platformPostUrl: null, platformPostId: '73', errorCategory: 'user_content' }, 'POST_FAILED', true],
    [{ status: 'cancelled' }, 'POST_CANCELLED', true],
    [{ removedFromPlatformAt: '2026-12-13T00:00:00Z' }, 'POST_REMOVED', true],
    [{ accountId: 'other' }, 'WRONG_POST', true],
    [{ platformPostUrl: 'https://www.tiktok.com/@another.brand/video/1' }, 'WRONG_ADDRESS', true],
    [{ platformPostUrl: 'https://www.tiktok.com.evil.example/@long.live.taylor2/video/1' }, 'WRONG_ADDRESS', true],
  ])('entry %j gives %s', async (entry, code, uncertain) => {
    expect((await run({ create: reply({ post: post(entry) }, 207) })).error).toMatchObject({ code, uncertain, postId: 'post1' });
  });
});

describe('a key used before', () => {
  it('returns the earlier post, with no new upload or post', async () => {
    const { result, sent } = await run({ byKey: reply({ posts: [post()] }) });
    expect(result).toEqual({ postId: 'post1', publicUrl: PUBLIC_URL });
    expect([...sent('presign'), ...sent('dryRun'), ...sent('create')]).toEqual([]);
  });
  it('reports an earlier failure, and several posts for one key', async () => {
    const failed = post({ status: 'failed', platformPostUrl: null, errorCategory: 'user_content' });
    expect((await run({ byKey: reply({ posts: [failed] }) })).error).toMatchObject({ code: 'POST_FAILED', uncertain: false });
    expect((await run({ byKey: reply({ posts: [post(), post({}, { _id: 'post2' })] }) })).error).toMatchObject({ code: 'DUPLICATE_POSTS', uncertain: true });
  });
  it('does not post when it cannot check', async () => {
    const { error, sent } = await run({ byKey: reply({}, 503) });
    expect(error).toMatchObject({ code: 'LOOKUP_FAILED', uncertain: false });
    expect(sent('create')).toEqual([]);
  });
});

describe('secrets', () => {
  const secrets = [KEY, encodeURIComponent(KEY), 'sig123', ACCOUNT_ID];
  const leak = { error: `Bearer ${KEY} key=${KEY} for ${ACCOUNT_ID} ${encodeURIComponent(KEY)} https://h.example/x?X-Amz-Signature=sig123` };
  const routes = ['accounts', 'byKey', 'health', 'creator', 'recent', 'presign', 'upload', 'dryRun', 'create'] as const;
  it.each(routes)('an echoing or broken %s call leaks nothing', async (route) => {
    for (const answer of [reply(leak, 400), reply(JSON.stringify(leak).slice(0, -1), 500), 'network' as const]) {
      const { error, lines } = await run({ [route]: answer });
      expect(error).not.toBeNull();
      const text = `${error?.message} ${error?.stack} ${JSON.stringify(error)} ${String(error?.cause)} ${lines.join('\n')}`;
      // Before the account list is read, its id is not known and cannot be hidden.
      for (const secret of route === 'accounts' ? secrets.slice(0, 3) : secrets) expect(text).not.toContain(secret);
    }
  });
  it('a failed entry that quotes the key leaks nothing', async () => {
    const { error } = await run({ create: reply({ post: post({ status: 'failed', platformPostUrl: null, errorMessage: leak.error }) }, 207) });
    for (const secret of secrets) expect(error?.message).not.toContain(secret);
  });
});

describe('secrets in other spellings', () => {
  const spell = (text: string) => ({
    'escaped slashes': text.replaceAll('/', '\\/'),
    'twice escaped slashes': text.replaceAll('/', '\\\\/'),
    'percent-encoded': encodeURIComponent(text),
    'percent-encoded in lower case': encodeURIComponent(text).replace(/%../g, (code) => code.toLowerCase()),
    'percent-encoded twice': encodeURIComponent(encodeURIComponent(text)),
    'unicode escapes': text.replace(/[/?=&+]/g, (char) => `\\u00${char.charCodeAt(0).toString(16)}`),
  });
  const keys = spell(KEY);
  const addresses = spell('https://bucket.example/temp/v.mp4?X-Amz-Credential=cred456&X-Amz-Signature=sig123');
  it.each(Object.keys(keys) as (keyof typeof keys)[])('%s', async (how) => {
    for (const body of [keys[how], addresses[how], `<p>${keys[how]}</p>`, { error: `${addresses[how]} ${keys[how]}` }]) {
      const message = String((await run({ presign: reply(body, 400) })).error?.message);
      for (const secret of ['sig123', 'cred456', 'Key=0123', 'Key%', '0123456789', KEY]) expect(message).not.toContain(secret);
      expect(message).toContain('[hidden]');
    }
  });
  it('a long text is cut after it is cleaned, so no half of a key is left', async () => {
    const text = `${'x'.repeat(290)}${KEY}`;
    const failed = { post: post({ status: 'failed', platformPostUrl: null, errorMessage: text }) };
    expect((await run({ create: reply(failed, 207) })).error?.message).not.toContain(KEY.slice(0, 6));
    expect((await run({ health: reply({ platform: 'tiktok', username: 'long.live.taylor2', status: 'error', issues: [text] }) })).error?.message).not.toContain(KEY.slice(0, 6));
  });
  it('a page that is no JSON is quoted briefly', async () => {
    const { error } = await run({ presign: reply(`<html>${'y'.repeat(5000)}`, 500) });
    expect(error?.message.length).toBeLessThan(160);
  });
});

describe('readTikTokStats', () => {
  const read = (routes: Partial<Routes>, postId = 'post1') => readTikTokStats({ postId }, fakeZernio(routes).deps);
  const entry = (over: object, status = 200) => ({
    stats: reply({ platformAnalytics: [{ platform: 'tiktok', accountId: ACCOUNT_ID, syncStatus: 'synced', platformPostUrl: PUBLIC_URL, ...over }] }, status),
  });
  const analytics = { views: 120, likes: 9, comments: 0, shares: 2, igReelsAvgWatchTime: 6400, lastUpdated: '2026-12-13T10:00:00Z' };
  it('returns the numbers, and null for those of the first two days that still read 0', async () => {
    const early = { reach: 0, saves: 0, follows: 0, profileViews: 0, retentionCurve: {} };
    expect(await read(entry({ analytics: { ...analytics, ...early } }))).toEqual({
      postId: 'post1',
      publicUrl: PUBLIC_URL,
      status: 'synced',
      views: 120,
      likes: 9,
      comments: 0,
      shares: 2,
      averageWatchSeconds: 6.4,
      reach: null,
      saves: null,
      follows: null,
      profileViews: null,
      heldAt3s: null,
      updatedAt: '2026-12-13T10:00:00Z',
    });
  });
  it('returns the later numbers once they are there, a real 0 included', async () => {
    const later = { reach: 110, saves: 0, follows: 1, profileViews: 4, retentionCurve: { 0: 1, 3: 0.61 } };
    expect(await read(entry({ analytics: { ...analytics, ...later } }))).toMatchObject({ reach: 110, saves: 0, follows: 1, profileViews: 4, heldAt3s: 0.61 });
  });
  it('gives null, not 0, for what is not reported yet', async () => {
    expect(await read(entry({ syncStatus: 'pending', analytics: { views: 0 } }, 202))).toMatchObject({ status: 'pending', views: null, averageWatchSeconds: null });
    expect(await read({ stats: reply({ syncStatus: 'pending' }, 202) })).toMatchObject({ status: 'pending', views: null });
    expect(await read(entry({ analytics: { ...analytics, igReelsAvgWatchTime: 0 } }))).toMatchObject({ views: 120, averageWatchSeconds: null });
  });
  it('refuses another account, a missing account, a failed read and a bad id', async () => {
    await expect(read(entry({ accountId: 'other', analytics }))).rejects.toMatchObject({ code: 'WRONG_POST' });
    await expect(read({ accounts: reply({ accounts: [] }) })).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    await expect(read({ stats: reply({ error: 'x' }, 424) })).rejects.toMatchObject({ code: 'STATS_FAILED' });
    await expect(read({}, '../x')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});
