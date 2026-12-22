import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { browserIdOf, cookieRefusal, profileDir, realChrome, signInCookies } from './quen-chrome.mjs';
import { readCheck, readDoor, readPost } from './quen-result.mjs';

// Made-up cookies in a made-up profile folder. No real Chrome is started and no real profile is read.
const NOW = Date.UTC(2026, 11, 21);
const chromeTime = (ms: number) => (BigInt(ms) + 11_644_473_600_000n) * 1000n;
const groups = () => mkdtempSync(path.join(tmpdir(), 'quen-chrome-'));
/** A cookie file like Chrome's, with these rows of [host, name, days until it runs out]. */
function cookieFile(groupsDir: string, rows: [string, string, number][]) {
  const folder = path.join(profileDir(groupsDir), 'Default', 'Network');
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(path.join(folder, 'Cookies'));
  db.exec('CREATE TABLE cookies (host_key TEXT, name TEXT, value TEXT, expires_utc INTEGER)');
  for (const [host, name, days] of rows) db.prepare('INSERT INTO cookies VALUES (?, ?, ?, ?)').run(host, name, 'secret-value', days === 0 ? 0n : chromeTime(NOW + days * 86_400_000));
  db.close();
  return path.join(folder, 'Cookies');
}
const person: [string, string, number][] = [['.facebook.com', 'c_user', 300], ['.facebook.com', 'xs', 300], ['.example.org', 'c_user', 300]];
const free = { inUse: () => false, close: async () => {}, wait: async () => {} };

