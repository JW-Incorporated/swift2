// The reel lane with fake outlets: slots, order, and above all that one piece
// never goes out twice on one platform and never gets lost.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mergeParams } from './strategy-params.mjs';
import { runReelLane } from './reel-lane.mjs';
import { HOUR, REEL_BYTES, reelItem } from './reel-test-item.ts';

type Look = { state: string; id?: string; url?: string; reason?: string };
let root: string;
let sentTo: string[];
let adapters: Record<string, ReturnType<typeof outlet>>;

function outlet(name: string) {
  return {
    missing: vi.fn((): string[] | Promise<string[]> => []),
    find: vi.fn(async (): Promise<Look> => ({ state: 'absent' })),
    prepare: vi.fn(async () => ({ ref: `${name}-upload` })),
    publish: vi.fn(async () => {
      sentTo.push(name);
      return { id: `${name}-1`, url: `https://example.com/${name}` } as { id: string; url: string };
    }),
    settle: vi.fn(async (): Promise<Look> => ({ state: 'unknown', reason: 'no answer' })),
  };
}

const ON = { SOCIAL_VIDEO_ENABLED: 'true' };
const params = (max = 1, kinds = ['photo', 'reel']) => mergeParams({ media: { allowedKinds: kinds }, reels: { maxPerPlatformPerDay: max } });
const dir = (d: string) => path.join(root, 'social', d);
const names = async (d: string) => (await readdir(dir(d))).sort();
const read = async (d: string, f: string) => JSON.parse(await readFile(path.join(dir(d), f), 'utf8'));
const queue = (item = reelItem()) => writeFile(path.join(dir('queue'), `${item.reelId}.json`), JSON.stringify(item));
const unclear = () => Object.assign(new Error('timed out'), { ambiguous: true });

type Outcome = { kind: string; file: string; platform: string; error?: string; overdueHours?: number };
async function run(options: Record<string, unknown> = {}) {
  const outcomes: Outcome[] = [];
  const queued = await Promise.all((await names('queue')).map(async (f) => ({ full: path.join(dir('queue'), f), data: await read('queue', f) })));
  await runReelLane({ root, queued, env: ON, params: params(), outcomes, adapters, isFrozen: async () => false, log: () => {}, ...options } as never);
  return outcomes;
}
/** Two runs: TikTok has one of its own. */
const runTwice = async () => [...(await run()), ...(await run())];
const later = (minutes: number) => ({ now: new Date(Date.now() + minutes * 60_000) });
const kinds = (outcomes: Outcome[]) => Object.fromEntries(outcomes.map((o) => [o.platform, o.kind]));

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'reel-lane-'));
  for (const d of ['queue', 'posted', 'failed']) await mkdir(dir(d), { recursive: true });
  sentTo = [];
  adapters = { instagram: outlet('instagram'), facebook: outlet('facebook'), tiktok: outlet('tiktok') };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(REEL_BYTES)));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(root, { recursive: true, force: true });
});

