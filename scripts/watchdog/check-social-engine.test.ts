import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALL_TITLES, TITLES, findProblems, main } from './check-social-engine.mjs';
import { HOUR, published } from '../social/lib/reel-results.test-helper';

const NOW = new Date('2026-12-20T14:35:00Z');
const ON = { SOCIAL_VIDEO_ENABLED: 'true' };
const PARAMS = { media: { allowedKinds: ['photo', 'reel'] }, reels: { maxPerPlatformPerDay: 1 } };
const ago = (hours: number) => NOW.getTime() - hours * HOUR;
const iso = (hours: number) => new Date(ago(hours)).toISOString();

const waiting = (reelId: string, dueHoursAgo: number, over = {}) => ({ reelId, scheduledAt: iso(dueHoursAgo), approvedAt: iso(dueHoursAgo + 5), targets: ['instagram', 'facebook'], ...over });
const trouble = (reelId: string, platform: string, tries: number, hoursAgo: number, over = {}) => ({ reelId, platform, tries, at: iso(hoursAgo), scheduledAt: iso(hoursAgo + 10), reason: 'refused', ...over });
const health = (over = {}) => ({ checkedAt: iso(3), reelsOnSince: iso(30 * 24), metaToken: { endsAt: null, dataEndsAt: null }, ...over });

function titles({ env = ON as object, params = PARAMS, records = [] as unknown[], ...over }: Record<string, unknown> & { env?: object; params?: object; records?: unknown[] } = {}) {
  const { health: h = health(), ...reels } = over;
  return findProblems({ reels: { published: [], troubles: [], waiting: [], ...reels }, records, health: h, env, params, now: NOW } as never).map((p: { title: string }) => p.title);
}

describe('switched off, silence is normal', () => {
  // Everything that can go wrong at once.
  const worst = {
    published: Array.from({ length: 6 }, (_, i) => published(`p${i}`, 'instagram', ago(400 + i))),
    waiting: [waiting('a', 200)],
    troubles: [trouble('b', 'tiktok', 3, 5)],
    records: Array.from({ length: 6 }, (_, i) => ({ mediaKind: 'reel', platform: 'instagram', postId: `p${i}-instagram`, reach: 0 })),
    health: health({ checkedAt: iso(500) }),
  };
  it('alarms about all of it when reels are on', () => {
    expect(titles(worst).sort()).toEqual([TITLES.quiet, TITLES.failing('tiktok'), TITLES.unseen('instagram'), TITLES.unread].sort());
  });
  it.each([
    ['the variable is not set', { env: {} }],
    ['the variable is "false"', { env: { SOCIAL_VIDEO_ENABLED: 'false' } }],
    ['reels are not an allowed kind', { params: { ...PARAMS, media: { allowedKinds: ['photo'] } } }],
    ['everything is frozen', { env: { ...ON, SOCIAL_FREEZE: 'true' } }],
  ])('says nothing when %s', (_, off) => {
    expect(titles({ ...worst, ...off })).toEqual([]);
  });
  it('still warns about the key, which photos need too', () => {
    expect(titles({ env: {}, health: health({ metaToken: { endsAt: iso(-5 * 24), dataEndsAt: null } }) })).toEqual([TITLES.token]);
  });
});

