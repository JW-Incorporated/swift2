import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stampPath, updateCheckout } from './checkout.mjs';
import { type Loose, DAY, group, NOW, offered } from './fixtures.test-helper';
import { usedPosts } from './ledger.mjs';
import { noteOpened, openedPath } from './opened.mjs';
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
    expect(usedPosts([card, say('unseen')])).toHaveLength(0);
    expect(usedPosts([card, say('unseen'), say('posted')])).toHaveLength(1);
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
  const page = (state = 'open', extra: object = {}) => pageHtml({ today: { post: { ...offered(DAY, 'open-porch', 'x'), text: nasty, why: '' }, state }, group: group({ name: nasty, rules: [nasty], ...extra }), day: DAY, notice: nasty, older: [{ offer: offered('2026-12-15', nasty, 'y'), state: 'open' }], name: (id: string) => id, nonce: 'n' } as Loose);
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
  it('asks to look at the group before the copy', () => {
    const heads = [...page().matchAll(/<h2>(\d\. [^<]*)/g)].map(([, head]) => head);
    expect(heads).toEqual(['1. Open the group and look', '2. Copy the text', '3. Paste it in the group and post', '4. Tell us what happened']);
    expect(page()).toMatch(/id="group" href="https:/);
    // It shows up when the page has reported that it was seen.
    expect(page()).toMatch(/<pre id="text" hidden>/);
  });
  it('names the group and the day on every button of an older card', () => {
    const older = page().split('What happened with these?')[1].split('<script')[0];
    const named = [...older.matchAll(/<(?:button|summary)[^>]*>/g)].map(([tag]) => tag);
    expect(named).toHaveLength(5);
    for (const tag of named) expect(tag).toContain(`: ${esc(nasty)}, Tuesday, December 15"`);
  });
  it('says first what the matter is today, and then what was wrong before', () => {
    const html = pageHtml({ today: { post: null, none: 'off' }, day: DAY, older: [], name: String, notice: 'old trouble', nonce: 'n' } as Loose);
    expect(html.indexOf('There was a problem')).toBeGreaterThan(html.indexOf('Nothing has to be posted'));
  });
  it('says in plain words why there is no card', () => {
    const none = (why: string) => pageHtml({ today: { post: null, none: why }, day: DAY, older: [], name: String, nonce: 'n' } as Loose);
    for (const [why, words] of [['none', /You do not have to do anything/], ['dry', /Please tell Claude/], ['off', /switched off/], ['stopped', /paused/], ['late', /Too late/], ['trouble', /Tell Claude/]] as const) expect(none(why)).toMatch(words);
  });
  it.runIf(process.platform === 'win32')('keeps the address of the page to this user', () => {
    const home = mkdtempSync(path.join(tmpdir(), 'group-page-'));
    noteOpened(home, { postId: 'x', url: 'http://127.0.0.1:1/secret' });
    const rights = execFileSync('icacls.exe', [openedPath(home)], { encoding: 'utf8' }).match(/:\([^\r\n]*/g);
    expect(rights).toEqual([':(F)']);
    expect(readFileSync(openedPath(home), 'utf8')).toContain('secret');
  });
});
