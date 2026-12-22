import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { record } from '../ledger.mjs';
import { OFF } from '../switches.mjs';
import { exampleList, type Loose } from '../fixtures.test-helper';
import { home, model, NOW, post, writer } from './fixtures.test-helper';
// @ts-expect-error — plain .mjs module, no type declarations
import { groupsBlock, weekWindowFor } from '../../learning/collect.mjs';
import { COUNT_KEYS, countPath, countsOnly, dayCounts, pushCounts } from './counts.mjs';
import { makeDay } from './make.mjs';
import { countDay, discordHook, phoneDay, POSTED, probe, readHook, saveCards, SKIPPED } from './phone.mjs';

const DAY = '2026-12-16';
const HOOK = 'https://discord.com/api/webhooks/123456789012345678/secret-part';
const counts = { date: DAY, offered: 3, pressed: 1, removals: 0, warnings: 0 };

/** A webhook as far as the tests know it: ids in order, and the marks a test puts on them. */
function fakeHook() {
  const sent: string[] = [];
  const marks = new Map<string, string[]>();
  return { sent, marks, hook: { send: async (text: string) => { sent.push(text); return String(sent.length); }, marks: async (id: string) => marks.get(id) ?? [], wait: async () => {} } };
}
/** gh as far as the tests know it: nothing on main yet, no pull request open, unless a test says so. */
function fakeGh(onMain = false, { open = [] as Loose[], fails = (() => false) as (args: string[]) => boolean } = {}) {
  const calls: string[][] = [];
  const gh = async (args: string[]) => {
    calls.push(args);
    if (fails(args)) throw Object.assign(new Error('gh failed'), { stderr: 'HTTP 502' });
    if (args[1]?.endsWith('?ref=main')) { if (onMain) return 'sha\n'; throw Object.assign(new Error('gh api failed'), { stderr: 'gh: Not Found (HTTP 404)' }); }
    if (args[0] === 'pr' && args[1] === 'list') return JSON.stringify(open.map(({ headRefName, url }) => ({ headRefName, url })));
    if (args[0] === 'pr' && args[1] === 'view') return `${open.find(({ url }) => url === args[2]).files.join('\n')}\n`;
    if (args[1]?.endsWith('/git/ref/heads/main')) return 'abc123\n';
    if (args[0] === 'pr' && args[1] === 'create') return 'https://github.com/JW-Incorporated/swift2/pull/1\n';
    return '';
  };
  return { gh, calls };
}
const putContents = (calls: string[][]) => calls.filter((args) => args.includes('PUT')).map((args) => ({ path: args[3], text: Buffer.from(args.find((arg) => arg.startsWith('content='))!.slice(8), 'base64').toString('utf8') }));

