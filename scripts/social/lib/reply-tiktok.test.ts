import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, KEY, PUBLIC_URL, fakeZernio, type Reply } from './fake-zernio.test-helper';
import { emptyLedger, formatItem, planNotifications } from './reply-notify.mjs';
import { TT_SOURCE, collectTikTokComments, runTikTokSource, tiktokStarted } from './reply-tiktok.mjs';
import { runNotifier } from '../reply-notifier.mjs';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const env = { ZERNIO_API_KEY: KEY };

const row = (over: Record<string, unknown> = {}) => ({
  id: '7300000000000000001',
  platform: 'tiktok',
  accountId: ACCOUNT_ID,
  content: 'Which era is this? fan-made',
  permalink: PUBLIC_URL,
  commentCount: 2,
  ...over,
});
const commented = (rows: unknown[], meta: Record<string, unknown> = {}): Reply => ({
  status: 200,
  body: { data: rows, pagination: { hasMore: false }, meta: { accountsQueried: 1, accountsFailed: 0, failedAccounts: [], ...meta } },
});
const comment = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  message: `comment ${id}`,
  createdTime: hoursAgo(2),
  from: { id: `u-${id}`, username: `fan_${id}`, isOwner: false },
  replies: [],
  ...over,
});
const thread = (comments: unknown[], pagination: Record<string, unknown> = { hasMore: false }): Reply => ({
  status: 200,
  body: { status: 'success', comments, pagination },
});

describe('tiktokStarted', () => {
  it('is off before midnight Pacific on the first TikTok day and on from it', () => {
    expect(tiktokStarted(Date.parse('2026-12-22T07:59:59Z'))).toBe(false);
    expect(tiktokStarted(Date.parse('2026-12-22T08:00:00Z'))).toBe(true);
  });
});

describe('collectTikTokComments', () => {
  it('reads only our account, makes only GET calls, and skips our own comments', async () => {
    const z = fakeZernio({
      commented: commented([row(), row({ id: 'other1', accountId: 'acct0000other' }), row({ id: 'ad1', isAd: true })]),
      thread: thread([
        comment('c1', { replies: [comment('r1'), comment('r2', { from: { username: 'long.live.taylor2' } })] }),
        comment('c2', { from: { username: 'someone', isOwner: true } }),
      ]),
    });
    const items = await collectTikTokComments(z.deps);
    expect(items.map((i: { id: string }) => i.id)).toEqual(['tt-comment:c1', 'tt-comment:r1']);
    expect(items[0]).toMatchObject({ source: TT_SOURCE, kind: 'tt_comment', username: 'fan_c1', permalink: PUBLIC_URL, postSnippet: 'Which era is this? fan-made' });
    expect(items[1].kind).toBe('tt_reply');
    expect(z.calls.every((call) => call.method === 'GET')).toBe(true);
    expect(z.sent('thread').map((call) => call.path)).toEqual(['/inbox/comments/7300000000000000001']);
    const list = new URL(z.sent('commented')[0].url).searchParams;
    expect(list.get('platform')).toBe('tiktok');
    expect(list.get('accountId')).toBe(ACCOUNT_ID);
  });

  it('drops a link that is not on our TikTok handle, and follows one more comment page', async () => {
    const z = fakeZernio({
      commented: commented([row({ permalink: 'https://www.tiktok.com/@another.brand/video/1' })]),
      thread: [thread([comment('p1')], { hasMore: true, cursor: 'next1' }), thread([comment('p2')])],
    });
    const items = await collectTikTokComments(z.deps);
    expect(items.map((i: { id: string }) => i.id)).toEqual(['tt-comment:p1', 'tt-comment:p2']);
    expect(items[0].permalink).toBe('');
    expect(new URL(z.sent('thread')[1].url).searchParams.get('cursor')).toBe('next1');
  });
});

