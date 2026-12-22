import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildReelReport, renderReelReport } from './reel-report.mjs';
import { readReels } from './reel-records.mjs';
import { isPrivateNote, privacyNote } from './platforms-youtube.mjs';
import { readMetaAccess, updateHealth } from './reel-health.mjs';
import { measuredPieces } from './reel-results.mjs';
import { buildScorecard, renderScorecard } from '../weekly-scorecard.mjs';
import { buildPerformanceReport } from './scorecard-report.mjs';
import { DAY, measured } from './reel-results.test-helper';

const END = Date.parse('2026-12-21T10:00:00Z');
const ago = (days: number) => END - days * DAY;
const window = { startMs: ago(7), endMs: END };
const text = (over: Record<string, unknown>) => renderReelReport(buildReelReport({ pieces: [], window, ...over } as never));

describe('the weekly reel summary', () => {
  it('is empty while reels have never run, and says so plainly once they are on', () => {
    expect(text({})).toBe('');
    expect(text({ health: { reelsOnSince: '2026-12-20T00:00:00Z' } })).toContain('nothing new this week');
  });

  const week = [measured('good', 'site-cut', ago(4), { hold: 0.8 }), ...[4.5, 5, 5.5].map((d, i) => measured(`fine${i}`, 'clue-file', ago(d), { hold: 0.5 })), measured('poor', 'on-this-day', ago(6), { hold: 0.2 })];
  it('names a winner and a flop by how long people watched', () => {
    const out = text({ pieces: week });
    expect(out).toContain('**Won:** "good" (Site cut): 200 views on Instagram, watched for 12.0 of 15 seconds');
    expect(out).toContain('**Flopped:** "poor" (On this day)');
  });
  it('needs as many pieces as the mix before it calls one', () => {
    const out = text({ pieces: week.slice(1) });
    expect(out).not.toMatch(/\*\*(Won|Flopped):\*\*/);
    expect(out).toContain('no call this week, only 4 pieces of 4 with 50 views and a watch time, too early to say (it takes 5)');
  });
  it('does not count a piece that too few people saw towards that', () => {
    const small = [...week.slice(1), measured('tiny', 'site-cut', ago(4), { hold: 1.2, views: 9 })];
    expect(text({ pieces: small })).toContain('only 4 pieces of 5 with 50 views');
  });
  it('judges a weekend piece the week after, not never', () => {
    const weekend = measured('late', 'site-cut', ago(1));
    expect(text({ pieces: [weekend] })).toMatch(/what went out:\*\* 1 piece/);
    expect(text({ pieces: [weekend] })).not.toContain('The numbers');
    const next = { startMs: END, endMs: END + 7 * DAY };
    expect(text({ pieces: [weekend], window: next })).toContain('Instagram (1 piece): typical reach 160');
  });
  it('leaves a missing number out and never writes it as 0', () => {
    const out = text({ pieces: [measured('a', 'site-cut', ago(5), { reach: null, saved: null, comments_count: 0 })] });
    expect(out).not.toMatch(/reach 0|0 saves|typical reach/);
    expect(out).toContain('0 comments');
    expect(text({ pieces: [{ ...measured('a', 'site-cut', ago(5)), on: { tiktok: { postedAt: new Date(ago(5)).toISOString(), numbers: null } } }] })).toContain('TikTok (1 piece): no numbers yet');
  });
  it('holds the first targets against at least five pieces of the first 30 days', () => {
    const six = [4, 5, 6, 8, 9, 10].map((d, i) => measured(`p${i}`, 'site-cut', ago(d), { views: 200, hold: 0.45, comments_count: i < 3 ? 1 : 0 }));
    expect(text({ pieces: six })).toContain('reach above 100: 160, met (6 pieces) · watched for over 40% of the length: 45%, met (6 pieces) · a comment on half of the pieces: 50%, met (6 pieces) (day 11 of 30)');
    expect(text({ pieces: six.slice(0, 4) })).toContain('reach above 100: not enough data yet (4 of 5 pieces)');
  });
  const five = (over: object) => [4, 5, 6, 8, 9].map((d, i) => measured(`p${i}`, 'site-cut', ago(d), over));
  it('never rounds a missed goal up to a met one', () => {
    expect(text({ pieces: five({ hold: 0.396 }) })).toContain('over 40% of the length: 39.6%, not met');
    expect(text({ pieces: five({ hold: 0.3999 }) })).toContain('over 40% of the length: 39.9%, not met');
    expect(text({ pieces: five({ reach: 100 }) })).toContain('reach above 100: 100, not met');
    expect(text({ pieces: five({ hold: 0.45 }) })).toContain('over 40% of the length: 45%, met');
  });
  it('counts a piece once, on however many platforms it is', () => {
    expect(text({ pieces: five({ on: ['instagram', 'tiktok'] }).slice(0, 4) })).toContain('over 40% of the length: not enough data yet (4 of 5 pieces)');
  });
  it('says how many pieces were left out, and why', () => {
    const out = text({ pieces: [...five({}), measured('tiny', 'site-cut', ago(5), { views: 9 })] });
    expect(out).toContain('met (5 pieces), 1 left out with under 50 views or no watch time');
  });
  it('says what did not go out, what changes and what nobody measures', () => {
    const out = text({ pieces: week, troubles: [{ reelId: 'x-y', platform: 'tiktok', at: new Date(ago(1)).toISOString() }], mix: { reasons: ['The mix stays.'] }, health: { mayReadPageInsights: false } });
    expect(out).toContain('**Did not go out:** "x y" on TikTok');
    expect(out).toContain('**Next week:** The mix stays.');
    expect(out).toContain('visits to the site per piece');
    expect(out).toContain('our key lacks the right');
  });
});