describe('the count file', () => {
  it('has exactly the shape the Thursday collect step reads', () => {
    expect(Object.keys(countsOnly(counts))).toEqual(COUNT_KEYS);
    expect(countPath(DAY)).toBe('social/metrics/groups/2026-12-16.json');
    const w = weekWindowFor(Date.parse('2026-12-17T14:07:00Z'));
    expect(groupsBlock([countsOnly(counts), countsOnly({ ...counts, date: '2026-12-15', offered: 2 })], w)).toMatchObject({ offered: 5, pressed: 2, removals: 0, warnings: 0, days: 2, note: null });
  });
  it('carries what the comments were worth on the days that have it, as whole numbers only', () => {
    const worth = { confirmed: 2, stillUp: 2, reactions: 5, replies: 1 };
    expect(countsOnly({ ...counts, ...worth, by: 'Example Person' })).toEqual({ ...counts, ...worth });
    expect(Object.keys(countsOnly({ ...counts, confirmed: 0 }))).toEqual([...COUNT_KEYS, 'confirmed']);
    expect(dayCounts({ date: DAY, marks: ['posted'], events: [], value: { confirmed: 1, text: 'x' } })).toEqual({ date: DAY, offered: 1, pressed: 1, removals: 0, warnings: 0, confirmed: 1 });
    for (const bad of [{ confirmed: '2' }, { reactions: -1 }, { replies: 0.5 }, { stillUp: null }]) expect(() => countsOnly({ ...counts, ...bad }), JSON.stringify(bad)).toThrow();
    const w = weekWindowFor(Date.parse('2026-12-17T14:07:00Z'));
    expect(groupsBlock([countsOnly({ ...counts, ...worth }), countsOnly({ ...counts, date: '2026-12-15' })], w)).toMatchObject({ confirmed: 2, stillUp: 2, reactions: 5, replies: 1 });
    expect(groupsBlock([countsOnly(counts)], w)).toMatchObject({ confirmed: null, stillUp: null, reactions: null, replies: null });
  });
  it('lets no name, text or address through, and refuses what is not a count', () => {
    expect(countsOnly({ ...counts, groupName: 'Example Open Porch', text: 'a comment', url: 'https://www.facebook.com/x' })).toEqual(counts);
    for (const bad of [{ offered: '3' }, { offered: -1 }, { offered: 1.5 }, { pressed: 'Example Open Porch' }, { date: 'Example Open Porch' }, { date: '2026-12-16 Example' }]) expect(() => countsOnly({ ...counts, ...bad }), JSON.stringify(bad)).toThrow();
  });
  it('counts the marks and the removals and warnings of that day only', () => {
    const events = [{ event: 'removed', at: new Date(2026, 11, 16, 9).toISOString() }, { event: 'warning', at: new Date(2026, 11, 15, 9).toISOString() }];
    expect(dayCounts({ date: DAY, marks: ['posted', 'skipped', null], events })).toEqual({ date: DAY, offered: 3, pressed: 1, removals: 1, warnings: 0 });
  });
  it('reads as no data, never zero, for a week the PC sent nothing', () => {
    expect(groupsBlock([], weekWindowFor(Date.parse('2026-12-17T14:07:00Z')))).toMatchObject({ offered: null, pressed: null, removals: null, warnings: null, days: 0 });
  });
});

describe('to main', () => {
  it('opens one auto-merging pull request with the files that are not on main', async () => {
    const { gh, calls } = fakeGh();
    const result = await pushCounts([counts, { ...counts, date: '2026-12-17' }], { gh, stamp: 1 });
    expect(result).toMatchObject({ pr: 'https://github.com/JW-Incorporated/swift2/pull/1', armed: true });
    expect(putContents(calls).map(({ path: file }) => file)).toEqual(['repos/JW-Incorporated/swift2/contents/social/metrics/groups/2026-12-16.json', 'repos/JW-Incorporated/swift2/contents/social/metrics/groups/2026-12-17.json']);
    expect(calls.at(-1)).toEqual(['pr', 'merge', 'https://github.com/JW-Incorporated/swift2/pull/1', '--repo', 'JW-Incorporated/swift2', '--squash', '--auto', '--delete-branch']);
  });
  it('opens nothing when the files are there, and stops on any other error', async () => {
    const { gh, calls } = fakeGh(true);
    expect(await pushCounts([counts], { gh })).toEqual({ dates: [DAY], pr: null, armed: true });
    expect(calls).toHaveLength(1);
    await expect(pushCounts([counts], { gh: async () => { throw Object.assign(new Error('x'), { stderr: 'HTTP 502' }); } })).rejects.toThrow();
  });
});

