import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isFounderFacing } from '../marjorie/lib/alert-notify.mjs';
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
import { ALL_TITLES, TITLES, findProblems, main } from './check-social-engine.mjs';
import { PRIVATE_NOTE, privacyNote } from '../social/lib/platforms-youtube.mjs';
import { HOUR, published } from '../social/lib/reel-results.test-helper';

const NOW = new Date('2026-12-20T14:35:00Z');
const ON = { SOCIAL_VIDEO_ENABLED: 'true' };
const PARAMS = { media: { allowedKinds: ['photo', 'reel'] }, reels: { maxPerPlatformPerDay: 1 } };
const ago = (hours: number) => NOW.getTime() - hours * HOUR;
const iso = (hours: number) => new Date(ago(hours)).toISOString();

const waiting = (reelId: string, dueHoursAgo: number, over = {}) => ({ reelId, scheduledAt: iso(dueHoursAgo), approvedAt: iso(dueHoursAgo + 5), targets: ['instagram', 'facebook'], ...over });
const trouble = (reelId: string, platform: string, tries: number, hoursAgo: number, over = {}) => ({ reelId, platform, tries, at: iso(hoursAgo), scheduledAt: iso(hoursAgo + 10), reason: 'refused', ...over });
const health = (over = {}) => ({ checkedAt: iso(3), reelsOnSince: iso(30 * 24), metaToken: { endsAt: null, dataEndsAt: null, readAt: iso(3) }, ...over });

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
    records: Array.from({ length: 6 }, (_, i) => ({ mediaKind: 'reel', platform: 'instagram', postId: `p${i}-instagram`, reach: 0, status: { reach: 'ok' } })),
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
    expect(titles({ env: {}, health: health({ metaToken: { endsAt: iso(-5 * 24), dataEndsAt: null, readAt: iso(3) } }) })).toEqual([TITLES.token]);
  });
});

