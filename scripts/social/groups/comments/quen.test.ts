import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readLedger } from '../ledger.mjs';
import { stopReasons } from '../limits.mjs';
import { OFF } from '../switches.mjs';
import type { Loose } from '../fixtures.test-helper';
import { home, model, NOW, post, writer } from './fixtures.test-helper';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { dayCounts } from './counts.mjs';
import { makeDay } from './make.mjs';
import { removedThere } from './pick.mjs';
import { phoneDay, readDay, saveCards } from './phone.mjs';
import { dailyCap, expectedProfile, quenDay, realBridge } from './quen.mjs';
import { readResult, taskText } from './quen-task.mjs';

const DAY = '2026-12-16';
const only = (groupId: string) => (groupId === 'open-porch' ? [post(1), post(2), post(3), post(4)] : []);
const makeToday = (at: ReturnType<typeof home>) => makeDay({ groupsDir: at.groupsDir, page: at.page, now: () => NOW, ask: model().ask, claude: writer().claude, switches: () => [OFF], open: vi.fn() });
/** agent-bridge as far as the tests know it: one Quen session unless a test says none, and every line it gets. */
function fakeBridge({ session = 'quen-1' as string | null, delivered = true } = {}) {
  const lines: string[] = [];
  return { lines, bridge: { find: async () => session, send: async (_id: string, line: string) => { lines.push(line); return delivered; } } };
}
/** A home whose owner has said which profile is theirs (a made-up name), as quen.json does on the real PC. */
const quenHome = (posts = only) => { const at = home(posts); writeFileSync(path.join(at.groupsDir, 'quen.json'), JSON.stringify({ expectedProfileName: 'Example Person' })); return at; };
const run = (at: ReturnType<typeof home>, extra: Loose = {}) => quenDay({ groupsDir: at.groupsDir, now: () => NOW + 3_000_000, switches: () => [OFF], ...extra });
const resultPath = (at: ReturnType<typeof home>, date = DAY) => path.join(at.dir, 'quen', `${date}-result.json`);
const ids = (at: ReturnType<typeof home>) => readDay(at.dir, DAY).cards.map(({ id }: Loose) => id);
const writeResult = (at: ReturnType<typeof home>, results: Loose[], account = 'Example Person') => writeFileSync(resultPath(at), JSON.stringify({ account, results }));
const gh = async (args: string[]) => {
  if (args[1]?.endsWith('?ref=main')) throw Object.assign(new Error('x'), { stderr: 'HTTP 404' });
  if (args[0] === 'pr' && args[1] === 'list') return '[]';
  if (args[1]?.endsWith('/git/ref/heads/main')) return 'abc\n';
  if (args[0] === 'pr' && args[1] === 'create') return 'https://github.com/JW-Incorporated/swift2/pull/1\n';
  return '';
};