describe('the phone', () => {
  const makeToday = (at: ReturnType<typeof home>) => makeDay({ groupsDir: at.groupsDir, page: at.page, now: () => NOW, ask: model().ask, claude: writer().claude, switches: () => [OFF], open: vi.fn() });
  const only = (groupId: string) => (groupId === 'open-porch' ? [post(1), post(2), post(3), post(4)] : []);

  it('sends each card once, counts the day two days later and lets no name or text reach the committed file', async () => {
    const at = home(only);
    expect(await makeToday(at)).toBe('3 posts on the page');
    const { hook, sent, marks } = fakeHook();
    const { gh, calls } = fakeGh();
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, hook, gh })).toBe('3 cards sent, 0 days counted, 0 sent to the repo');
    expect(sent).toHaveLength(9);
    const name = exampleList().groups.find(({ id }: Loose) => id === 'open-porch').name;
    expect(sent[0]).toContain(name);
    expect(sent[0]).toContain('https://www.facebook.com/groups/example-open-porch/posts/');
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 3_600_000, hook, gh })).toMatch(/^0 cards sent/);

    marks.set('1', [POSTED]);
    marks.set('4', [SKIPPED]);
    record(at.groupsDir, { event: 'removed', at: new Date(NOW + 3_600_000).toISOString(), groupId: 'open-porch' });
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 86_400_000, hook, gh })).toBe('0 cards sent, 0 days counted, 0 sent to the repo');
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, hook, gh })).toBe('0 cards sent, 1 days counted, 1 sent to the repo: https://github.com/JW-Incorporated/swift2/pull/1');
    const [file] = putContents(calls);
    expect(JSON.parse(file.text)).toEqual({ date: DAY, offered: 3, pressed: 1, removals: 1, warnings: 0 });
    const everything = JSON.stringify(calls);
    for (const secret of [...exampleList().groups.map(({ name: one }: Loose) => one), ...sent.slice(1, 3), 'facebook.com', 'elevator', 'secret-part']) expect(everything).not.toContain(secret);
    // The texts are gone from the PC once the day is counted, and nothing is sent twice.
    expect(readFileSync(path.join(at.dir, 'phone', `${DAY}.json`), 'utf8')).not.toContain(name);
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, hook, gh })).toBe('0 cards sent, 1 days counted, 0 sent to the repo');
  });

  it('counts nothing for a day whose cards never went out, or that the PC missed', async () => {
    const at = home(only);
    await makeToday(at);
    const { gh, calls } = fakeGh();
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh })).toBe('0 cards sent, 0 days counted, 0 sent to the repo');
    expect(await countDay(at.dir, '2026-12-14', { events: [] })).toBeNull();
    expect(calls).toEqual([]);
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 9 * 86_400_000, hook: fakeHook().hook, gh })).toMatch(/0 days counted/);
    expect(existsSync(path.join(at.dir, 'phone', `${DAY}.json`))).toBe(false);
  });

  it('counts a day the PC was on but had nothing to offer as a real zero', async () => {
    const at = home(only);
    saveCards(at.dir, DAY, []);
    const { gh, calls } = fakeGh();
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh });
    expect(JSON.parse(putContents(calls)[0].text)).toEqual({ date: DAY, offered: 0, pressed: 0, removals: 0, warnings: 0 });
  });

  it('keeps a card that went out when a later page of the day no longer has it', () => {
    const at = home(only);
    const card = (id: string) => ({ id, url: `https://www.facebook.com/groups/g/posts/${id}/`, groupName: 'x', options: ['a', 'b'] });
    saveCards(at.dir, DAY, [card('1'), card('2')]);
    const file = path.join(at.dir, 'phone', `${DAY}.json`);
    const day = JSON.parse(readFileSync(file, 'utf8'));
    day.cards[0].messages = ['9'];
    writeFileSync(file, JSON.stringify(day));
    saveCards(at.dir, DAY, [card('3')]);
    expect(JSON.parse(readFileSync(file, 'utf8')).cards.map(({ id, messages }: Loose) => `${id}:${messages.length}`)).toEqual(['3:0', '1:1']);
  });
});

