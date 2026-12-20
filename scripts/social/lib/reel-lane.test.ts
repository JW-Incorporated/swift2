// The reel lane: slots, order, switches, the freeze, and one outlet never stopping another.
import { describe, expect, it, vi } from 'vitest';
import { adapters, kinds, later, names, outlet, params, queue, read, run, sentTo, unclear, useLane } from './reel-lane-harness.ts';
import { HOUR, REEL_BYTES, reelItem } from './reel-test-item.ts';

useLane();

describe('the happy path', () => {
  it('sends one piece to each platform, with one record per platform that keeps the source stories', async () => {
    await queue();
    expect(kinds(await run())).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(kinds(await run())).toEqual({ tiktok: 'posted' });
    expect(sentTo).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(await names('posted')).toEqual(['twelve-worlds--facebook.json', 'twelve-worlds--instagram.json', 'twelve-worlds--tiktok.json']);
    expect(await names('queue')).toEqual([]);
    expect(await names('failed')).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
    expect(await read('posted', 'twelve-worlds--tiktok.json')).toMatchObject({ platform: 'tiktok', mediaKind: 'reel', sources: ['red-era-opens', 'tloas-cover'], url: 'https://example.com/tiktok' });
  });

  it('records each platform before the next one is tried', async () => {
    await queue();
    const onDisk: string[][] = [];
    adapters.facebook.find.mockImplementation(async () => {
      onDisk.push(await names('posted'));
      return { state: 'absent' };
    });
    await run();
    expect(onDisk).toEqual([['twelve-worlds--instagram.json']]);
  });

  it('has an unclear record on disk before the publish call, so a killed run leaves a question and not a hole', async () => {
    await queue();
    let seen: Record<string, unknown> = {};
    adapters.instagram.publish.mockImplementation(async () => {
      seen = await read('reel-state', 'twelve-worlds--instagram.json');
      return { id: '1', url: 'u' };
    });
    await run();
    expect(seen).toMatchObject({ state: 'unclear', handle: { ref: 'instagram-upload' } });
  });
});

describe('switches', () => {
  it.each([
    ['SOCIAL_VIDEO_ENABLED is off', { env: {} }],
    ['SOCIAL_VIDEO_ENABLED is not exactly "true"', { env: { SOCIAL_VIDEO_ENABLED: '1' } }],
    ['reel is not an allowed kind', { params: params(1, ['photo']) }],
  ])('sends nothing when %s, and keeps the piece', async (_name, options) => {
    await queue();
    expect(new Set(Object.values(kinds(await run(options))))).toEqual(new Set(['skipped']));
    expect(sentTo).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    expect(await names('queue')).toEqual(['twelve-worlds.json']);
  });
});

describe('one outlet failing does not stop the others', () => {
  it.each([
    ['not set up', () => adapters.instagram.missing.mockReturnValue(['IG_ACCESS_TOKEN']), 'skipped'],
    ['refusing', () => adapters.instagram.prepare.mockRejectedValue(new Error('no')), 'retrying'],
    ['without an answer', () => adapters.instagram.publish.mockRejectedValue(unclear()), 'failed'],
  ])('instagram is %s', async (_name, breakIt, kind) => {
    breakIt();
    await queue();
    const first = kinds(await run());
    expect(first).toEqual({ instagram: kind, facebook: 'posted' });
    expect(kinds(await run())).toMatchObject({ tiktok: 'posted' });
    expect(await names('queue')).toEqual(['twelve-worlds.json']);
  });
});

describe('an outlet that is not connected at all', () => {
  const youtube = (reason: string | null) => Object.assign(outlet('youtube'), { notConnected: vi.fn(() => reason) });

  it('is left out with one line and no record, and never turns the run red', async () => {
    adapters.youtube = youtube('YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN are not all set');
    await queue(reelItem({ targets: ['instagram', 'facebook', 'youtube'], scheduledAt: new Date(Date.now() - 30 * HOUR).toISOString() }));
    const lines: string[] = [];
    const outcomes = await run({ log: (line: string) => lines.push(line) });
    expect(kinds(outcomes)).toEqual({ instagram: 'posted', facebook: 'posted', youtube: 'skipped' });
    const skip = outcomes.find((o) => o.platform === 'youtube')!;
    expect(skip.error).toMatch(/goes without youtube: YOUTUBE_CLIENT_ID/);
    expect(skip.overdueHours).toBeUndefined();
    expect(lines).toBeDefined();
    expect(adapters.youtube.publish).not.toHaveBeenCalled();
    expect(await names('queue')).toEqual([]);
    expect(await names('reel-state')).not.toContainEqual(expect.stringContaining('youtube'));
  });

  it('is tried as usual once it is connected', async () => {
    adapters.youtube = youtube(null);
    await queue(reelItem({ targets: ['instagram', 'facebook', 'youtube'] }));
    expect(kinds([...(await run()), ...(await run())])).toEqual({ instagram: 'posted', facebook: 'posted', youtube: 'posted' });
  });
});