describe('handing the day to Quen', () => {
  it('writes the task from the cards and sends one line, once a day', async () => {
    const at = quenHome();
    await makeToday(at);
    const { bridge, lines } = fakeBridge();
    expect(await run(at, { bridge })).toBe('3 cards sent to Quen, 0 to check');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Read \S+2026-12-16-task\.md and do it\.$/);
    const task = readFileSync(path.join(at.dir, 'quen', `${DAY}-task.md`), 'utf8');
    const day = readDay(at.dir, DAY);
    for (const card of day.cards) { expect(task).toContain(`id ${card.id}`); expect(task).toContain(`Link: ${card.url}`); expect(task).toContain(`Comment: ${card.options[0]}`); expect(task).not.toContain(card.options[1]); }
    expect(task).toContain('Never use or touch any 4T Watches account.');
    expect(task).toContain('exactly this personal profile: "Example Person"');
    expect(task).toContain('any other name or identity');
    expect(day.cards.map(({ quen }: Loose) => quen)).toEqual(['sent', 'sent', 'sent']);
    expect(await run(at, { bridge })).toBe('sent today already');
    expect(lines).toHaveLength(1);
  });

  it('never sends a card that went to Quen on an earlier day', async () => {
    const at = quenHome();
    await makeToday(at);
    const { bridge, lines } = fakeBridge();
    await run(at, { bridge });
    const old = readDay(at.dir, DAY).cards;
    writeResult(at, old.map(({ id }: Loose) => ({ id, status: 'posted', note: '' })));
    saveCards(at.dir, '2026-12-17', [...old, { id: 'fresh-1', url: 'https://www.facebook.com/groups/example-open-porch/posts/99/', groupName: 'Example Open Porch', options: ['a new one', 'another'] }]);
    expect(await quenDay({ groupsDir: at.groupsDir, now: () => NOW + 86_400_000 + 3_000_000, switches: () => [OFF], bridge })).toBe('1 cards sent to Quen, 3 to check');
    const task = readFileSync(path.join(at.dir, 'quen', '2026-12-17-task.md'), 'utf8');
    expect(task).toContain('id fresh-1');
    for (const { id } of old) expect(task).not.toContain(`## 1. id ${id}`);
    expect(lines).toHaveLength(2);
  });

  it('sends nothing under SOCIAL_FREEZE, with an unreadable switch, or after a warning', async () => {
    const at = quenHome();
    await makeToday(at);
    const { bridge, lines } = fakeBridge();
    expect(await run(at, { bridge, switches: () => ['SOCIAL_FREEZE is on'] })).toBe('stopped (1)');
    expect(await run(at, { bridge, switches: () => ['the program "gh" was not found'] })).toBe('stopped (1)');
    expect(lines).toEqual([]);
    expect(existsSync(path.join(at.dir, 'quen', `${DAY}-task.md`))).toBe(false);
  });

  it('tries again at the next start when there is no Quen session, or the line did not arrive', async () => {
    const at = quenHome();
    await makeToday(at);
    expect(await run(at, { bridge: fakeBridge({ session: null }).bridge })).toMatch(/^no-quen-session/);
    const lost = fakeBridge({ delivered: false });
    expect(await run(at, { bridge: lost.bridge })).toMatch(/^not delivered/);
    expect(readDay(at.dir, DAY).cards.every(({ quen }: Loose) => quen === undefined)).toBe(true);
    const ok = fakeBridge();
    expect(await run(at, { bridge: ok.bridge })).toBe('3 cards sent to Quen, 0 to check');
    expect(ok.lines).toHaveLength(1);
  });

  it('says there is no page when make.mjs made none', async () => {
    expect(await run(quenHome(), { bridge: fakeBridge().bridge })).toBe('no page today');
  });
});