describe('late marks and failed pushes', () => {
  const makeToday = (at: ReturnType<typeof home>) => makeDay({ groupsDir: at.groupsDir, page: at.page, now: () => NOW, ask: model().ask, claude: writer().claude, switches: () => [OFF], open: vi.fn() });
  const only = (groupId: string) => (groupId === 'open-porch' ? [post(1), post(2), post(3), post(4)] : []);
  const dayOf = (at: ReturnType<typeof home>) => JSON.parse(readFileSync(path.join(at.dir, 'phone', `${DAY}.json`), 'utf8'));
  const PR = 'https://github.com/JW-Incorporated/swift2/pull/1';

  it('still counts a ✅ added the day after', async () => {
    const at = home(only);
    await makeToday(at);
    const { hook, marks } = fakeHook();
    const { gh, calls } = fakeGh();
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, hook, gh });
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 86_400_000, hook, gh })).toMatch(/0 days counted/);
    marks.set('1', [POSTED]);
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, hook, gh });
    expect(JSON.parse(putContents(calls)[0].text)).toMatchObject({ offered: 3, pressed: 1 });
  });

  it('keeps a day unsent while auto-merge is not set, and arms the open pull request again instead of a second one', async () => {
    const at = home(only);
    saveCards(at.dir, DAY, []);
    const lines: string[] = [];
    const first = fakeGh(false, { fails: (args) => args[1] === 'merge' });
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh: first.gh, log: (line: string) => lines.push(line) })).toMatch(/auto-merge could not be set/);
    expect(lines.filter((line) => line.startsWith('failed'))).toEqual([`failed: auto-merge could not be set on ${PR}; the next start tries again`]);
    expect(dayOf(at).pushed).toBe(false);
    const second = fakeGh(false, { open: [{ headRefName: 'groups-metrics/2026-12-16-1', url: PR, files: [countPath(DAY)] }] });
    expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh: second.gh })).toBe(`0 cards sent, 1 days counted, 1 sent to the repo: ${PR}`);
    expect(second.calls.some((args) => args.includes(`repos/JW-Incorporated/swift2/git/refs`) || args[1] === 'create')).toBe(false);
    expect(second.calls.at(-1)).toEqual(['pr', 'merge', PR, '--repo', 'JW-Incorporated/swift2', '--squash', '--auto', '--delete-branch']);
    expect(dayOf(at).pushed).toBe(true);
  });

  describe('a day with counts that are not on main', () => {
    const put = (at: ReturnType<typeof home>, date: string, body: Loose) => {
      writeFileSync(path.join(at.dir, 'phone', `${date}.json`), JSON.stringify({ date, cards: [], ...body }));
      return path.join(at.dir, 'phone', `${date}.json`);
    };
    const old = (days: number) => new Date(NOW - days * 86_400_000).toLocaleDateString('en-CA');

    it('keeps a day aged 9 days and still offers it for pushing', async () => {
      const at = home(only);
      saveCards(at.dir, DAY, []);
      const date = old(9);
      const file = put(at, date, { counts: { ...counts, date }, pushed: false });
      const { gh, calls } = fakeGh();
      expect(await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, gh })).toMatch(/1 days counted, 1 sent to the repo/);
      expect(existsSync(file)).toBe(true);
      expect(putContents(calls).map(({ path: p }) => p).some((p) => p.includes(countPath(date)))).toBe(true);
    });

    it('drops a day aged 31 days with one log line', async () => {
      const at = home(only);
      saveCards(at.dir, DAY, []);
      const date = old(31);
      const file = put(at, date, { counts: { ...counts, date }, pushed: false });
      const lines: string[] = [];
      await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, gh: fakeGh().gh, log: (line: string) => lines.push(line) });
      expect(existsSync(file)).toBe(false);
      expect(lines.filter((line) => line.startsWith('dropped'))).toEqual([`dropped ${date}: counts never landed`]);
    });

    it('still drops an uncounted day older than 8 days, and a pushed one', async () => {
      const at = home(only);
      saveCards(at.dir, DAY, []);
      const uncounted = put(at, old(9), { counts: null, pushed: false });
      const pushed = put(at, old(10), { counts: { ...counts, date: old(10) }, pushed: true });
      const lines: string[] = [];
      await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, gh: fakeGh().gh, log: (line: string) => lines.push(line) });
      expect(existsSync(uncounted)).toBe(false);
      expect(existsSync(pushed)).toBe(false);
      expect(lines.filter((line) => line.startsWith('dropped'))).toEqual([]);
    });
  });

  it('deletes a branch whose pull request could not be opened, and leaves days out of an open one waiting', async () => {
    const broken = fakeGh(false, { fails: (args) => args.includes('PUT') });
    await expect(pushCounts([counts], { gh: broken.gh, stamp: 7 })).rejects.toThrow();
    expect(broken.calls.at(-1)).toEqual(['api', '-X', 'DELETE', 'repos/JW-Incorporated/swift2/git/refs/heads/groups-metrics/2026-12-16-7', '--silent']);
    const open = fakeGh(false, { open: [{ headRefName: 'feature/other', url: 'x', files: [] }, { headRefName: 'groups-metrics/2026-12-15-1', url: PR, files: [countPath('2026-12-15')] }] });
    expect(await pushCounts([{ ...counts, date: '2026-12-15' }, counts], { gh: open.gh })).toEqual({ dates: ['2026-12-15'], pr: PR, armed: true });
  });
});

