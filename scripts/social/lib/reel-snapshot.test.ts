import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MIX_COPY, MIX_FILE, loadMix, parseMix, readMix, writeMix } from './mix-file.mjs';
import { STARTING_SHARES } from './reel-formats.mjs';
import { decideMix } from './reel-mix.mjs';
import { snapshotReels } from './reel-snapshot.mjs';

const NOW = new Date('2026-12-20T11:05:00Z');
let root = '';
const at = (file: string) => path.join(root, file);
const put = (file: string, data: unknown) => {
  mkdirSync(path.dirname(at(file)), { recursive: true });
  writeFileSync(at(file), typeof data === 'string' ? data : JSON.stringify(data));
};
const read = (file: string) => readFileSync(at(file), 'utf8');
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'reel-snapshot-'));
  put('social/strategy-params.json', { media: { allowedKinds: ['reel'] }, reels: { maxPerPlatformPerDay: 1 } });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const good = { ...(decideMix({ pieces: [], previous: null, now: new Date('2026-12-13T11:05:00Z') } as never) as object), shares: { 'site-cut': 0.5, 'on-this-day': 0.125, 'clue-file': 0.125, 'this-week': 0.125, 'then-now': 0.125 } };

describe('a damaged mix file', () => {
  const broken: [string, unknown][] = [
    ['cut off', '{ "shares": '],
    ['empty', ''],
    ['shares that do not add up', { ...good, shares: { ...good.shares, 'site-cut': 0.9 } }],
    ['a missing format', { ...good, shares: { 'site-cut': 1 } }],
    ['no date', { ...good, decidedAt: 'soon' }],
    ['a dropped format without its date', { ...good, dropped: ['clue-file'] }],
    ['no evidence', { ...good, evidence: null }],
  ];
  it.each(broken)('is kept as it is, and the last good one is used: %s', (_, text) => {
    writeMix(root, good);
    put(MIX_FILE, text);
    const before = read(MIX_FILE);
    expect(loadMix(root).shares).toEqual(good.shares);
    expect(readMix(root).damaged).toBe(true);
    expect(() => writeMix(root, good)).toThrow(/damaged/);
    expect(read(MIX_FILE)).toBe(before);
  });
  it('gives the starting mix when there is no good one either', () => {
    put(MIX_FILE, '{');
    put(MIX_COPY, '{');
    expect(loadMix(root).shares).toEqual(STARTING_SHARES);
    expect(loadMix(root).reasons.join()).toContain('starting mix');
  });
  it('is not the same as no file', () => {
    expect(readMix(root)).toEqual({ mix: null, damaged: false });
    expect(parseMix(JSON.stringify(good))).not.toBeNull();
  });
  it('hands the planner shares and reasons, and nothing that could touch a limit', () => {
    put(MIX_FILE, { ...good, maxPerPlatformPerDay: 9, topics: ['x'], shares: { ...good.shares, 'fan-edit': 5 } });
    const mix = loadMix(root);
    expect(Object.keys(mix).sort()).toEqual(['dropped', 'reasons', 'shares']);
    expect(Object.keys(mix.shares)).not.toContain('fan-edit');
  });
});

describe('snapshotReels', () => {
  const reel = { mediaKind: 'reel', reelId: 'a-b', format: 'site-cut', platform: 'tiktok', platformPostId: 'abc', url: 'https://x', postedAt: '2026-12-18T10:00:00Z', video: { durationSec: 15 } };
  const env = { SOCIAL_VIDEO_ENABLED: 'true', ZERNIO_API_KEY: 'zrk_x' };
  const run = (over = {}) => snapshotReels({ root, now: NOW, env, readTikTokStats: async () => ({ views: 5, likes: 0 }), fetchImpl: (async () => { throw new Error('offline'); }) as never, log: () => {}, ...over } as never);
  it('writes numbers, state and mix', async () => {
    put('social/posted/a-b--tiktok.json', reel);
    await run();
    expect(JSON.parse(read('social/metrics/posts/2026-12/abc.json'))).toMatchObject({ views: 5, like_count: 0 });
    expect(JSON.parse(read('social/metrics/reels/health.json'))).toMatchObject({ checkedAt: NOW.toISOString() });
    expect(read(MIX_COPY)).toBe(read(MIX_FILE));
  });
  it('fails loudly on a damaged mix, after saving the numbers and the state', async () => {
    put('social/posted/a-b--tiktok.json', reel);
    put(MIX_FILE, '{ broken');
    await expect(run()).rejects.toThrow(/damaged/);
    expect(read(MIX_FILE)).toBe('{ broken');
    expect(existsSync(at('social/metrics/posts/2026-12/abc.json'))).toBe(true);
    expect(JSON.parse(read('social/metrics/reels/health.json')).checkedAt).toBe(NOW.toISOString());
  });
  it('also fails when this week was already decided', async () => {
    put('social/posted/a-b--tiktok.json', reel);
    await run();
    put(MIX_FILE, '{ broken');
    await expect(run()).rejects.toThrow(/damaged/);
  });
  it('does not claim a check when the numbers could not be written', async () => {
    put('social/posted/a-b--tiktok.json', reel);
    put('social/metrics/posts', 'a file where the folder should be');
    await expect(run()).rejects.toThrow();
    expect(JSON.parse(read('social/metrics/reels/health.json')).checkedAt).toBeNull();
  });
  it('writes no mix while no reel ever went out', async () => {
    await run();
    expect(existsSync(at(MIX_FILE))).toBe(false);
  });
});

describe('growth-snapshot.yml', () => {
  const yml = readFileSync(path.resolve(__dirname, '../../../.github/workflows/growth-snapshot.yml'), 'utf8');
  it('commits what was written and still ends red', () => {
    const [take, commit, fail] = ['id: snapshot\n        continue-on-error: true', 'uses: ./.github/actions/commit-and-pr', "if: steps.snapshot.outcome == 'failure'"].map((s) => yml.indexOf(s));
    expect(take).toBeGreaterThan(0);
    expect(commit).toBeGreaterThan(take);
    expect(fail).toBeGreaterThan(commit);
    expect(yml.slice(fail)).toContain('exit 1');
    expect(readFileSync(path.resolve(__dirname, '../growth-snapshot.mjs'), 'utf8')).toMatch(/catch \(err\) \{[^}]*the reel part failed[^}]*\}[^}]*process\.exitCode = 1/);
  });
});