describe('the results of Quen', () => {
  async function sentDay() {
    const at = quenHome();
    await makeToday(at);
    const { bridge } = fakeBridge();
    await run(at, { bridge });
    return { at, bridge };
  }
  const nextDay = (at: ReturnType<typeof home>, extra: Loose = {}) => quenDay({ groupsDir: at.groupsDir, now: () => NOW + 86_400_000 + 3_000_000, switches: () => [OFF], bridge: fakeBridge().bridge, ...extra });

  it('counts a posted card as pressed in the daily numbers, and a card it does not mention as skipped', async () => {
    const { at } = await sentDay();
    const [first, second] = ids(at);
    writeResult(at, [{ id: first, status: 'posted', note: '' }, { id: second, status: 'skipped', note: 'gone' }]);
    await nextDay(at);
    expect(readDay(at.dir, DAY).cards.map(({ quen }: Loose) => quen)).toEqual(['posted', 'skipped', 'skipped']);
    const calls: string[][] = [];
    const spy = async (args: string[]) => { calls.push(args); return gh(args); };
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh: spy, cards: false });
    const put = calls.find((args) => args.includes('PUT'))!;
    expect(JSON.parse(Buffer.from(put.find((arg) => arg.startsWith('content='))!.slice(8), 'base64').toString('utf8'))).toEqual({ date: DAY, offered: 3, pressed: 1, removals: 0, warnings: 0 });
    expect(JSON.stringify(calls)).not.toContain('facebook.com');
  });

  it('waits to count a day whose result has not come', async () => {
    const { at } = await sentDay();
    const calls: string[][] = [];
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW + 2 * 86_400_000, gh: async (args) => { calls.push(args); return gh(args); }, cards: false });
    expect(calls).toEqual([]);
  });

  it('writes a warning into the ledger when Quen stopped, and every later start stops', async () => {
    const { at } = await sentDay();
    const [first, second] = ids(at);
    writeResult(at, [{ id: first, status: 'posted', note: '' }, { id: second, status: 'stopped', note: 'checkpoint' }]);
    const { bridge, lines } = fakeBridge();
    await nextDay(at, { bridge });
    expect(readLedger(at.groupsDir).filter(({ event }: Loose) => event === 'warning')).toHaveLength(1);
    expect(stopReasons(readLedger(at.groupsDir), NOW + 86_400_000 + 3_000_000).length).toBeGreaterThan(0);
    saveCards(at.dir, '2026-12-17', [{ id: 'fresh-1', url: 'https://www.facebook.com/groups/example-open-porch/posts/99/', groupName: 'Example Open Porch', options: ['x', 'y'] }]);
    expect(await nextDay(at, { bridge })).toMatch(/^stopped/);
    expect(lines).toEqual([]);
    // Read once: a second start adds no second warning.
    expect(readLedger(at.groupsDir).filter(({ event }: Loose) => event === 'warning')).toHaveLength(1);
  });

  it('waits for the result of an earlier day, then treats a missing or broken one as a stop', async () => {
    const { at } = await sentDay();
    const { bridge, lines } = fakeBridge();
    const soon = (hours: number) => quenDay({ groupsDir: at.groupsDir, now: () => NOW + 3_000_000 + hours * 3_600_000, switches: () => [OFF], bridge });
    saveCards(at.dir, '2026-12-17', [{ id: 'fresh-1', url: 'https://www.facebook.com/groups/example-open-porch/posts/99/', groupName: 'Example Open Porch', options: ['x', 'y'] }]);
    expect(await soon(17)).toBe(`waiting-for-result ${DAY}`);
    writeFileSync(resultPath(at), '{"account": "Example Person", broken');
    expect(await soon(21)).toMatch(/^stopped/);
    expect(readLedger(at.groupsDir).filter(({ event }: Loose) => event === 'warning')).toHaveLength(1);
    expect(readDay(at.dir, DAY).cards.every(({ quen }: Loose) => quen === 'skipped')).toBe(true);
    expect(lines).toEqual([]);
  });

  it('treats a post under a Page or the watch account as a warning', async () => {
    const { at } = await sentDay();
    writeResult(at, ids(at).map((id: string) => ({ id, status: 'posted', note: '' })), '4T Watches');
    await nextDay(at);
    expect(readLedger(at.groupsDir).some(({ event }: Loose) => event === 'warning')).toBe(true);
  });

  it('tells the owner once, in one short line with no text of ours', async () => {
    const { at } = await sentDay();
    writeResult(at, [{ id: ids(at)[0], status: 'posted', note: '' }]);
    const sent: string[] = [];
    const hook = { send: async (text: string) => { sent.push(text); return '1'; }, marks: async () => [], wait: async () => {} };
    await nextDay(at, { hook });
    await nextDay(at, { hook });
    expect(sent).toEqual([`Quen posted 1 of 3 comments on ${DAY}.`]);
  });

  it('does not send the cards to Discord any more once Quen has them', async () => {
    const { at } = await sentDay();
    const sent: string[] = [];
    const hook = { send: async (text: string) => { sent.push(text); return '1'; }, marks: async () => [], wait: async () => {} };
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, hook, gh, cards: false });
    await phoneDay({ groupsDir: at.groupsDir, now: () => NOW, hook, gh });
    expect(sent).toEqual([]);
  });
});