describe('runTikTokSource', () => {
  const noFetch = async () => {
    throw new Error('no call may be made');
  };

  it('makes no call at all before the first TikTok day', async () => {
    const logs: string[] = [];
    const out = await runTikTokSource(env, { now: Date.parse('2026-12-21T12:00:00Z'), fetchImpl: noFetch, log: (l: string) => logs.push(l), ledger: emptyLedger() });
    expect(out).toEqual({ items: [], clean: [] });
    expect(logs).toEqual([]);
  });

  it('skips with one line when the key is missing', async () => {
    const logs: string[] = [];
    const out = await runTikTokSource({}, { now: NOW, fetchImpl: noFetch, log: (l: string) => logs.push(l) });
    expect(out.items).toEqual([]);
    expect(logs.join('\n')).toContain('ZERNIO_API_KEY is not set');
  });

  it('is clean on a good read', async () => {
    const z = fakeZernio({ commented: commented([row()]), thread: thread([comment('c1')]) });
    const out = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger: emptyLedger(), log: () => {} });
    expect(out.clean).toEqual([TT_SOURCE]);
    expect(out.items).toHaveLength(1);
  });

  it.each([
    [{ status: 403, body: { error: 'Inbox add-on required', code: 'INBOX_REQUIRED' } }, 'INBOX_REQUIRED'],
    [{ status: 400, body: { error: 'not supported', code: 'PLATFORM_LIMITATION' } }, 'PLATFORM_LIMITATION'],
  ] as Array<[Reply, string]>)('disables the source on %j: logged once a day, retried hourly', async (reply, code) => {
    const ledger = emptyLedger();
    const logs: string[] = [];
    const log = (l: string) => logs.push(l);
    const z = fakeZernio({ commented: reply });
    const first = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger, log });
    expect(first).toEqual({ items: [], clean: [] });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain(`${TT_SOURCE} disabled`);
    expect(logs[0]).toContain(code);
    const callsAfterFirst = z.calls.length;
    await runTikTokSource(env, { now: NOW + 30 * 60_000, deps: z.deps, ledger, log });
    expect(z.calls.length).toBe(callsAfterFirst);
    await runTikTokSource(env, { now: NOW + 2 * 3_600_000, deps: z.deps, ledger, log });
    expect(z.calls.length).toBeGreaterThan(callsAfterFirst);
    expect(logs).toHaveLength(1);
    await runTikTokSource(env, { now: NOW + 25 * 3_600_000, deps: z.deps, ledger, log });
    expect(logs).toHaveLength(2);
  });

  it('logs one note, without comment text, when comments go past the last page read, and stays clean', async () => {
    const z = fakeZernio({
      commented: commented([row()]),
      thread: [thread([comment('a1')], { hasMore: true, cursor: 'n1' }), thread([comment('a2')], { hasMore: true, cursor: 'n2' })],
    });
    const logs: string[] = [];
    const out = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger: emptyLedger(), log: (l: string) => logs.push(l) });
    expect(z.sent('thread')).toHaveLength(2);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('more than 2 pages');
    expect(logs[0]).not.toContain('comment a');
    expect(out.clean).toEqual([TT_SOURCE]);
  });

  it('records a comment with no time silently on the seeding run, and notifies one after it', async () => {
    const z = fakeZernio({ commented: commented([row()]), thread: thread([comment('t1', { createdTime: undefined })]) });
    const ledger = emptyLedger();
    const first = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger, log: () => {} });
    const firstPlan = planNotifications(first.items, ledger, NOW);
    expect(firstPlan.toNotify).toEqual([]);
    expect(firstPlan.silent.map((i: { id: string }) => i.id)).toEqual(['tt-comment:t1']);
    ledger.seeded[TT_SOURCE] = new Date(NOW).toISOString();
    const later = await runTikTokSource(env, { now: NOW + 3_600_000, deps: z.deps, ledger, log: () => {} });
    expect(later.items[0].timestamp).toBeNull();
    expect(planNotifications(later.items, ledger, NOW + 3_600_000).toNotify).toHaveLength(1);
  });

  it('keeps the other videos when one thread fails, and is then not clean', async () => {
    const z = fakeZernio({
      commented: commented([row({ id: 'v1' }), row({ id: 'v2' })]),
      thread: [{ status: 500, body: { error: 'boom' } }, { status: 500, body: { error: 'boom' } }, thread([comment('ok1')])],
    });
    const logs: string[] = [];
    const out = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger: emptyLedger(), log: (l: string) => logs.push(l) });
    expect(out.items.map((i: { id: string }) => i.id)).toEqual(['tt-comment:ok1']);
    expect(out.clean).toEqual([]);
    expect(logs.join('\n')).toContain('could not be read');
  });

  it('never throws and never logs the key when the account check fails', async () => {
    const z = fakeZernio({ accounts: { status: 500, body: { error: `bad key ${KEY}` } } });
    const logs: string[] = [];
    const out = await runTikTokSource(env, { now: NOW, deps: z.deps, ledger: emptyLedger(), log: (l: string) => logs.push(l) });
    expect(out).toEqual({ items: [], clean: [] });
    expect(logs.join('\n')).toContain(`${TT_SOURCE} failed`);
    expect(logs.join('\n')).not.toContain(KEY);
    expect(z.sent('commented')).toHaveLength(0);
  });
});

