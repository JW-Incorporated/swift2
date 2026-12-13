import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { stampPath, updateCheckout } from './checkout.mjs';
import { daily, isBusy } from './daily.mjs';
import { type Loose, archive, DAY, example, group, NOW, offered, question, timeline } from './fixtures.test-helper';
import { cardsDir, readLedger, record, startLedger, usedPosts } from './ledger.mjs';
import { esc, pageHtml } from './page.mjs';
import { commandFor, stateOf } from './page-server.mjs';

const HOUR = 3_600_000;
const AT = new Date(NOW).toISOString();

describe('the copy of the repo', () => {
  const root = () => { const dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-copy-')), 'repo'); writeFileSync(stampPath(dir), AT); return dir; };
  const git = (extra: Loose = {}) => (...args: string[]) => {
    const what = args[0];
    if (what in extra) { if (extra[what] instanceof Error) throw extra[what]; return extra[what]; }
    return what === 'rev-parse' ? 'HEAD' : '';
  };
  const offline = { fetch: new Error('offline') };
  it('notes the time of an update, and without one uses a copy for less than two days', () => {
    const dir = root();
    expect(updateCheckout(dir, { now: NOW + HOUR, git: git() })).toBe('updated');
    expect(readFileSync(stampPath(dir), 'utf8').trim()).toBe(new Date(NOW + HOUR).toISOString());
    expect(updateCheckout(dir, { now: NOW + 48 * HOUR, git: git(offline) })).toMatch(/not updated/);
    expect(() => updateCheckout(dir, { now: NOW + 49 * HOUR, git: git(offline) })).toThrow(/older than two days/);
    expect(() => updateCheckout(dir, { now: NOW, git: git(offline) })).toThrow(/older than two days/);
    expect(() => updateCheckout(dir, { now: NOW + 49 * HOUR, git: git({ checkout: new Error('in the way') }) })).toThrow(/older than two days/);
  });
  it('refuses any other checkout, and files that were changed', () => {
    expect(() => updateCheckout(path.join(tmpdir(), 'no-such-copy'), { git: git() })).toThrow(/is not the copy/);
    expect(() => updateCheckout(root(), { git: git({ 'rev-parse': 'main' }) })).toThrow(/on a branch/);
    expect(() => updateCheckout(root(), { git: git({ status: ' M x' }) })).toThrow(/changed by hand/);
  });
});

describe('the answers', () => {
  const card = offered(DAY, 'open-porch', 'x');
  const say = (event: string) => ({ event, at: AT, postId: card.postId, groupId: 'open-porch' });
  it('"unanswered" counts as used, "unused" uses nothing up, not even after a copy', () => {
    expect(usedPosts([card, say('unanswered')])).toHaveLength(1);
    expect(usedPosts([card, say('pressing'), say('unused')])).toHaveLength(0);
    expect(usedPosts([card, say('unanswered'), say('unused')])).toHaveLength(0);
    expect(usedPosts([card, say('posted'), say('unused')])).toHaveLength(1);
  });
  it('fit the state of the card, and nothing else is run', () => {
    expect(commandFor('posted', card, 'posted')).toBeNull();
    expect(commandFor('no', card, 'posted')).toBeNull();
    expect(commandFor('no', card, 'pending')).toBeNull();
    expect(commandFor('pending', card, 'pending')).toBeNull();
    expect(commandFor('posted', card, 'pending')).toEqual(['record', 'posted', '--card', card.postId]);
    for (const odd of ['cleared', 'resumed', 'constructor', undefined]) expect(commandFor(odd as string, card, 'open')).toBeNull();
    expect(stateOf([card, { event: 'removed', at: AT, groupId: 'open-porch' }], card)).toBe('removed');
    expect(stateOf([{ event: 'removed', at: AT, groupId: 'open-porch' }, card], card)).toBe('open');
  });
});

describe('the page', () => {
  const nasty = '<img src=x onerror=alert(1)>"\'&';
  const page = (state = 'open', extra: object = {}) => pageHtml({ today: { post: { ...offered(DAY, 'open-porch', 'x'), text: nasty, why: '' }, state }, group: group({ name: nasty, rules: [nasty], ...extra }), older: [{ offer: offered('2026-12-15', nasty, 'y'), state: 'open' }], name: (id: string) => id, nonce: 'n' } as Loose);
  it('escapes every text, and loads nothing from outside', () => {
    const html = page();
    expect(html).not.toContain('<img');
    expect(html.split(esc(nasty)).length).toBeGreaterThan(4);
    expect(html).not.toMatch(/\ssrc=["']|<link|@import|url\(/);
    expect((html.match(/https?:[^"'\s<]*/g) ?? []).every((url) => url === group().url)).toBe(true);
  });
  it('says what happens when nobody answers, and warns when the rules were only read in part', () => {
    expect(page()).toMatch(/If you do nothing, nothing is posted/);
    expect(page()).toMatch(/&quot;Not today&quot; keeps the text and the group free/);
    expect(page('open', { rulesRead: 'part' })).toMatch(/We have not seen all of them/);
    for (const state of ['posted', 'pending', 'unused', 'removed', 'warning']) expect(page(state)).toMatch(/You can close this page/);
  });
});

describe('the day', () => {
  let dir: string;
  let shown: string[];
  beforeEach(() => { dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-day-')), 'data'); shown = []; startLedger(dir, AT); });
  const names = () => readLedger(dir).map(({ event }: Loose) => event);
  const ask = (url: string, { method = 'GET', headers = {}, body = '' }: Loose = {}) => new Promise<Loose>((done, fail) => {
    const req = request(url, { method, headers }, (res) => { let text = ''; res.on('data', (part) => { text += part; }); res.on('end', () => done({ status: res.statusCode, headers: res.headers, text })); });
    req.on('error', fail);
    req.end(body);
  });
  const post = (url: string, where: string, body: object, headers: object = {}) => ask(url + where, { method: 'POST', headers: { origin: new URL(url).origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  /** Runs a day and hands the address of the page to `visit`. */
  const day = (visit: (url: string, clock: Loose) => Promise<void>, extra: Loose = {}) => {
    const clock = { ms: extra.start ?? NOW };
    let visited: Promise<unknown> = Promise.resolve();
    const done = daily({
      env: { GROUP_POSTS_DIR: dir }, now: () => clock.ms, busy: () => false, refresh: () => {},
      open: (url: string) => { shown.push(url); visited = visit(url, clock).catch((error) => { clock.ms += 48 * HOUR; return error; }); },
      serve: { graceMs: 0, tickMs: 5 }, ...extra,
      world: { switches: () => [], stories: async () => archive(), groups: [group(), example('saturday-club')], pieces: [timeline(), question()], ...extra.world },
    } as Loose);
    return done.then(async (word: string) => { const error = await visited; if (error) throw error; return word; });
  };
  const id = () => readLedger(dir).findLast(({ event }: Loose) => event === 'offered')!.postId;

  it('shows the card, checks before the copy, takes the answer and ends', async () => {
    const word = await day(async (url) => {
      expect(new URL(url).hostname).toBe('127.0.0.1');
      const page = await ask(url);
      expect(page.status).toBe(200);
      expect(page.headers['content-security-policy']).toMatch(/default-src 'none'/);
      expect(page.text).toContain(esc(group().name));
      expect(JSON.parse((await post(url, '/go', { card: id() })).text)).toEqual({ ok: true, reasons: [] });
      expect(names()).toEqual(['started', 'offered', 'pressing']);
      expect((await ask(url)).text).toMatch(/data-ready="yes"/);
      expect(JSON.parse((await post(url, '/answer', { card: id(), answer: 'posted' })).text).ok).toBe(true);
    });
    expect(word).toMatch(/closed: answered/);
    await expect(ask(shown[0])).rejects.toThrow();
    expect(names()).toEqual(['started', 'offered', 'pressing', 'posted']);
  });
  it('takes answers from its own page only', async () => {
    await day(async (url, clock) => {
      const { origin } = new URL(url);
      const yes = { card: id(), answer: 'posted' };
      expect((await ask(origin)).status).toBe(404);
      expect((await ask(url, { headers: { host: 'evil.test' } })).status).toBe(403);
      for (const headers of [{ origin: 'https://evil.test' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) expect((await post(url, '/answer', yes, headers)).status).toBe(403);
      expect((await ask(`${origin}/answer`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(yes) })).status).toBe(404);
      expect((await post(url, '/answer', { ...yes, note: 'x'.repeat(5_000) })).status).toBe(500);
      expect(JSON.parse((await post(url, '/answer', { card: 'nope', answer: 'posted' })).text).ok).toBe(false);
      expect(names()).toEqual(['started', 'offered']);
      clock.ms += 24 * HOUR;
    });
  });
  it('gives no text to copy when the last check or the update says no', async () => {
    let calls = 0;
    const switches = () => ((calls += 1) > 1 ? ['SOCIAL_FREEZE is on'] : []);
    await day(async (url, clock) => {
      expect(JSON.parse((await post(url, '/go', { card: id() })).text)).toEqual({ ok: false, reasons: ['SOCIAL_FREEZE is on'] });
      expect(names()).toEqual(['started', 'offered']);
      clock.ms += 24 * HOUR;
    }, { world: { switches } });
  });
  it('does not copy from stories that could not be brought up to date', async () => {
    await day(async (url, clock) => {
      expect(JSON.parse((await post(url, '/go', { card: id() })).text)).toEqual({ ok: false, reasons: ['too old'] });
      clock.ms += 24 * HOUR;
    }, { refresh: () => { throw new Error('too old'); } });
    expect(names()).toEqual(['started', 'offered', 'unanswered']);
  });
  it('without an answer it ends at night, notes "unanswered", and the next page asks', async () => {
    expect(await day(async (_url, clock) => { clock.ms = Date.parse('2026-12-17T05:30:00Z'); await new Promise((ok) => { setTimeout(ok, 40); }); expect(names()).toEqual(['started', 'offered']); clock.ms += HOUR; })).toMatch(/end of the day/);
    expect(names()).toEqual(['started', 'offered', 'unanswered']);
    const first = id();
    await day(async (url, clock) => {
      expect((await ask(url)).text).toMatch(/What happened with these\?/);
      expect(JSON.parse((await post(url, '/answer', { card: first, answer: 'no' })).text).ok).toBe(true);
      expect(readLedger(dir).at(-1)).toMatchObject({ event: 'unused', postId: first });
      clock.ms += 24 * HOUR;
    }, { start: NOW + 24 * HOUR });
  });
  it('notes silence also when the PC was switched off', async () => {
    record(dir, offered('2026-12-15', 'open-porch', 'x'));
    await day(async (url) => { await post(url, '/answer', { card: id(), answer: 'no' }); });
    expect(names()).toEqual(['started', 'offered', 'unanswered', 'offered', 'unused']);
  });
  it('opens no second page for one card, whatever happened to the first', async () => {
    await day(async (_url, clock) => { clock.ms += 24 * HOUR; });
    expect(readdirSync(cardsDir(dir))).toContain(`${DAY}.opened`);
    expect(await day(async () => {})).toMatch(/has its answer/);
    const other = path.join(mkdtempSync(path.join(tmpdir(), 'group-day-')), 'data');
    dir = other;
    startLedger(dir, AT);
    await day(async (url) => { writeFileSync(path.join(other, 'seen'), url); await post(url, '/answer', { card: id(), answer: 'no' }); });
    expect(await day(async () => {})).toMatch(/has its answer/);
    expect(shown).toHaveLength(2);
  });
  it('after a restart with the card still open, the page stays closed', async () => {
    const stopped = day(async (_url, clock) => { expect(await day(async () => {})).toMatch(/was opened before/); clock.ms += 24 * HOUR; });
    await stopped;
    expect(shown).toHaveLength(1);
  });
  it('shows nothing when nothing is due, or too late in the day', async () => {
    expect(await day(async () => {}, { world: { switches: () => ['off'] } })).toMatch(/no card: NO POST: - off/);
    expect(await day(async () => {}, { now: () => Date.parse('2026-12-17T03:30:00Z') })).toMatch(/too late/);
    expect(shown).toEqual([]);
    expect(names()).toEqual(['started']);
  });
  it('waits while the screen is taken, and makes no card before it is free', async () => {
    let looks = 0;
    const waited: string[][] = [];
    await day(async (url) => { await post(url, '/answer', { card: id(), answer: 'no' }); }, { busy: () => (looks += 1) < 3, wait: async () => { waited.push(names()); } });
    expect(waited).toEqual([['started'], ['started']]);
    for (const [state, busy] of [['2\r\n', true], ['3', true], ['1', true], ['5', false], ['', false]] as const) expect(isBusy(() => state)).toBe(busy);
    expect(isBusy(() => { throw new Error('no answer'); })).toBe(false);
  });
});