describe('from the files to the scorecard', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'reel-report-'));
    for (const d of ['queue', 'posted', 'failed', 'feedback', 'metrics/posts/2026-12']) mkdirSync(path.join(root, 'social', d), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const put = (file: string, data: unknown) => writeFileSync(path.join(root, 'social', file), typeof data === 'string' ? data : JSON.stringify(data));
  const item = (over: object) => ({ mediaKind: 'reel', reelId: 'a-b', format: 'site-cut', campaign: 'thread:x:y', video: { durationSec: 15 }, scheduledAt: new Date(ago(5)).toISOString(), ...over });
  const live = item({ platform: 'instagram', platformPostId: '11', postedAt: new Date(ago(4)).toISOString(), url: 'https://x' });

  it('reads final records by what is in them, whatever the files are called', () => {
    put('failed/a-b--tiktok.json', item({ platform: 'tiktok', attempts: 3, failedAt: new Date(ago(3)).toISOString(), failureReason: 'failed 3 time(s): no' }));
    put('failed/a-b--instagram.json', item({ platform: 'instagram', attempts: 1, failedAt: new Date(ago(4.5)).toISOString() }));
    put('posted/whatever.json', live);
    put('posted/photo.json', { platform: 'instagram', mediaKind: 'photo', postedAt: new Date(ago(1)).toISOString() });
    put('posted/broken.json', '{');
    const { published, troubles } = readReels(root);
    expect(published).toMatchObject([{ reelId: 'a-b', platform: 'instagram', postId: '11', format: 'site-cut', durationSec: 15 }]);
    expect(troubles).toMatchObject([{ platform: 'tiktok', tries: 3, reason: 'failed 3 time(s): no' }]);
    expect(troubles).toHaveLength(1);
  });
  it('carries the ledger note of a posted piece, e.g. a YouTube upload Google kept private', () => {
    put('posted/a-b--youtube.json', item({ platform: 'youtube', platformPostId: 'abcdefghijk', postedAt: new Date(ago(4)).toISOString(), url: 'https://x', note: privacyNote({ privacyStatus: 'private', uploadStatus: 'processed' }) }));
    put('posted/a-b--instagram.json', live);
    const { published } = readReels(root);
    expect(isPrivateNote(published.find((p: { platform: string }) => p.platform === 'youtube')?.note)).toBe(true);
    expect(published.find((p: { platform: string }) => p.platform === 'instagram')).not.toHaveProperty('note');
  });
  it('changes no file', () => {
    put('posted/a.json', live);
    const before = readFileSync(path.join(root, 'social/posted/a.json'), 'utf8');
    readReels(root);
    expect(readFileSync(path.join(root, 'social/posted/a.json'), 'utf8')).toBe(before);
    expect(readdirSync(path.join(root, 'social/posted'))).toEqual(['a.json']);
  });
  it('puts the summary under the scorecard and keeps reels out of the photo numbers', () => {
    put('posted/a-b--instagram.json', live);
    put('failed/a-b--tiktok.json', item({ platform: 'tiktok', attempts: 3, failedAt: new Date(ago(2)).toISOString() }));
    const numbers = { postId: '11', platform: 'instagram', mediaKind: 'reel', campaign: 'thread:x:y', postedAt: live.postedAt, reach: 999, views: 1200, avg_watch_sec: 9, like_count: 7, comments_count: 0, status: {} };
    put('metrics/posts/2026-12/11.json', numbers);
    const s = (d: string) => path.join(root, 'social', d);
    const card = buildScorecard({ now: END, postedDir: s('posted'), failedDir: s('failed'), metricsDir: s('metrics'), feedbackDir: s('feedback'), postsMetricsDir: s('metrics/posts'), reelsRoot: root } as never);
    const out = renderScorecard(card as never);
    expect(out).toContain('**Failed posts this week:** 1');
    expect(out).toContain('Instagram (1 piece): typical reach 999');
    expect(card.postEngagement.totalPosts).toBe(0);
    const report = buildPerformanceReport({ posted: [live], postMetrics: [numbers], ledgerRows: [], window } as never);
    expect(report.overall).toMatchObject({ posts: 0, reach: null });
  });
  it('joins numbers by platform and id', () => {
    const p = { reelId: 'a', format: null, title: null, durationSec: 15, postedAt: 'x', url: null, postId: '1' };
    const pieces = measuredPieces([{ ...p, platform: 'instagram' }, { ...p, platform: 'tiktok' }] as never, [{ mediaKind: 'reel', platform: 'tiktok', postId: '1', views: 5 }] as never);
    expect(pieces).toHaveLength(1);
    expect(pieces[0].on).toMatchObject({ instagram: { numbers: null }, tiktok: { numbers: { views: 5 } } });
  });
});