describe('formatItem for TikTok', () => {
  it('names TikTok and keeps the tiktok.com link', () => {
    const message = formatItem({ id: 'tt-comment:c1', source: TT_SOURCE, kind: 'tt_comment', username: 'fan', text: 'love it', permalink: PUBLIC_URL, postSnippet: 'era', timestamp: hoursAgo(1) });
    expect(message).toBe(`💬 New TikTok comment on "era" — @fan: "love it"\n${PUBLIC_URL}`);
  });
});

describe('runNotifier with TikTok', () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

  function setup() {
    const dir = mkdtempSync(path.join(tmpdir(), 'reply-tiktok-'));
    dirs.push(dir);
    return path.join(dir, 'reply-ledger.json');
  }

  /** Discord collects; Graph answers 500 to everything (Instagram/Facebook down) unless `graphOk`. */
  function webFetch(sent: string[], graphOk = false) {
    return async (input: string, init?: { body?: string }) => {
      const url = new URL(input);
      if (url.hostname === 'discord.test') {
        sent.push(JSON.parse(init?.body ?? '{}').content);
        return { ok: true, status: 200, json: async () => ({}) };
      }
      if (url.hostname === 'graph.facebook.com') {
        const key = url.pathname.replace(/^\/v[\d.]+\//, '');
        const body: Record<string, unknown> = {
          ig1: { username: 'longlivets' },
          'ig1/media': { data: [{ id: 'm1', caption: 'post', permalink: 'https://www.instagram.com/p/AAA/', timestamp: hoursAgo(5) }] },
          'm1/comments': { data: [{ id: 'igc1', text: 'hi', username: 'igfan', timestamp: hoursAgo(1) }] },
        };
        if (graphOk && body[key]) return { ok: true, status: 200, json: async () => body[key] };
        if (graphOk) return { ok: true, status: 200, json: async () => ({ data: [] }) };
        return { ok: false, status: 500, json: async () => ({ error: { message: 'down' } }) };
      }
      throw new Error(`unexpected fetch ${input}`);
    };
  }
  const baseEnv = (file: string) => ({
    IG_ACCESS_TOKEN: 'IGTOKEN',
    IG_BUSINESS_ACCOUNT_ID: 'ig1',
    FB_PAGE_ID: 'page1',
    ZERNIO_API_KEY: KEY,
    DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL: 'https://discord.test/hook',
    REPLY_LEDGER_PATH: file,
  });
  const quiet = { log: () => {}, warn: () => {} };

  it('sends one line per new TikTok comment with its address, once, while Instagram is down', async () => {
    const file = setup();
    const sent: string[] = [];
    const z = fakeZernio({ commented: commented([row()]), thread: thread([comment('c1')]) });
    expect(await runNotifier(baseEnv(file), { fetchImpl: webFetch(sent), now: NOW, tiktokDeps: z.deps, ...quiet })).toBe(0);
    expect(sent).toEqual([`💬 New TikTok comment on "Which era is this? fan-made" — @fan\\_c1: "comment c1"\n${PUBLIC_URL}`]);
    const ledger = JSON.parse(readFileSync(file, 'utf8'));
    expect(ledger.seen['tt-comment:c1']).toBeTruthy();
    expect(ledger.seeded[TT_SOURCE]).toBeTruthy();

    await runNotifier(baseEnv(file), { fetchImpl: webFetch(sent), now: NOW + 30 * 60_000, tiktokDeps: z.deps, ...quiet });
    expect(sent).toHaveLength(1);
  });

  it('still notifies Instagram when the TikTok read fails', async () => {
    const file = setup();
    const sent: string[] = [];
    const z = fakeZernio({ accounts: 'network' });
    await runNotifier(baseEnv(file), { fetchImpl: webFetch(sent, true), now: NOW, tiktokDeps: z.deps, ...quiet });
    expect(sent.some((m) => m.startsWith('💬 New IG comment'))).toBe(true);
    expect(sent.some((m) => m.includes('TikTok'))).toBe(false);
  });
});