describe('nothing published for two days although reels were due', () => {
  it('needs both: two days of silence and a reel that was due all that time', () => {
    expect(titles({ waiting: [waiting('a', 49)] })).toEqual([TITLES.quiet]);
    expect(titles({ waiting: [waiting('a', 47)] })).toEqual([]);
    expect(titles({ published: [published('z', 'instagram', ago(200))] })).not.toContain(TITLES.quiet);
    expect(titles({ published: [published('z', 'instagram', ago(40))], waiting: [waiting('a', 100)] })).toEqual([]);
    expect(titles({ published: [published('z', 'instagram', ago(60))], waiting: [waiting('a', 100)] })).toEqual([TITLES.quiet]);
  });
  it('does not count a reel approved late, planned for later, or already live elsewhere', () => {
    expect(titles({ waiting: [waiting('a', 100, { approvedAt: iso(10) })] })).toEqual([]);
    expect(titles({ waiting: [waiting('a', -24)] })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 100)], published: [published('a', 'instagram', ago(90))] })).not.toContain(TITLES.quiet);
  });
  it('counts a reel that expired unsent, for a week', () => {
    expect(titles({ troubles: [trouble('a', 'instagram', 0, 60)] })).toEqual([TITLES.quiet]);
    expect(titles({ troubles: [trouble('a', 'instagram', 0, 8 * 24)] })).toEqual([]);
  });
  it('gives a fresh switch-on two days, also when the snapshot has not seen it yet', () => {
    expect(titles({ waiting: [waiting('a', 300)], health: health({ reelsOnSince: iso(20) }) })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 300)], health: health({ reelsOnSince: null, checkedAt: iso(3) }) })).toEqual([]);
    expect(titles({ waiting: [waiting('a', 300)], health: null })).not.toContain(TITLES.quiet);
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
    // Everything else is read and fine, so that only the reach can alarm.
    records: reach.map((r, i) => ({ mediaKind: 'reel', platform, postId: `p${i}-${platform}`, fetchedAt: iso(3), views: 12, avg_watch_sec: 5, ...(r as object), status: { views: 'ok', avg_watch_sec: 'ok', reach: 'ok', like_count: 'ok', comments_count: 'ok', ...(r as { status?: object }).status } })),
  });
  it('needs five real zeros: a missing number is not a zero', () => {
    expect(titles(posts(Array(5).fill({ reach: 0 })))).toEqual([TITLES.unseen('instagram')]);
    expect(titles(posts(Array(4).fill({ reach: 0 })))).toEqual([]);
    expect(titles(posts([...Array(4).fill({ reach: 0 }), { reach: null, status: { reach: 'pending' } }]))).toEqual([]);
    expect(titles(posts([{ reach: 1 }, ...Array(5).fill({ reach: 0 })]))).toEqual([]);
    expect(titles(posts([...Array(5).fill({ reach: 0 }), { reach: 50 }]))).toEqual([TITLES.unseen('instagram')]);
  });
  it('waits until the numbers have settled', () => {
    expect(titles(posts(Array(5).fill({ reach: 0 }), 'instagram', -30))).toEqual([]);
  });
  it('takes views where reach is not offered, and on TikTok, whose reach reads 0 until it is ready', () => {
    const none = { reach: null, status: { reach: 'not_offered' } };
    expect(titles({ ...posts(Array(5).fill({ ...none, views: 0 }), 'facebook'), health: health({ mayReadPageInsights: false }) })).toEqual([TITLES.unseen('facebook')]);
    expect(titles({ ...posts(Array(5).fill({ ...none, views: 12 }), 'facebook'), health: health({ mayReadPageInsights: false }) })).toEqual([]);
    expect(titles(posts(Array(5).fill({ reach: null, views: 0, avg_watch_sec: null, status: { reach: 'pending', avg_watch_sec: 'pending' } }), 'tiktok'))).toEqual([TITLES.unseen('tiktok')]);
  });
  describe('YouTube uploads that Google locked to private', () => {
    const none = { reach: null, views: 0, status: { reach: 'not_offered' } };
    const note = privacyNote({ privacyStatus: 'private', uploadStatus: 'processed' });
    const youtube = (notes: (string | undefined)[]) => ({
      ...posts(notes.map(() => none), 'youtube'),
      published: notes.map((n, i) => published(`p${i}`, 'youtube', ago(100 + i * 24), n ? { note: n } : {})),
    });
    it('writes the note the check reads', () => expect(note).toContain(PRIVATE_NOTE));
    it('are no zero: nobody can see them', () => {
      expect(titles(youtube(Array(5).fill(note)))).not.toContain(TITLES.unseen('youtube'));
    });
    it('count again once they are public', () => {
      expect(titles(youtube(Array(5).fill(undefined)))).toContain(TITLES.unseen('youtube'));
      expect(titles(youtube([undefined, undefined, undefined, note, note]))).not.toContain(TITLES.unseen('youtube'));
      expect(titles(youtube([...Array(5).fill(undefined), ...Array(3).fill(note)]))).toContain(TITLES.unseen('youtube'));
    });
  });
  it('never takes a reach that is still to come, or an old one, for a 0', () => {
    expect(titles(posts(Array(5).fill({ reach: null, views: 0, status: { reach: 'pending' } })))).not.toContain(TITLES.unseen('instagram'));
    expect(titles(posts(Array(5).fill({ reach: 0, status: { reach: 'failed' } })))).not.toContain(TITLES.unseen('instagram'));
  });
});