describe('the probe', () => {
  it('sends one test card, then says only how many reactions it has', async () => {
    const at = home();
    const { hook, sent, marks } = fakeHook();
    expect(await probe(at.dir, hook)).toMatch(/^Sent a test card/);
    marks.set('1', [POSTED, SKIPPED]);
    expect(await probe(at.dir, hook)).toBe('Reactions found: 2');
    expect(sent).toHaveLength(1);
  });
});

describe('the webhook', () => {
  it('reads only a Discord webhook from phone.env', () => {
    const at = home();
    expect(readHook(at.groupsDir)).toBeNull();
    writeFileSync(path.join(at.groupsDir, 'phone.env'), `OTHER=1\nGROUP_COMMENTS_WEBHOOK_URL=${HOOK}\n`);
    expect(readHook(at.groupsDir)).toBe(HOOK);
    writeFileSync(path.join(at.groupsDir, 'phone.env'), 'GROUP_COMMENTS_WEBHOOK_URL=https://example.com/x\n');
    expect(() => readHook(at.groupsDir)).toThrow(/not the address/);
  });
  it('pings nobody, waits when asked to and never names the address in an error', async () => {
    const asked: Loose[] = [];
    const answers = [new Response(JSON.stringify({ retry_after: 0.01 }), { status: 429 }), new Response(JSON.stringify({ id: '77' })), new Response('', { status: 404 })];
    const fetchImpl = async (url: string, init: Loose) => { asked.push({ url, body: init.body && JSON.parse(init.body) }); return answers.shift()!; };
    const hook = discordHook(HOOK, { fetchImpl, wait: async () => {} });
    expect(await hook.send('@everyone hi')).toBe('77');
    expect(asked[1]).toEqual({ url: `${HOOK}?wait=true`, body: { content: '@everyone hi', allowed_mentions: { parse: [] }, flags: 4 } });
    const error = await hook.marks('77').catch((caught: Error) => caught);
    expect(error.message).toBe('Discord answered 404');
    expect(error.message).not.toContain('secret-part');
  });
  it('reads the marks of a card', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ reactions: [{ count: 1, emoji: { name: POSTED } }, { count: 0, emoji: { name: SKIPPED } }] }));
    expect(await discordHook(HOOK, { fetchImpl }).marks('1')).toEqual([POSTED]);
  });
});

describe('the installer of the phone task', () => {
  const text = readFileSync(new URL('../install-phone-task.ps1', import.meta.url), 'utf8');
  it('starts hidden, for this user only, and never shows the address', () => {
    expect(text).toMatch(/New-HiddenTaskAction -Execute \$node/);
    expect(text).not.toMatch(/New-ScheduledTaskAction|schtasks/);
    expect(text).toMatch(/-RunLevel Limited/);
    expect(text).toMatch(/Read-Host -AsSecureString/);
    expect(text).not.toMatch(/Write-(?:Output|Host)[^\n]*\$address/);
    // The task reads the default folder, so another one is refused unless no task is made.
    expect(text).toMatch(/if \(-not \$WithoutTask -and \[IO\.Path\]::GetFullPath\(\$GroupsDir\) -ne/);
  });
});