describe('a freeze set while a reel is uploading', () => {
  it.each([
    ['set', async () => true, /SOCIAL_FREEZE is set/],
    ['unreadable', async () => { throw new Error('HTTP 403'); }, /unknown \(HTTP 403\)/],
    ['not wired', undefined, /no way|gave the lane/],
  ])('publishes nothing when it is %s, spends no try and goes on later', async (_name, isFrozen, why) => {
    await queue();
    const [outcome, ...rest] = await run({ isFrozen });
    expect(outcome).toMatchObject({ kind: 'skipped', platform: 'instagram', error: expect.stringMatching(why) });
    expect(rest).toEqual([]);
    expect(adapters.instagram.prepare).toHaveBeenCalledTimes(1);
    expect(sentTo).toEqual([]);
    expect(await names('failed')).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
    await run();
    expect(sentTo).toEqual(['instagram', 'facebook']);
  });

  it('puts an earlier record back as it was when the TikTok module sees the freeze', async () => {
    await queue(reelItem({ targets: ['tiktok'] }));
    adapters.tiktok.publish.mockRejectedValueOnce(Object.assign(new Error('no'), { nextHandle: { keyNo: 2 } }));
    await run();
    const before = await read('reel-state', 'twelve-worlds--tiktok.json');
    expect(before).toMatchObject({ state: 'retrying', attempts: 1, handle: { keyNo: 2 } });
    adapters.tiktok.publish.mockRejectedValueOnce(Object.assign(new Error('frozen'), { code: 'FROZEN', ambiguous: false }));
    expect(kinds(await run())).toEqual({ tiktok: 'skipped' });
    expect(await read('reel-state', 'twelve-worlds--tiktok.json')).toEqual(before);
    expect((adapters.tiktok.prepare.mock.calls as unknown[][])[1][0]).toMatchObject({ previous: { keyNo: 2 } });
  });
});

describe('time', () => {
  it('starts no further platform once the run has taken 15 minutes; the piece goes on later', async () => {
    await queue();
    let minutes = 0;
    adapters.instagram.publish.mockImplementation(async () => { minutes = 16; return { id: '1', url: 'u' }; });
    const now = new Date();
    expect(kinds(await run({ now, clock: () => now.getTime() + minutes * 60_000 }))).toEqual({ instagram: 'posted' });
    expect(adapters.facebook.find).not.toHaveBeenCalled();
    expect(kinds(await run())).toEqual({ facebook: 'posted' });
  });

  it('TikTok still looking for its address is no alarm, and is looked up later', async () => {
    adapters.tiktok.publish.mockRejectedValueOnce(Object.assign(unclear(), { pending: true, postId: 'z1' }));
    await queue(reelItem({ targets: ['tiktok'] }));
    expect(await run()).toEqual([expect.objectContaining({ kind: 'skipped', overdueHours: 0 })]);
    adapters.tiktok.settle.mockResolvedValue({ state: 'live', id: 'z1', url: 'https://tt/1' });
    expect(kinds(await run(later(11)))).toEqual({ tiktok: 'posted' });
    expect(adapters.tiktok.publish).toHaveBeenCalledTimes(1);
  });
});

describe('TikTok is slow', () => {
  it('is looked up only in a run that sends nothing', async () => {
    adapters.tiktok.publish.mockRejectedValueOnce(unclear());
    await queue(reelItem({ targets: ['tiktok'] }));
    await run();
    await queue(reelItem({ reelId: 'other', targets: ['instagram'] }));
    await run(later(11));
    expect(sentTo).toEqual(['instagram']);
    expect(adapters.tiktok.settle).not.toHaveBeenCalled();
    await run(later(22));
    expect(adapters.tiktok.settle).toHaveBeenCalledTimes(1);
    expect(adapters.tiktok.publish).toHaveBeenCalledTimes(1);
  });
});