describe('nothing published for two days although reels were due', () => {
  it('needs both: two days of silence and a reel that was due all that time', () => {
    expect(titles({ waiting: [waiting('a', 49)] })).toEqual([TITLES.quiet]);
    expect(titles({ waiting: [waiting('a', 47)] })).toEqual([]);
    expect(titles({ published: [published('z', 'instagram', ago(200))] })).toEqual([]);
    expect(titles({ published: [published('z', 'instagram', ago(40))], waiting: [waiting('a', 100)] })).toEqual([]);
    expect(titles({ published: [published('z', 'instagram', ago(60))], waiting: [waiting('a', 100)] })).toEqual([TITLES.quiet]);
  });
  it('does not count a reel approved late, planned for later, or already live elsewhere', () => {
    expect(titles({ waiting: [waiting('a', 100, { approvedAt: iso(10) })] })).toEqual([]);
    expect(titles({ waiting: [waiting('a', -24)] })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 100)], published: [published('a', 'instagram', ago(90))] })).toEqual([]);
  });
  it('counts a reel that expired unsent, for a week', () => {
    expect(titles({ troubles: [trouble('a', 'instagram', 0, 60)] })).toEqual([TITLES.quiet]);
    expect(titles({ troubles: [trouble('a', 'instagram', 0, 8 * 24)] })).toEqual([]);
  });
  it('gives a fresh switch-on two days, also when the snapshot has not seen it yet', () => {
    expect(titles({ waiting: [waiting('a', 300)], health: health({ reelsOnSince: iso(20) }) })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 300)], health: health({ reelsOnSince: null, checkedAt: iso(3) }) })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 300)], health: null })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 300)], health: health({ reelsOnSince: null, checkedAt: iso(60) }) })).toEqual([TITLES.quiet]);
  });
});

describe('one platform failing three times in a row', () => {
  it('counts tries since the last success there, over several pieces', () => {
    expect(titles({ troubles: [trouble('a', 'tiktok', 2, 20), trouble('b', 'tiktok', 1, 2)] })).toEqual([TITLES.failing('tiktok')]);
    expect(titles({ troubles: [trouble('a', 'tiktok', 2, 20)] })).toEqual([]);
    expect(titles({ published: [published('z', 'tiktok', ago(10))], troubles: [trouble('a', 'tiktok', 2, 20), trouble('b', 'tiktok', 1, 2)] })).toEqual([]);
  });
  it('does not add up two platforms, expired pieces, or failures of weeks ago', () => {
    expect(titles({ troubles: [trouble('a', 'tiktok', 2, 20), trouble('a', 'facebook', 1, 20)] })).toEqual([]);
    expect(titles({ troubles: ['a', 'b', 'c'].map((id) => trouble(id, 'tiktok', 0, 5)) })).toEqual([]);
    expect(titles({ troubles: [trouble('a', 'tiktok', 3, 15 * 24)] })).toEqual([]);
  });
  it('quotes the newest real failure, not a piece that merely expired', () => {
    const reels = { published: [], waiting: [], troubles: [trouble('a', 'tiktok', 3, 20, { reason: 'bad file' }), trouble('b', 'tiktok', 0, 1, { reason: 'stale' })] };
    const [problem] = findProblems({ reels, records: [], health: health(), env: ON, params: PARAMS, now: NOW } as never);
    expect(problem.body).toContain('> bad file');
  });
  it('is one problem and one alert when it also explains the silence', () => {
    const late = { scheduledAt: iso(90) };
    expect(titles({ troubles: [trouble('a', 'tiktok', 3, 60, late)] })).toEqual([TITLES.failing('tiktok')]);
    expect(titles({ troubles: [trouble('a', 'tiktok', 3, 60, late)], waiting: [waiting('b', 90)] }).sort()).toEqual([TITLES.quiet, TITLES.failing('tiktok')].sort());
  });
});

describe('reach 0 on the last five reels', () => {
  const posts = (reach: unknown[], platform = 'instagram', oldest = 100) => ({
    published: reach.map((_, i) => published(`p${i}`, platform, ago(oldest + i * 24))),
    records: reach.map((r, i) => ({ mediaKind: 'reel', platform, postId: `p${i}-${platform}`, ...(r as object) })),
  });
  it('needs five real zeros: a missing number is not a zero', () => {
    expect(titles(posts(Array(5).fill({ reach: 0 })))).toEqual([TITLES.unseen('instagram')]);
    expect(titles(posts(Array(4).fill({ reach: 0 })))).toEqual([]);
    expect(titles(posts([...Array(4).fill({ reach: 0 }), { reach: null }]))).toEqual([]);
    expect(titles(posts([{ reach: 1 }, ...Array(5).fill({ reach: 0 })]))).toEqual([]);
    expect(titles(posts([...Array(5).fill({ reach: 0 }), { reach: 50 }]))).toEqual([TITLES.unseen('instagram')]);
  });
  it('waits until the numbers have settled', () => {
    expect(titles(posts(Array(5).fill({ reach: 0 }), 'instagram', -30))).toEqual([]);
  });
  it('uses views where a platform gives no reach', () => {
    expect(titles(posts(Array(5).fill({ reach: null, views: 0 }), 'tiktok'))).toEqual([TITLES.unseen('tiktok')]);
    expect(titles(posts(Array(5).fill({ reach: null, views: 12 }), 'tiktok'))).toEqual([]);
  });
});