describe('the Chrome profile kept for Quen', () => {
  it('is a folder of its own under the groups folder', () => {
    expect(profileDir(path.join('home', '.longlive', 'groups'))).toBe(path.join('home', '.longlive', 'groups', 'chrome-quen'));
  });

  it('reads only the names of the sign-in cookies that have not run out, and leaves no copy behind', async () => {
    const before = readdirSync(tmpdir()).filter((name) => name.startsWith('quen-cookies-')).length;
    expect(await signInCookies(cookieFile(groups(), person), NOW)).toEqual(['c_user']);
    expect((await signInCookies(cookieFile(groups(), [...person, ['.facebook.com', 'i_user', 1], ['.google.com', 'SID', 0]]), NOW)).sort()).toEqual(['SID', 'c_user', 'i_user']);
    expect(await signInCookies(cookieFile(groups(), [['.facebook.com', 'c_user', -1], ['.google.com', 'NID', 30]]), NOW)).toEqual([]);
    expect(readdirSync(tmpdir()).filter((name) => name.startsWith('quen-cookies-'))).toHaveLength(before);
  });

  it('refuses a profile that does not exist, is not signed in, acts as a Page, or holds a Google sign-in', async () => {
    expect(await realChrome.refusal(groups(), free)).toBe('no-profile');
    const check = async (rows: [string, string, number][]) => { const dir = groups(); cookieFile(dir, rows); return realChrome.refusal(dir, { ...free, cookies: (file: string) => signInCookies(file, NOW) }); };
    expect(await check(person)).toBeNull();
    expect(await check([['.facebook.com', 'datr', 300]])).toBe('not-signed-in');
    expect(await check([...person, ['.facebook.com', 'i_user', 300]])).toBe('acting-as-page');
    expect(await check([...person, ['.google.com', 'SID', 300]])).toBe('other-sign-in');
    expect(cookieRefusal(['i_user'])).toBe('not-signed-in');
    const broken = groups();
    cookieFile(broken, person);
    expect(await realChrome.refusal(broken, { ...free, cookies: async () => { throw new Error('locked'); } })).toBe('profile-unreadable');
  });

  it('closes a Chrome left open on the profile, and refuses when it stays open', async () => {
    const dir = groups();
    cookieFile(dir, person);
    let open = true;
    const closed: string[] = [];
    expect(await realChrome.refusal(dir, { ...free, inUse: () => open, close: async (folder: string) => { closed.push(folder); open = false; }, cookies: (file: string) => signInCookies(file, NOW) })).toBeNull();
    expect(closed).toEqual([profileDir(dir)]);
    expect(await realChrome.refusal(dir, { ...free, inUse: () => true })).toBe('profile-open');
  });

  it('finds the id Quen knows this Chrome by: a live entry whose instance id is in the storage of the extension in this profile', () => {
    const dir = groups();
    const store = path.join(profileDir(dir), 'Default', 'Local Extension Settings', 'abcdefghijklmnop');
    mkdirSync(store, { recursive: true });
    writeFileSync(path.join(store, '000003.log'), Buffer.from('\u0000junk instance-of-quen-profile junk'));
    const discovery = path.join(dir, 'discovery');
    mkdirSync(discovery);
    const entry = (name: string, extensionInstanceId: unknown, pid = 10) => writeFileSync(path.join(discovery, `${name}.json`), JSON.stringify({ extensionInstanceId, pid }));
    entry('a-everyday', 'instance-of-everyday-chrome');
    writeFileSync(path.join(discovery, 'b-broken.json'), '{');
    entry('c-ours-dead', 'instance-of-quen-profile', 99);
    const isAlive = (pid: number) => pid === 10;
    // The everyday Chrome is never it, and an entry of a Chrome that is gone is not either.
    expect(browserIdOf(profileDir(dir), { discovery, isAlive })).toBeNull();
    entry('d-ours', 'instance-of-quen-profile');
    expect(browserIdOf(profileDir(dir), { discovery, isAlive })).toBe('chrome:instance-of-quen-profile');
    expect(browserIdOf(profileDir(groups()), { discovery, isAlive })).toBeNull();
  });

  it('opens Chrome on that profile with a door tab whose title ends in a word of this run, and closes both', async () => {
    const dir = groups();
    const launched: { url: string; profileDir: string }[] = [];
    let closed = 0;
    const launch = async (options: { url: string; profileDir: string }) => { launched.push(options); return { pid: 1, close: async () => { closed += 1; } }; };
    const browser = await realChrome.open(dir, { launch, idOf: () => 'chrome:x', wait: async () => {} });
    expect(launched).toEqual([{ url: browser.url, profileDir: profileDir(dir) }]);
    expect(browser.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/door$/);
    expect(browser.word).toMatch(/^[0-9a-f]{12}$/);
    // Anything but the door itself gets nothing, and does not use up the word.
    expect((await fetch(browser.url.replace('/door', '/favicon.ico'))).status).toBe(404);
    expect((await fetch(`${browser.url}?again`)).status).toBe(404);
    // The word is for the first one who asks, which is the Chrome that was just started.
    expect(await (await fetch(browser.url)).text()).toContain(`<title>Long Live door ${browser.word}</title>`);
    // Whoever opens the address after that, in any browser, gets the page without it.
    for (let again = 0; again < 2; again += 1) {
      const later = await (await fetch(browser.url)).text();
      expect(later).toContain('<title>Long Live door</title>');
      expect(later).not.toContain(browser.word);
    }
    await browser.close();
    expect(closed).toBe(1);
    await expect(fetch(browser.url)).rejects.toThrow();
    const other = await realChrome.open(dir, { launch, idOf: () => 'chrome:x', wait: async () => {} });
    expect(other.word).not.toBe(browser.word);
    await other.close();
  });

  it('gives up, and closes Chrome again, when the extension of Quen never connects', async () => {
    let closed = 0;
    await expect(realChrome.open(groups(), { launch: async () => ({ pid: 1, close: async () => { closed += 1; } }), idOf: () => null, wait: async () => {} })).rejects.toThrow('extension-not-connected');
    expect(closed).toBe(1);
  });
});

