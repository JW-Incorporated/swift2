import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { daily, isBusy } from './daily.mjs';
import { type Loose, archive, DAY, example, group, NOW, offered, question, timeline } from './fixtures.test-helper';
import { readLedger, record, startLedger, usedPosts } from './ledger.mjs';
import { livePage, openedPath } from './opened.mjs';
import { openHealth } from './health.mjs';
import { esc } from './page.mjs';
import { storiesAway } from './seed-away.mjs';
import { OFF, switchReasons, UNREAD } from './switches.mjs';

const HOUR = 3_600_000;
const AT = new Date(NOW).toISOString();

describe('the day', () => {
  let dir: string;
  let home: string;
  let logged: string[];
  let shown: string[];
  beforeEach(() => { dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-day-')), 'data'); home = path.dirname(dir); shown = []; logged = []; startLedger(dir, AT); });
  const names = () => readLedger(dir).map(({ event }: Loose) => event);
  const ask = (url: string, { method = 'GET', headers = {}, body = '' }: Loose = {}) => new Promise<Loose>((done, fail) => {
    const req = request(url, { method, headers }, (res) => { let text = ''; res.on('data', (part) => { text += part; }); res.on('end', () => done({ status: res.statusCode, headers: res.headers, text })); });
    req.on('error', fail);
    req.end(body);
  });
  const post = (url: string, where: string, body: object, headers: object = {}) => ask(url + where, { method: 'POST', headers: { origin: new URL(url).origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const say = async (url: string, where: string, body: object) => JSON.parse((await post(url, where, body)).text);
  /** The page reports that it is on the screen. */
  const look = (url: string) => say(url, '/seen', { card: id() });
  /** Runs a day and hands the address of the page to `visit`. */
  const day = (visit: (url: string, clock: Loose) => Promise<void>, extra: Loose = {}) => {
    const clock = { ms: extra.start ?? NOW };
    let visited: Promise<unknown> = Promise.resolve();
    const done = daily({
      home, log: (line: string) => logged.push(line), protect: () => {}, env: { GROUP_POSTS_DIR: dir }, now: () => clock.ms, busy: () => false, refresh: () => {},
      open: (url: string) => { shown.push(url); visited = visit(url, clock).catch((error) => { clock.ms += 48 * HOUR; return error; }); },
      serve: { graceMs: 0, tickMs: 5 }, ...extra,
      world: { switches: () => [], stories: async () => archive(), groups: [group(), example('saturday-club')], pieces: [timeline(), question()], ...extra.world },
    } as Loose);
    // What went wrong in the visit counts first, also when the day itself is meant to fail.
    return done.finally(async () => { const error = await visited; if (error) throw new Error('the visit failed', { cause: error }); });
  };
  const id = () => readLedger(dir).findLast(({ event }: Loose) => event === 'offered')!.postId;

  it('shows the card, checks before the copy, takes the answer and ends', async () => {
    const word = await day(async (url) => {
      expect(new URL(url).hostname).toBe('127.0.0.1');
      const page = await ask(url);
      expect(page.status).toBe(200);
      expect(page.headers['content-security-policy']).toMatch(/default-src 'none'/);
      expect(page.text).toContain(esc(group().name));
      expect(await look(url)).toEqual({ ok: true });
      expect(await look(url)).toEqual({ ok: true });
      expect(JSON.parse((await post(url, '/go', { card: id() })).text)).toEqual({ ok: true, reasons: [] });
      expect(names()).toEqual(['started', 'offered', 'seen', 'pressing']);
      expect((await ask(url)).text).toMatch(/data-ready="yes"/);
      expect(JSON.parse((await post(url, '/answer', { card: id(), answer: 'posted' })).text).ok).toBe(true);
    });
    expect(word).toMatch(/closed: answered/);
    await expect(ask(shown[0])).rejects.toThrow();
    expect(names()).toEqual(['started', 'offered', 'seen', 'pressing', 'posted']);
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
    let calls = 0;
    await day(async (url, clock) => {
      await look(url);
      expect(JSON.parse((await post(url, '/go', { card: id() })).text)).toEqual({ ok: false, reasons: ['too old'] });
      clock.ms += 24 * HOUR;
    }, { refresh: () => { if ((calls += 1) > 1) throw new Error('too old'); } });
    expect(names()).toEqual(['started', 'offered', 'seen', 'unanswered']);
  });
  it('without an answer it ends at night, notes "unanswered", and the next page asks', async () => {
    expect(await day(async (url, clock) => { await look(url); clock.ms = Date.parse('2026-12-17T05:30:00Z'); await new Promise((ok) => { setTimeout(ok, 40); }); expect(names()).toEqual(['started', 'offered', 'seen']); clock.ms += HOUR; })).toMatch(/end of the day/);
    expect(names()).toEqual(['started', 'offered', 'seen', 'unanswered']);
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
  it('gives a card back that nobody ever saw', async () => {
    await day(async (_url, clock) => { clock.ms += 24 * HOUR; });
    expect(names()).toEqual(['started', 'offered', 'unseen']);
    expect(usedPosts(readLedger(dir))).toHaveLength(0);
    expect(() => record(dir, { event: 'seen', at: AT, postId: id() })).toThrow(/given back/);
    await day(async (url) => { expect((await ask(url)).text).not.toMatch(/What happened with these/); await post(url, '/answer', { card: id(), answer: 'no' }); }, { start: NOW + 24 * HOUR });
    expect(shown).toHaveLength(2);
  });
  it('a card that was seen or copied is never given back', () => {
    const card = offered(DAY, 'open-porch', 'x');
    record(dir, card);
    record(dir, { event: 'seen', at: AT, postId: card.postId });
    expect(() => record(dir, { event: 'unseen', at: AT, postId: card.postId })).toThrow(/somebody saw it/);
  });
  it('a later start opens the live page again, and a new one when its process is gone', async () => {
    await day(async (url, clock) => {
      expect(await day(async () => {})).toMatch(/opened again/);
      expect(shown).toEqual([url, url]);
      const mark = JSON.parse(readFileSync(openedPath(home), 'utf8'));
      expect(mark).toEqual({ postId: id(), url });
      // As after a restart: the mark is there, and nobody listens at its address.
      writeFileSync(openedPath(home), JSON.stringify({ ...mark, url: 'http://127.0.0.1:9/gone' }));
      await day(async (second) => { expect(second).not.toBe(url); await post(second, '/answer', { card: id(), answer: 'posted' }); });
      clock.ms += 24 * HOUR;
    });
    expect(shown).toHaveLength(3);
    expect(names()).toEqual(['started', 'offered', 'posted']);
  });
  it('three starts at once make one card and one page, and no false trouble', async () => {
    const visit = async (url: string) => { await new Promise((ok) => { setTimeout(ok, 1_000); }); await post(url, '/answer', { card: id(), answer: 'no' }); };
    const words = await Promise.all([day(visit), day(visit), day(visit)]);
    expect(words.filter((word) => word === 'another start shows the card of today')).toHaveLength(2);
    expect(shown).toHaveLength(1);
    expect(names()).toEqual(['started', 'offered', 'unused']);
    expect(openHealth(home, () => NOW).notice).toBeNull();
  });
  it('takes no other page for the one of this card', async () => {
    await day(async (url, clock) => {
      expect(await livePage(home, id())).toBe(url);
      expect(await livePage(home, 'another')).toBeNull();
      // The port may belong to another program by now, or to the page of another card.
      writeFileSync(openedPath(home), JSON.stringify({ postId: 'another', url }));
      expect(await livePage(home, 'another')).toBeNull();
      writeFileSync(openedPath(home), JSON.stringify({ postId: 'another', url: 'http://example.com/' }));
      expect(await livePage(home, 'another')).toBeNull();
      clock.ms += 24 * HOUR;
    });
  });
  it('is shown by a later start when the browser did not open, or the mark could not be closed to others', async () => {
    await expect(day(async () => {}, { open: () => { throw new Error('no browser'); } })).rejects.toThrow(/no browser/);
    // The second failure in a row is shown, so this one has a page.
    await expect(day(async (_url, clock) => { clock.ms += 2 * HOUR; }, { protect: () => { throw new Error('no icacls'); } })).rejects.toThrow(/no icacls/);
    shown = [];
    await day(async (url) => { await post(url, '/answer', { card: id(), answer: 'no' }); });
    expect(shown).toHaveLength(1);
  });
  it('asks once more before "Not today" frees a card that was copied', async () => {
    await day(async (url) => {
      const no = { card: id(), answer: 'no' };
      await look(url);
      await say(url, '/go', { card: id() });
      expect(await say(url, '/answer', no)).toMatchObject({ ok: false, ask: 'You copied it. Did you really not post it?' });
      expect(await say(url, '/answer', { ...no, sure: 'yes' })).toMatchObject({ ok: false });
      expect(names().at(-1)).toBe('pressing');
      expect((await say(url, '/answer', { ...no, sure: true })).ok).toBe(true);
    });
    expect(names()).toEqual(['started', 'offered', 'seen', 'pressing', 'unused']);
  });
  it('the shortcut always shows something', async () => {
    const asked = async (extra: Loose, words: RegExp) => {
      const before = shown.length;
      await day(async (url, clock) => { expect((await ask(url)).text).toMatch(words); clock.ms += 2 * HOUR; }, { asked: true, busy: () => true, ...extra });
      expect(shown).toHaveLength(before + 1);
    };
    await asked({ world: { switches: () => [OFF] } }, /switched off/);
    await asked({ world: { pieces: [] } }, /Nothing to post today/);
    await asked({ start: Date.parse('2026-12-17T03:30:00Z') }, /Too late/);
    await day(async (url) => { await post(url, '/answer', { card: id(), answer: 'no' }); });
    await asked({}, /kept for another day/);
    record(dir, { event: 'warning', at: AT, groupId: 'open-porch', note: 'x' });
    await asked({ start: NOW + 24 * HOUR }, /paused/);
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

  describe('when it breaks', () => {
    const broken = { refresh: () => { throw new Error('the copy could not be updated, and it is older than two days'); } };
    const off = { world: { switches: () => [OFF] } };
    it('notes the first failure, shows the second, and says it only until somebody has seen it', async () => {
      await expect(day(async () => {}, broken)).rejects.toThrow(/could not be updated/);
      expect(shown).toHaveLength(0);
      await expect(day(async (url, clock) => {
        const { text } = await ask(url);
        expect(text).toMatch(/have a problem/);
        expect(text).toMatch(/Wednesday, December 16 did not work. The stories could not be brought up to date/);
        expect(await say(url, '/seen', { card: null })).toEqual({ ok: true });
        clock.ms += 2 * HOUR;
      }, broken)).rejects.toThrow();
      expect(shown).toHaveLength(1);
      expect(await day(async () => {}, off)).toMatch(/no card/);
      expect(shown).toHaveLength(1);
    });
    it('says it on the next page when the next start works', async () => {
      await expect(day(async () => {}, broken)).rejects.toThrow();
      await day(async (url) => { expect((await ask(url)).text).toMatch(/It works again now.*did not work/s); await look(url); await post(url, '/answer', { card: id(), answer: 'no' }); });
      await day(async () => {}, off);
      expect(shown).toHaveLength(1);
    });
    it('keeps saying it while nobody has seen the page', async () => {
      await expect(day(async () => {}, broken)).rejects.toThrow();
      const visit = async (url: string, clock: Loose) => { expect((await ask(url)).text).toMatch(/did not work/); clock.ms += 2 * HOUR; };
      await day(visit, off);
      await day(visit, off);
      expect(shown).toHaveLength(2);
    });
    it('says it when nothing has worked for more than two days', async () => {
      await day(async () => {}, off);
      await day(async () => {}, { ...off, start: NOW + 48 * HOUR });
      expect(shown).toHaveLength(0);
      await day(async (url, clock) => { expect((await ask(url)).text).toMatch(/has not worked since Friday, December 18/); await say(url, '/seen', { card: null }); clock.ms += 2 * HOUR; }, { ...off, start: NOW + 97 * HOUR });
      expect(shown).toHaveLength(1);
    });
    it('says it when a group was due on five days and no text could be made', async () => {
      const dry = { world: { stories: async () => new Map() } };
      const start = (days: number, extra: Loose = dry, visit = async () => {}) => day(visit as Loose, { ...extra, start: NOW + days * 24 * HOUR });
      for (const days of [0, 0, 1, 2, 3]) expect(await start(days)).toMatch(/a group is due, but no piece could be built/);
      // A day without a group that is due, or with the switch off, neither counts nor starts again.
      await start(4, { world: { groups: [group({ state: 'paused' })] } });
      await start(4, off);
      expect(shown).toHaveLength(0);
      await day(async (url, clock) => { expect((await ask(url)).text).toMatch(/none of our texts could be made/); await say(url, '/seen', { card: null }); clock.ms += 2 * HOUR; }, { ...dry, start: NOW + 5 * 24 * HOUR });
      expect(shown).toHaveLength(1);
      // Being told starts the count again, and so does a card.
      for (const days of [6, 7, 8, 9, 10, 11]) await (days === 10 ? day(async (url) => { await post(url, '/answer', { card: id(), answer: 'no' }); }, { start: NOW + 240 * HOUR }) : start(days));
      expect(shown).toHaveLength(2);
    });
    it('a group that gets no card at all does not count as due', async () => {
      for (let days = 0; days < 7; days += 1) await day(async () => {}, { world: { groups: [example('no-machines')] }, start: NOW + days * 24 * HOUR });
      expect(shown).toHaveLength(0);
    });
    it('the page about a problem shows the names of the groups', async () => {
      record(dir, offered('2026-12-15', 'open-porch', 'x'));
      const visit = async (url: string, clock: Loose) => { const { text } = await ask(url); expect(text).toContain(`Tuesday, December 15, ${esc(group().name)}`); expect(text).not.toContain(', open-porch'); clock.ms += 2 * HOUR; };
      await expect(day(visit, { ...broken, asked: true })).rejects.toThrow(/could not be updated/);
    });
    it('a broken sign-in to GitHub reads as that, also with a ledger that cannot be read', async () => {
      const login = () => { throw Object.assign(new Error('Command failed'), { stderr: 'To get started with GitHub CLI, please run:  gh auth login' }); };
      expect(switchReasons(login)).toEqual([UNREAD.login]);
      expect(switchReasons(() => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); })).toEqual([UNREAD.missing]);
      expect(switchReasons(() => { throw new Error('connect ETIMEDOUT'); })).toEqual([UNREAD.unreachable]);
      const visit = (words: RegExp) => async (url: string, clock: Loose) => { const { text } = await ask(url); expect(text).toMatch(words); expect(text).not.toMatch(/switched off</); clock.ms += 2 * HOUR; };
      await expect(day(visit(/no longer signed in to GitHub/), { asked: true, world: { switches: () => switchReasons(login) } })).rejects.toThrow(/sign-in/);
      writeFileSync(path.join(dir, 'ledger.head'), 'x');
      await expect(day(visit(/shorter or longer/), { asked: true })).rejects.toThrow(/shorter or longer/);
    });
    it('writes the errors of the page into the log, without its address', async () => {
      await day(async (url) => {
        expect((await ask(url + '/answer', { method: 'POST', headers: { origin: new URL(url).origin, 'content-type': 'application/json' }, body: '{' })).status).toBe(500);
        expect(logged.join()).toMatch(/the page failed at \/answer: /);
        expect(logged.join()).not.toContain(new URL(url).pathname);
        await post(url, '/answer', { card: id(), answer: 'no' });
      });
    });
    it('shows no card when the stories cannot be read safely', async () => {
      const seed = path.join(home, 'seed');
      for (const folder of ['content', 'videos']) mkdirSync(path.join(seed, folder), { recursive: true });
      writeFileSync(path.join(seed, 'content', 'a.mjs'), "import fs from 'node:fs'; export default { items: [{ title: 'x' }] };");
      writeFileSync(path.join(seed, 'story-ledger.mjs'), 'export default { aliases: {}, gone: {} };');
      await expect(day(async () => {}, { world: { stories: () => storiesAway(seed) } })).rejects.toThrow(/may not import "node:fs"/);
      expect(shown).toHaveLength(0);
      expect(names()).toEqual(['started']);
    });
  });
});