describe('the health record', () => {
  const params = { media: { allowedKinds: ['reel'] } };
  const on = { SOCIAL_VIDEO_ENABLED: 'true' };
  const unknown = { token: null, mayReadPageInsights: null };
  const at = (iso: string) => new Date(iso);
  it('remembers since when reels are on, and forgets it when they go off or are frozen', () => {
    const first = updateHealth(null, { env: on, params, meta: unknown, now: at('2026-12-14T00:00:00Z') } as never);
    const second = updateHealth(first, { env: on, params, meta: unknown, now: at('2026-12-15T00:00:00Z') } as never);
    expect(second.reelsOnSince).toBe('2026-12-14T00:00:00.000Z');
    expect(updateHealth(second, { env: { ...on, SOCIAL_FREEZE: '1' }, params, meta: unknown, now: at('2026-12-16T00:00:00Z') } as never).reelsOnSince).toBeNull();
    expect(updateHealth(second, { env: {}, params, meta: unknown, now: at('2026-12-16T00:00:00Z') } as never).reelsOnSince).toBeNull();
  });
  it('keeps the last known end of the key when Meta does not answer', () => {
    const known = { metaToken: { endsAt: '2027-01-01T00:00:00.000Z', dataEndsAt: null }, mayReadPageInsights: true };
    expect(updateHealth(known as never, { env: {}, params, meta: unknown, now: at('2026-12-16T00:00:00Z') } as never)).toMatchObject(known);
  });
  const answer = (routes: Record<string, unknown>) => async (url: string) => {
    const hit = Object.keys(routes).find((k) => url.includes(k));
    return hit ? { ok: true, status: 200, json: async () => ({ data: routes[hit] }) } : { ok: false, status: 400, json: async () => ({ error: { code: 100, message: 'no tok_SECRET' } }) };
  };
  it('reads the two dates and the missing right, and writes no key to the log', async () => {
    const env = { IG_ACCESS_TOKEN: 'tok_SECRET' };
    const ok = answer({ debug_token: { expires_at: 0, data_access_expires_at: 1800000000 }, 'me/permissions': [{ permission: 'read_insights', status: 'declined' }] });
    expect(await readMetaAccess(env, { fetchImpl: ok } as never)).toEqual({ token: { endsAt: null, dataEndsAt: '2027-01-15T08:00:00.000Z' }, mayReadPageInsights: false });
    const lines: string[] = [];
    expect(await readMetaAccess(env, { fetchImpl: answer({}), log: (l: string) => lines.push(l) } as never)).toEqual(unknown);
    expect(lines).toHaveLength(2);
    expect(lines.join()).not.toContain('SECRET');
  });
});