describe('the safety measures (decision 2026-12-21, amended)', () => {
  const day = (offset: number) => NOW + offset * 86_400_000 + 3_000_000;
  const cardsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, url: `https://www.facebook.com/groups/example-open-porch/posts/${100 + i}/`, groupName: 'Example Open Porch', groupId: 'open-porch', rank: i % 3, options: [`comment ${i}`, 'other'] }));
  const nextRun = (at: ReturnType<typeof home>, offset: number, extra: Loose = {}) => quenDay({ groupsDir: at.groupsDir, now: () => day(offset), switches: () => [OFF], bridge: fakeBridge().bridge, ...extra });

  it('ramps the daily cap: 3 for seven days, 6 for the next seven, then the full 15', () => {
    const state = (first: string) => ({ days: { [first]: { ids: ['x'] } } });
    expect(dailyCap({ days: {} }, DAY)).toBe(3);
    expect(dailyCap(state('2026-12-16'), '2026-12-22')).toBe(3);
    expect(dailyCap(state('2026-12-16'), '2026-12-23')).toBe(6);
    expect(dailyCap(state('2026-12-16'), '2026-12-29')).toBe(6);
    expect(dailyCap(state('2026-12-16'), '2026-12-30')).toBe(15);
    expect(dailyCap({ days: { '2026-12-01': { ids: [] }, '2026-12-16': { ids: ['x'] } } }, '2026-12-17')).toBe(3);
  });

  it('sends at most the cap, the best-ranked cards first', async () => {
    const at = quenHome();
    saveCards(at.dir, DAY, cardsOf(9));
    const { bridge, lines } = fakeBridge();
    expect(await run(at, { bridge })).toBe('3 cards sent to Quen, 0 to check');
    const task = readFileSync(path.join(at.dir, 'quen', `${DAY}-task.md`), 'utf8');
    const sentIds = [...task.matchAll(/id (c\d)\n/g)].map(([, id]) => id).sort();
    expect(sentIds).toEqual(['c0', 'c3', 'c6']);
    expect(lines).toHaveLength(1);
  });

  it('asks the next day to look at yesterday first, and a removed comment is a removal in the ledger and the daily counts', async () => {
    const at = quenHome();
    saveCards(at.dir, DAY, cardsOf(3));
    await run(at, { bridge: fakeBridge().bridge });
    writeResult(at, ['c0', 'c1', 'c2'].map((id) => ({ id, status: 'posted', note: '' })));
    saveCards(at.dir, '2026-12-17', cardsOf(3).map((card) => ({ ...card, id: `n${card.id}`, url: card.url.replace('/posts/1', '/posts/2') })));
    const { bridge } = fakeBridge();
    expect(await nextRun(at, 1, { bridge })).toBe('3 cards sent to Quen, 3 to check');
    const task = readFileSync(path.join(at.dir, 'quen', '2026-12-17-task.md'), 'utf8');
    expect(task.indexOf('check yesterday')).toBeGreaterThan(-1);
    expect(task.indexOf('Our text: comment 1')).toBeLessThan(task.indexOf('## 1. id nc0'));
    for (const word of ['still-up', 'removed', 'unknown']) expect(task).toContain(word);
    writeFileSync(path.join(at.dir, 'quen', '2026-12-17-result.json'), JSON.stringify({ account: 'Example Person', checks: [{ id: 'c0', status: 'still-up' }, { id: 'c1', status: 'removed' }, { id: 'c2', status: 'unknown' }, { id: 'nc0', status: 'removed' }], results: [] }));
    await nextRun(at, 2);
    const removed = readLedger(at.groupsDir).filter(({ event }: Loose) => event === 'removed');
    expect(removed.map(({ groupId }: Loose) => groupId)).toEqual(['open-porch']);
    const events = readLedger(at.groupsDir);
    expect(removedThere(at.groups.find(({ id }: Loose) => id === 'open-porch'), at.groups, events)).toBe(true);
    expect(dayCounts({ date: localDate(new Date(day(2))), marks: [], events }).removals).toBe(1);
  });

  it('asks again for a check Quen did not answer, and still asks after a long stop', async () => {
    const at = quenHome();
    saveCards(at.dir, DAY, cardsOf(3));
    await run(at, { bridge: fakeBridge().bridge });
    writeResult(at, ['c0', 'c1', 'c2'].map((id) => ({ id, status: 'posted', note: '' })));
    saveCards(at.dir, '2026-12-17', [{ ...cardsOf(1)[0], id: 'later', url: 'https://www.facebook.com/groups/example-open-porch/posts/555/' }]);
    expect(await nextRun(at, 1)).toBe('1 cards sent to Quen, 3 to check');
    writeFileSync(path.join(at.dir, 'quen', '2026-12-17-result.json'), JSON.stringify({ account: 'Example Person', checks: [{ id: 'c0', status: 'still-up' }], results: [] }));
    saveCards(at.dir, '2026-12-22', [{ ...cardsOf(1)[0], id: 'much-later', url: 'https://www.facebook.com/groups/example-open-porch/posts/777/' }]);
    expect(await nextRun(at, 6)).toBe('1 cards sent to Quen, 3 to check');
  });

  it('asks for yesterday only once, and not for comments that were not posted', async () => {
    const at = quenHome();
    saveCards(at.dir, DAY, cardsOf(3));
    await run(at, { bridge: fakeBridge().bridge });
    writeResult(at, [{ id: 'c0', status: 'skipped', note: '' }]);
    saveCards(at.dir, '2026-12-17', [{ ...cardsOf(1)[0], id: 'later', url: 'https://www.facebook.com/groups/example-open-porch/posts/555/' }]);
    expect(await nextRun(at, 1)).toBe('1 cards sent to Quen, 0 to check');
  });

  it('without the profile name posts nothing: Quen reports the name it sees, and a code is logged', async () => {
    const at = home(only);
    await makeToday(at);
    const { bridge, lines } = fakeBridge();
    const log: string[] = [];
    expect(expectedProfile(at.groupsDir)).toBeNull();
    expect(await run(at, { bridge, log: (line: string) => log.push(line) })).toMatch(/^no-expected-profile/);
    expect(lines).toHaveLength(1);
    const task = readFileSync(path.join(at.dir, 'quen', `${DAY}-task.md`), 'utf8');
    expect(task).toContain('Nothing is to be posted today');
    expect(task).not.toMatch(/Comment: /);
    expect(readDay(at.dir, DAY).cards.every(({ quen }: Loose) => quen === undefined)).toBe(true);
    writeFileSync(resultPath(at), JSON.stringify({ account: 'Example Person', results: [] }));
    await nextRun(at, 1, { log: (line: string) => log.push(line) });
    expect(log.some((line) => line.includes('profile-name-reported'))).toBe(true);
    expect(readLedger(at.groupsDir).some(({ event }: Loose) => event === 'warning')).toBe(false);
  });

  it('treats a profile that is not the expected one as a warning', async () => {
    const at = quenHome();
    await makeToday(at);
    await run(at, { bridge: fakeBridge().bridge });
    writeResult(at, ids(at).map((id: string) => ({ id, status: 'posted', note: '' })), 'Someone Else');
    await nextRun(at, 1);
    expect(readLedger(at.groupsDir).some(({ event }: Loose) => event === 'warning')).toBe(true);
    expect(readResult(JSON.stringify({ account: ' example   PERSON ', results: [] }), [], { expected: 'Example Person' }).trouble).toBe(false);
  });
});