describe('numbers that no longer come in', () => {
  const ages = [80, 90, 100];
  const posts = (record: (i: number) => object, platform = 'instagram') => ({
    published: ages.map((h, i) => published(`p${i}`, platform, ago(h))),
    records: ages.map((_, i) => ({ mediaKind: 'reel', platform, postId: `p${i}-${platform}`, fetchedAt: iso(3), reach: 9, views: 12, avg_watch_sec: 5, saved: 1, ...record(i) })),
  });
  const all = (state: string, over = {}) => ({ status: { reach: state, views: state, avg_watch_sec: state, saved: state, like_count: state, ...over } });
  it('is silent when all is read', () => {
    expect(titles(posts(() => all('ok')))).toEqual([]);
  });
  it('alarms about a run that got no number at all, even while old numbers are kept', () => {
    expect(titles(posts(() => all('failed')))).toEqual([TITLES.unread]);
    expect(titles(posts((i) => (i ? all('failed') : all('ok'))))).toEqual([]);
  });
  it('alarms about a name the platform no longer knows', () => {
    expect(titles(posts(() => all('ok', { views: 'not_offered' })))).toEqual([TITLES.unread]);
    expect(titles(posts(() => all('ok', { saved: 'not_offered' })))).toEqual([TITLES.unread]);
    expect(titles(posts(() => all('ok', { follows: 'not_offered', held_3s_pct: 'not_offered' })))).toEqual([]);
  });
  it('alarms about a needed number that stays away on several settled reels, not on one', () => {
    expect(titles(posts(() => all('ok', { reach: 'pending' })))).toEqual([TITLES.unread]);
    const one = posts(() => all('ok', { reach: 'pending' }));
    expect(titles({ published: one.published.slice(0, 1), records: one.records.slice(0, 1) })).toEqual([]);
  });
  it('hears of a renamed number from a single reel, because the platform said so', () => {
    const one = posts(() => all('ok', { views: 'not_offered' }));
    expect(titles({ published: one.published.slice(0, 1), records: one.records.slice(0, 1) })).toEqual([TITLES.unread]);
  });
  it('misses a needed number even if it never came', () => {
    expect(titles(posts(() => ({ reach: null, ...all('ok', { reach: 'pending' }) })))).toEqual([TITLES.unread]);
  });
  it('looks at the last run, also when it only asked for a fresh reel', () => {
    const reels = { published: [published('old', 'instagram', ago(240)), published('new', 'instagram', ago(20))] };
    const record = (id: string, hours: number, state: string) => ({ mediaKind: 'reel', platform: 'instagram', postId: `${id}-instagram`, fetchedAt: iso(hours), ...all(state) });
    expect(titles({ ...reels, records: [record('old', 51, 'ok'), record('new', 3, 'failed')] })).toEqual([TITLES.unread]);
    expect(titles({ ...reels, records: [record('old', 51, 'ok'), record('new', 3, 'ok')] })).toEqual([]);
  });
  it('alarms when one platform has not been read for four days', () => {
    const at = (hours: number) => posts(() => ({ fetchedAt: iso(hours), ...all('ok') }));
    expect(titles(at(97))).toEqual([TITLES.unread]);
    expect(titles(at(90))).toEqual([]);
  });
  it('does not ask for Facebook numbers our key may not read', () => {
    const counts = posts(() => ({ reach: null, views: null, ...all('not_offered', { like_count: 'ok', comments_count: 'ok' }) }), 'facebook');
    expect(titles({ ...counts, health: health({ mayReadPageInsights: false }) })).toEqual([]);
    expect(titles({ ...counts, health: health({ mayReadPageInsights: true }) })).toEqual([TITLES.unread]);
  });
  it('alarms about a platform that is never read, as without its key', () => {
    expect(titles({ published: posts(() => ({}), 'tiktok').published })).toEqual([TITLES.unread]);
    expect(titles({ published: [published('new', 'tiktok', ago(20))] })).toEqual([]);
  });
  it('alarms when the whole snapshot stopped', () => {
    expect(titles({ ...posts(() => all('ok')), health: health({ checkedAt: iso(80) }) })).toEqual([TITLES.unread]);
  });
});