describe('the happy path', () => {
  it('sends one piece to each platform, with one record per platform that keeps the source stories', async () => {
    await queue();
    expect(kinds(await run())).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(kinds(await run())).toEqual({ tiktok: 'posted' });
    expect(sentTo).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(await names('posted')).toEqual(['twelve-worlds--facebook.json', 'twelve-worlds--instagram.json', 'twelve-worlds--tiktok.json']);
    expect(await names('queue')).toEqual([]);
    expect(await names('failed')).toEqual([]);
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
      seen = await read('failed', 'twelve-worlds--instagram.json');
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

describe('never twice', () => {
  it('a retry goes only to the platform that failed', async () => {
    adapters.facebook.publish.mockRejectedValueOnce(new Error('refused'));
    await queue();
    expect(kinds(await run())).toMatchObject({ facebook: 'retrying' });
    expect(sentTo).toEqual(['instagram']);
    await runTwice();
    expect(sentTo).toEqual(['instagram', 'tiktok', 'facebook']);
    expect(await names('queue')).toEqual([]);
    expect(await names('failed')).toEqual([]);
  });

  it('a queue file that comes back after everything was posted sends nothing', async () => {
    await queue();
    await runTwice();
    await queue();
    expect(await run()).toEqual([]);
    expect(sentTo).toHaveLength(3);
    expect(await names('queue')).toEqual([]);
  });

  it('asks the platform first: a piece that is already there is recorded, not posted', async () => {
    adapters.instagram.find.mockResolvedValue({ state: 'live', id: 'old', url: 'https://example.com/old' });
    await queue();
    await runTwice();
    expect(sentTo).toEqual(['facebook', 'tiktok']);
    expect(await read('posted', 'twelve-worlds--instagram.json')).toMatchObject({ platformPostId: 'old' });
  });

  it('does not publish when the platform cannot be asked', async () => {
    adapters.instagram.find.mockRejectedValue(new Error('HTTP 500'));
    await queue();
    expect(kinds(await run())).toMatchObject({ instagram: 'retrying' });
    expect(sentTo).toEqual(['facebook']);
  });

  it.each(['posted', 'failed'])('refuses to run without a readable %s ledger while a reel is queued', async (ledger) => {
    await queue();
    await rm(dir(ledger), { recursive: true });
    await expect(run()).rejects.toThrow(/ENOENT/);
    expect(sentTo).toEqual([]);
    expect(adapters.instagram.find).not.toHaveBeenCalled();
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
    await run();
    expect(sentTo).toEqual(['instagram', 'facebook']);
  });

  it('puts an earlier record back as it was when the TikTok module sees the freeze', async () => {
    await queue(reelItem({ targets: ['tiktok'] }));
    adapters.tiktok.publish.mockRejectedValueOnce(Object.assign(new Error('no'), { nextHandle: { keyNo: 2 } }));
    await run();
    const before = await read('failed', 'twelve-worlds--tiktok.json');
    expect(before).toMatchObject({ state: 'retrying', attempts: 1, handle: { keyNo: 2 } });
    adapters.tiktok.publish.mockRejectedValueOnce(Object.assign(new Error('frozen'), { code: 'FROZEN', ambiguous: false }));
    expect(kinds(await run())).toEqual({ tiktok: 'skipped' });
    expect(await read('failed', 'twelve-worlds--tiktok.json')).toEqual(before);
    expect((adapters.tiktok.prepare.mock.calls as unknown[][])[1][0]).toMatchObject({ previous: { keyNo: 2 } });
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

describe('an unclear publish', () => {
  const only = () => queue(reelItem({ targets: ['instagram'] }));
  beforeEach(() => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
  });

  it('is loud, is not retried, and is left alone for ten minutes', async () => {
    await only();
    const [first] = await run();
    expect(first).toMatchObject({ kind: 'failed', error: expect.stringContaining('may be live') });
    expect(await run()).toEqual([]);
    expect(adapters.instagram.settle).not.toHaveBeenCalled();
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });

  it('becomes a posted record when the platform has it', async () => {
    await only();
    await run();
    adapters.instagram.settle.mockResolvedValue({ state: 'live', id: 'ig-9', url: 'https://example.com/9' });
    expect(kinds(await run(later(11)))).toEqual({ instagram: 'posted' });
    const record = await read('posted', 'twelve-worlds--instagram.json');
    expect(record).toMatchObject({ platformPostId: 'ig-9', sources: ['red-era-opens', 'tloas-cover'] });
    for (const gone of ['state', 'handle', 'lastError', 'failureReason']) expect(record).not.toHaveProperty(gone);
    expect(await names('failed')).toEqual([]);
    expect(await names('queue')).toEqual([]);
    expect(sentTo).toEqual([]);
  });

  it('keeps the post id the error named, for settling', async () => {
    adapters.instagram.publish.mockReset().mockRejectedValueOnce(Object.assign(unclear(), { postId: 'z9' }));
    await only();
    await run();
    await run(later(11));
    expect((adapters.instagram.settle.mock.calls as unknown[][])[0][1]).toMatchObject({ ref: 'instagram-upload', postId: 'z9' });
  });

  it('gets exactly one more try when it is not live', async () => {
    await only();
    await run();
    adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
    adapters.instagram.publish.mockRejectedValueOnce(new Error('refused'));
    expect(kinds(await run(later(11)))).toEqual({ instagram: 'failed' });
    expect(await read('failed', 'twelve-worlds--instagram.json')).toMatchObject({ state: 'failed' });
    await run(later(22));
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(2);
    expect(await names('queue')).toEqual([]);
  });

  it('is held, never resent, when the platform cannot say, and given up loudly after 48 h', async () => {
    await only();
    await run();
    expect(await run(later(25 * 60))).toEqual([expect.objectContaining({ kind: 'skipped', overdueHours: expect.closeTo(25, 0) })]);
    expect(await run(later(49 * 60))).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('by hand') })]);
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });

  it('still counts as unclear when the post went through but its record could not be written', async () => {
    adapters.instagram.publish.mockReset().mockImplementation(async () => {
      await rm(dir('posted'), { recursive: true }); // the disk refuses the posted record
      return { id: 'x', url: 'u' };
    });
    await only();
    expect(kinds(await run())).toEqual({ instagram: 'failed' });
    expect(await read('failed', 'twelve-worlds--instagram.json')).toMatchObject({ state: 'unclear' });
  });
});

it('gives up on a platform after three definite failures', async () => {
  adapters.instagram.publish.mockRejectedValue(new Error('refused'));
  await queue(reelItem({ targets: ['instagram'] }));
  expect([kinds(await run()), kinds(await run()), kinds(await run())]).toEqual([{ instagram: 'retrying' }, { instagram: 'retrying' }, { instagram: 'failed' }]);
  expect(await run()).toEqual([]);
  expect(adapters.instagram.publish).toHaveBeenCalledTimes(3);
  expect(await names('queue')).toEqual([]);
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
    for (let i = 0; i < 4; i += 1) await run({ params: { ...params(), reels: { maxPerPlatformPerDay: 50 } } });
    expect(sentTo).toHaveLength(2);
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

  it('waits, without spending a try, while the store does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    await queue();
    expect(new Set(Object.values(kinds(await run())))).toEqual(new Set(['waiting']));
    expect(await names('failed')).toEqual([]);
  });
});