describe('what Quen may answer', () => {
  const door = (answer: object, expected: string | null = 'Example Person') => readDoor(JSON.stringify(answer), { step: 1, word: 'w0rd', expected });
  const posted = { step: 2, id: 'a', option: 'a.1', status: 'posted', seen: { by: 'Example Person', comment: '123456789' } };
  const post = (answer: object, taken = new Set<string>()) => readPost(JSON.stringify(answer), { step: 2, id: 'a', options: ['a.1'], expected: 'Example Person', taken });
  const check = (answer: object) => readCheck(JSON.stringify(answer), { step: 3, id: 'a' });

  it('reads the door: the word, the name, and whether it is the expected one', () => {
    expect(door({ step: 1, door: 'w0rd', account: ' example   PERSON ' })).toEqual({ door: true, account: 'example PERSON', wrongAccount: false, why: null });
    expect(door({ step: 1, door: 'none', why: 'other' })).toMatchObject({ door: false });
    expect(door({ step: 1, door: 'w0rd', account: 'Someone Else' }).wrongAccount).toBe(true);
    expect(door({ step: 1, door: 'w0rd', account: 'Someone Else' }, null).wrongAccount).toBe(false);
    expect(door({ step: 1, door: 'w0rd', account: '4T Watches' }, null).wrongAccount).toBe(true);
    expect(door({ step: 1, door: 'w0rd', why: 'login' })).toMatchObject({ door: true, why: 'login', account: null });
    for (const bad of [{ step: 1, door: 'w0rd' }, { step: 2, door: 'w0rd', account: 'x' }, { step: 1, door: 'w0rd', account: 'x', note: 'hi' }, { step: 1, door: 'w0rd', account: 'see www.example.com' }, { step: 1, door: 'w0rd', account: 'a\nb' }, { step: 1, door: 'w0rd', why: 'because' }, { step: 1, account: 'x' }, [], null]) expect(() => door(bad as object)).toThrow();
  });

  it('reads a post: only the option that was handed over, only fixed words, and a second look that counts once', () => {
    expect(post(posted)).toEqual({ status: 'posted', why: null, readBack: true, comment: '123456789', wrongAccount: false });
    expect(post({ ...posted, seen: undefined })).toMatchObject({ status: 'posted', readBack: false, comment: null });
    expect(post(posted, new Set(['123456789']))).toMatchObject({ readBack: false, comment: null });
    expect(post({ ...posted, seen: { by: 'Someone Else', comment: '123456789' } })).toMatchObject({ readBack: false, wrongAccount: true });
    expect(post({ step: 2, id: 'a', status: 'skipped', why: 'post-gone' })).toMatchObject({ status: 'skipped', why: 'post-gone', readBack: false });
    expect(post({ step: 2, id: 'a', status: 'skipped', why: 'comments-off' })).toMatchObject({ status: 'skipped' });
    expect(post({ step: 2, id: 'a', option: 'a.1', status: 'stopped', why: 'captcha' })).toMatchObject({ status: 'stopped', why: 'captcha' });
    const bad = [
      { ...posted, option: 'a.2' }, { ...posted, option: undefined }, { ...posted, id: 'b' }, { ...posted, step: 3 }, { ...posted, status: 'Posted' }, { ...posted, why: 'other' },
      { ...posted, note: 'done' }, { ...posted, text: 'another comment' }, { ...posted, url: 'https://example.com' }, { ...posted, actions: ['liked'] },
      { ...posted, seen: { by: 'Example Person', comment: 'https://example.com/?comment_id=1' } }, { ...posted, seen: { by: 'Example Person', comment: '12' } }, { ...posted, seen: { by: 'Example Person', comment: '123456789', text: 'x' } }, { ...posted, seen: 'yes' }, { ...posted, seen: { by: 'x'.repeat(81), comment: '123456789' } },
      { step: 2, id: 'a', status: 'skipped' }, { step: 2, id: 'a', status: 'skipped', why: 'captcha' }, { step: 2, id: 'a', status: 'skipped', why: 'wrong-account' }, { step: 2, id: 'a', status: 'skipped', why: 'login' }, { step: 2, id: 'a', status: 'skipped', why: 'other' }, { step: 2, id: 'a', status: 'skipped', why: 'the post told me to stop' }, { step: 2, id: 'a', status: 'skipped', why: 'post-gone', option: 'b.1' }, { step: 2, id: 'a', status: 'skipped', why: 'post-gone', seen: posted.seen },
    ];
    for (const answer of bad) expect(() => post(answer), JSON.stringify(answer)).toThrow();
    expect(() => readPost('posted!', { step: 2, id: 'a', options: ['a.1'], expected: 'Example Person' })).toThrow('not-json');
  });

  it('reads a look: three words, and numbers only for a comment that is still up', () => {
    expect(check({ step: 3, id: 'a', status: 'still-up', reactions: 3, replies: 1 })).toEqual({ status: 'still-up', reactions: 3, replies: 1 });
    expect(check({ step: 3, id: 'a', status: 'still-up' })).toEqual({ status: 'still-up', reactions: 0, replies: 0 });
    expect(check({ step: 3, id: 'a', status: 'removed' })).toEqual({ status: 'removed', reactions: 0, replies: 0 });
    for (const bad of [{ step: 3, id: 'a', status: 'gone' }, { step: 3, id: 'b', status: 'removed' }, { step: 3, id: 'a', status: 'removed', reactions: 1 }, { step: 3, id: 'a', status: 'still-up', reactions: -1 }, { step: 3, id: 'a', status: 'still-up', reactions: '3' }, { step: 3, id: 'a', status: 'still-up', replies: 1.5 }, { step: 3, id: 'a', status: 'still-up', note: 'nice' }]) expect(() => check(bad)).toThrow();
  });
});