describe('the key', () => {
  const token = (endsAt: string | null, dataEndsAt: string | null = null) => titles({ health: health({ metaToken: { endsAt, dataEndsAt, readAt: iso(3) } }) });
  it('warns ten days ahead of either date, and once it is over', () => {
    expect(token(iso(-11 * 24))).toEqual([]);
    expect(token(iso(-9 * 24))).toEqual([TITLES.token]);
    expect(token(null, iso(-2 * 24))).toEqual([TITLES.token]);
    expect(token(iso(24))).toEqual([TITLES.token]);
  });
  it('is silent about a key that was read and has no end', () => {
    expect(token(null)).toEqual([]);
  });
  it('is not silent when nobody could read the key, however fresh the rest is', () => {
    expect(titles({ env: {}, health: health({ checkedAt: iso(1), metaToken: null }) })).toEqual([TITLES.tokenUnread]);
  });
  it('alarms when its end was not read for three days, also with reels off', () => {
    const readAt = (hours: number) => health({ metaToken: { endsAt: iso(-60 * 24), dataEndsAt: null, readAt: iso(hours) } });
    expect(titles({ env: {}, health: null })).toEqual([TITLES.tokenUnread]);
    expect(titles({ env: {}, health: readAt(73) })).toEqual([TITLES.tokenUnread]);
    expect(titles({ env: {}, health: readAt(71) })).toEqual([]);
  });
  it('gives the job that writes it three days for its first time', () => {
    const at = (now: string) => findProblems({ reels: { published: [], troubles: [], waiting: [] }, records: [], health: null, env: {}, params: PARAMS, now: new Date(now) } as never).map((p) => p.title);
    expect(at('2026-12-14T14:35:00Z')).toEqual([]);
    expect(at('2026-12-17T11:59:00Z')).toEqual([]);
    expect(at('2026-12-17T12:01:00Z')).toEqual([TITLES.tokenUnread]);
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
  it('asks for a person when the mix file is damaged', () => {
    put('metrics/reels/mix.json', '{ broken');
    expect(run().calls.filter((c) => c.action === 'open').map((c) => c.title)).toEqual([TITLES.mix]);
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
  it('has a handler for every title, and all of them are announced', () => {
    expect(ALL_TITLES.filter((title) => matchAlertTitle(title) === null)).toEqual([]);
    expect(ALL_TITLES.filter((title) => !isFounderFacing(title))).toEqual([]);
  });
});

describe('when the check itself fails', () => {
  const yml = readFileSync(path.resolve(__dirname, '../../.github/workflows/watchdog.yml'), 'utf8');
  const step = yml.slice(yml.indexOf('- name: Reel engine alarm'));
  const script = step.slice(step.indexOf('run: |') + 6, step.indexOf('\n\n')).split('\n').map((l) => l.slice(10)).join('\n');
  let root = '';
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const runStep = (check: string) => {
    root = mkdtempSync(path.join(tmpdir(), 'reel-step-'));
    mkdirSync(path.join(root, 'scripts/watchdog'), { recursive: true });
    writeFileSync(path.join(root, 'scripts/watchdog/check-social-engine.mjs'), check);
    writeFileSync(path.join(root, 'scripts/watchdog/upsert-alert.sh'), '#!/usr/bin/env bash\necho "ALERT $1 $2"\n', { mode: 0o755 });
    const r = spawnSync('bash', ['-e', '-c', script], { cwd: root, encoding: 'utf8', env: { ...process.env, REPO: 'o/r', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '1' } });
    return { status: r.status, alert: r.stdout.split('\n').find((l) => l.startsWith('ALERT')) };
  };
  it.each([['it throws', 'throw new Error("x")'], ['it does not even load', 'import "./gone.mjs"']])('tells somebody when %s', (_, check) => {
    expect(runStep(check)).toEqual({ status: 1, alert: 'ALERT open Watchdog: the reel engine check itself fails' });
  });
  it('closes that alert when it runs again', () => {
    expect(runStep('')).toEqual({ status: 0, alert: 'ALERT close Watchdog: the reel engine check itself fails' });
  });
});