describe('the key', () => {
  const token = (endsAt: string | null, dataEndsAt: string | null = null) => titles({ health: health({ metaToken: { endsAt, dataEndsAt } }) });
  it('warns ten days ahead of either date, and once it is over', () => {
    expect(token(iso(-11 * 24))).toEqual([]);
    expect(token(iso(-9 * 24))).toEqual([TITLES.token]);
    expect(token(null, iso(-2 * 24))).toEqual([TITLES.token]);
    expect(token(iso(24))).toEqual([TITLES.token]);
  });
  it('is silent about a key without an end, or one nobody could read', () => {
    expect(token(null)).toEqual([]);
    expect(titles({ health: health({ metaToken: null }) })).toEqual([]);
  });
});

describe('the alert route', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'social-engine-test-'));
    for (const d of ['queue', 'posted', 'failed', 'metrics/reels']) mkdirSync(path.join(root, 'social', d), { recursive: true });
    writeFileSync(path.join(root, 'social/strategy-params.json'), JSON.stringify(PARAMS));
    writeFileSync(path.join(root, 'social/metrics/reels/health.json'), JSON.stringify(health()));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const run = (over = {}) => {
    const calls: { action: string; title: string; body: string }[] = [];
    const upsert = (action: string, title: string, file: string) => (calls.push({ action, title, body: readFileSync(file, 'utf8') }), 0);
    const code = main({ root, env: ON, now: NOW, alerts: true, upsert, log: () => {}, ...over } as never);
    return { code, calls };
  };
  const put = (file: string, data: unknown) => writeFileSync(path.join(root, 'social', file), typeof data === 'string' ? data : JSON.stringify(data));
  const queued = { mediaKind: 'reel', reelId: 'a-b', targets: ['instagram'], scheduledAt: iso(100), approval: { at: iso(110) }, video: { durationSec: 15 } };

  it('opens what holds, once, and closes every other title', () => {
    put('queue/a-b.json', queued);
    const { calls } = run();
    expect(calls.map((c) => c.title).sort()).toEqual([...ALL_TITLES].sort());
    expect(calls.filter((c) => c.action === 'open').map((c) => c.title)).toEqual([TITLES.quiet]);
    expect(calls.find((c) => c.action === 'open')?.body).toContain('a-b');
  });
  it('closes it by itself when the reel is out', () => {
    put('posted/a-b--instagram.json', { ...queued, platform: 'instagram', postedAt: iso(1), platformPostId: '1' });
    expect(run().calls.every((c) => c.action === 'close')).toBe(true);
  });
  it('ignores a piece nobody approved, and photos', () => {
    put('queue/a-b.json', { ...queued, approval: undefined });
    put('queue/photo.json', { ...queued, mediaKind: 'photo' });
    expect(run().calls.some((c) => c.action === 'open')).toBe(false);
  });
  it('touches no alert when a folder cannot be read', () => {
    rmSync(path.join(root, 'social/posted'), { recursive: true });
    writeFileSync(path.join(root, 'social/posted'), 'a file');
    const calls: unknown[] = [];
    expect(() => main({ root, env: ON, now: NOW, alerts: true, upsert: () => (calls.push(1), 0), log: () => {} } as never)).toThrow();
    expect(calls).toEqual([]);
  });
  it('only prints without --alerts, and reports a failed alert', () => {
    expect(run({ alerts: false }).calls).toEqual([]);
    expect(main({ root, env: ON, now: NOW, alerts: true, upsert: () => 1, log: () => {} } as never)).toBe(1);
  });
  it('has titles that are all different', () => {
    expect(new Set(ALL_TITLES).size).toBe(ALL_TITLES.length);
  });
});