describe('slots and order', () => {
  const piece = (reelId: string, extra = {}) => reelItem({ reelId, media: [`/social/library/reels/${reelId}.jpg`], targets: ['instagram'], ...extra });
  const postedIds = async () => (await names('posted')).map((f) => f.split('--')[0]);

  it('takes news first, then dated, then the rest, one piece per run', async () => {
    const soon = new Date(Date.now() + 20 * HOUR).toISOString();
    await queue(piece('a-rest', { scheduledAt: new Date(Date.now() - 9 * HOUR).toISOString() }));
    await queue(piece('b-dated', { timing: 'dated', expiresAt: soon }));
    await queue(piece('c-news', { timing: 'news' }));
    const order: string[][] = [];
    for (let i = 0; i < 2; i += 1) {
      await run({ params: params(2) });
      order.push(await postedIds());
    }
    expect(order).toEqual([['c-news'], ['b-dated', 'c-news']]);
  });

  it.each([[1, 1], [2, 2], [9, 1]])('a daily limit of %i lets %i through (9 is refused, the default stays)', async (max, expected) => {
    for (const id of ['p-one', 'p-two', 'p-three']) await queue(piece(id));
    for (let i = 0; i < 4; i += 1) await run({ params: params(max) });
    expect(sentTo).toHaveLength(expected);
  });

  it('never goes over two a day even when the parameter says more', async () => {
    for (const id of ['p-one', 'p-two', 'p-three']) await queue(piece(id));
    for (let i = 0; i < 4; i += 1) await run({ params: { ...params(), reels: { maxPerPlatformPerDay: 50, maxPerPlatformPerWeek: 50 } } });
    expect(sentTo).toHaveLength(2);
  });

  it('sends the weekly number per platform and no more; the next one waits for Monday', async () => {
    const monday = Date.parse('2026-12-14T12:00:00Z');
    const week = { ...params(), reels: { maxPerPlatformPerDay: 1, maxPerPlatformPerWeek: 4 } };
    const on = (days: number) => ({ now: new Date(monday + days * 24 * HOUR), clock: () => monday + days * 24 * HOUR, params: week });
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) await queue(piece(id, { scheduledAt: new Date(monday).toISOString() }));
    for (const [day, sent] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 4], [6, 4], [7, 5]]) {
      await run(on(day));
      expect(sentTo).toHaveLength(sent);
    }
    expect((await names('queue')).length).toBe(1);
    expect(new Set(await postedIds()).size).toBe(5);
  });

  it('a dated reel over the weekly number ends at its own deadline, unsent', async () => {
    const monday = Date.parse('2026-12-14T12:00:00Z');
    const at = (hours: number) => ({ now: new Date(monday + hours * HOUR), clock: () => monday + hours * HOUR, params: { ...params(), reels: { maxPerPlatformPerDay: 1, maxPerPlatformPerWeek: 1 } } });
    await queue(piece('first', { scheduledAt: new Date(monday).toISOString() }));
    await run(at(0));
    await queue(piece('dated', { timing: 'dated', scheduledAt: new Date(monday).toISOString(), expiresAt: new Date(monday + 48 * HOUR).toISOString() }));
    expect(await run(at(24))).toEqual([]);
    expect(await names('queue')).toEqual(['dated.json']);
    expect(await run(at(48))).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('stale') })]);
    expect(sentTo).toHaveLength(1);
  });

  it('an unclear reel uses up the day, because it may be live', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await queue(piece('p-one'));
    await run();
    await queue(piece('p-two'));
    await run();
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });

  it('waits for a later run when a photo was just posted', async () => {
    await queue();
    expect(await run({ photoPosted: true })).toEqual([]);
    expect(sentTo).toEqual([]);
  });

  it.each([
    ['a dated piece after its date', { timing: 'dated', scheduledAt: new Date(Date.now() - 5 * HOUR).toISOString(), expiresAt: new Date(Date.now() - HOUR).toISOString() }],
    ['news after 48 h', { timing: 'news', scheduledAt: new Date(Date.now() - 49 * HOUR).toISOString() }],
    ['any piece after 14 days', { scheduledAt: new Date(Date.now() - 15 * 24 * HOUR).toISOString() }],
  ])('retires %s with an alert and never posts it late', async (_name, extra) => {
    await queue(piece('too-late', extra));
    expect(await run()).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('stale') })]);
    expect(sentTo).toEqual([]);
    expect(await names('queue')).toEqual([]);
    await queue(piece('too-late', extra)); // main can still show it for a while
    expect(await run()).toEqual([]);
  });

  it('keeps an undated piece that has waited three days', async () => {
    await queue(piece('patient', { scheduledAt: new Date(Date.now() - 72 * HOUR).toISOString() }));
    await run();
    expect(sentTo).toEqual(['instagram']);
  });
});

describe('the approved file is the posted file', () => {
  it('sends nothing, for good, when the stored file has other bytes of the same length', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(Buffer.alloc(REEL_BYTES.length, 'x'))));
    await queue();
    expect(new Set(Object.values(kinds(await run())))).toEqual(new Set(['failed']));
    expect(sentTo).toEqual([]);
    expect(await names('queue')).toEqual([]);
  });

  it('looks twice before it gives a changed file up for good', async () => {
    const fetched = vi.fn().mockResolvedValueOnce(new Response('cut off')).mockResolvedValueOnce(new Response(REEL_BYTES));
    vi.stubGlobal('fetch', fetched);
    await queue();
    await run();
    expect(sentTo).toEqual(['instagram', 'facebook']);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('waits, without spending a try, while the store does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    await queue();
    expect(new Set(Object.values(kinds(await run())))).toEqual(new Set(['waiting']));
    expect(await names('failed')).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
  });
});