describe('the files', () => {
  it('reads a result, and refuses what is not one', () => {
    expect(readResult(JSON.stringify({ account: 'Example Person', results: [{ id: 'a', status: 'posted' }, { id: 'zzz', status: 'posted' }, { id: 'b', status: 'skipped' }] }), ['a', 'b', 'c'])).toMatchObject({ trouble: false, statuses: new Map([['a', 'posted'], ['b', 'skipped'], ['c', 'skipped']]) });
    const stop = (row: Loose, account: unknown = 'Example Person') => readResult(JSON.stringify({ account, results: [row] }), ['a']).trouble;
    expect(stop({ id: '1', status: 'stopped' })).toBe(true);
    expect(stop({ id: 'a', status: ' Stopped ' })).toBe(true);
    expect(stop({ id: 'a', status: 'weird' })).toBe(true);
    expect(stop({ id: 'a', status: 'posted' }, null)).toBe(true);
    expect(stop({ id: 'a', status: 'posted' }, '')).toBe(true);
    expect(() => readResult('{}', ['a'])).toThrow();
    expect(taskText(DAY, [{ id: 'a', url: 'https://x/', options: ['one', 'two'] }], 'C:/x/r.json', { expected: 'Example Person' })).toContain('exactly this path (C:/x/r.json)');
    expect(taskText(DAY, [{ id: 'a', url: 'https://x/', options: ['one', 'two'] }], 'C:/x/r.json', { expected: 'Example Person' })).toContain('## 1. id a\nLink: https://x/\nComment: one');
  });
  it('asks the bridge for a quen session only', () => {
    expect(typeof realBridge.find).toBe('function');
  });
  const text = readFileSync(new URL('../install-quen-task.ps1', import.meta.url), 'utf8');
  it('registers the task only through the hidden launcher, for this user', () => {
    expect(text).toMatch(/New-HiddenTaskAction -Execute \$node/);
    expect(text).not.toMatch(/New-ScheduledTaskAction|schtasks/);
    expect(text).toMatch(/-RunLevel Limited/);
  });
  it('is the only one that sends: phone.mjs main never sends cards', () => {
    expect(readFileSync(new URL('./phone.mjs', import.meta.url), 'utf8')).toMatch(/cards: false/);
  });
});
