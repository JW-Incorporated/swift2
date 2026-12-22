import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readLedger, record } from '../ledger.mjs';
import { OFF } from '../switches.mjs';
import type { Loose } from '../fixtures.test-helper';
import { home, model, NOW, post, writer } from './fixtures.test-helper';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { dayCounts } from './counts.mjs';
import { makeDay } from './make.mjs';
import { removedThere } from './pick.mjs';
import { countDay, readDay, saveCards } from './phone.mjs';
import { dailyCap, expectedProfile, quenDay } from './quen.mjs';
import { readResult } from './quen-task.mjs';

// The safety measures of decision 2026-12-21 (amended): ramp cap, next-day removal check, expected profile name.
const DAY = '2026-12-16';
const only = (groupId: string) => (groupId === 'open-porch' ? [post(1), post(2), post(3), post(4)] : []);
const makeToday = (at: ReturnType<typeof home>) => makeDay({ groupsDir: at.groupsDir, page: at.page, now: () => NOW, ask: model().ask, claude: writer().claude, switches: () => [OFF], open: vi.fn() });
function fakeBridge({ session = 'quen-1' as string | null, delivered = true } = {}) {
  const lines: string[] = [];
  return { lines, bridge: { find: async () => session, send: async (_id: string, line: string) => { lines.push(line); return delivered; } } };
}
const quenHome = (posts = only) => { const at = home(posts); writeFileSync(path.join(at.groupsDir, 'quen.json'), JSON.stringify({ expectedProfileName: 'Example Person' })); return at; };
const run = (at: ReturnType<typeof home>, extra: Loose = {}) => quenDay({ groupsDir: at.groupsDir, now: () => NOW + 3_000_000, switches: () => [OFF], ...extra });
const resultPath = (at: ReturnType<typeof home>, date = DAY) => path.join(at.dir, 'quen', `${date}-result.json`);
const ids = (at: ReturnType<typeof home>) => readDay(at.dir, DAY).cards.map(({ id }: Loose) => id);
const writeResult = (at: ReturnType<typeof home>, results: Loose[], account = 'Example Person') => writeFileSync(resultPath(at), JSON.stringify({ account, results }));
const day = (offset: number) => NOW + offset * 86_400_000 + 3_000_000;
const iso = (offset: number) => new Date(day(offset)).toISOString();
const cardsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, url: `https://www.facebook.com/groups/example-open-porch/posts/${100 + i}/`, groupName: 'Example Open Porch', groupId: 'open-porch', rank: i % 3, options: [`comment ${i}`, 'other'] }));
const nextRun = (at: ReturnType<typeof home>, offset: number, extra: Loose = {}) => quenDay({ groupsDir: at.groupsDir, now: () => day(offset), switches: () => [OFF], bridge: fakeBridge().bridge, ...extra });
const oneCard = (id: string, n: number) => [{ ...cardsOf(1)[0], id, url: `https://www.facebook.com/groups/example-open-porch/posts/${n}/` }];
const writeChecks = (at: ReturnType<typeof home>, date: string, checks: Loose[]) => writeFileSync(resultPath(at, date), JSON.stringify({ account: 'Example Person', checks, results: [] }));
const taskOf = (at: ReturnType<typeof home>, date: string) => readFileSync(path.join(at.dir, 'quen', `${date}-task.md`), 'utf8');
/** Day one: c0, c1, c2 all posted. */
async function postedYesterday(at: ReturnType<typeof home>) {
  saveCards(at.dir, DAY, cardsOf(3));
  await run(at, { bridge: fakeBridge().bridge });
  writeResult(at, ['c0', 'c1', 'c2'].map((id) => ({ id, status: 'posted', note: '' })));
}

describe('the safety measures (decision 2026-12-21, amended)', () => {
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
    const sentIds = [...taskOf(at, DAY).matchAll(/id (c\d)\n/g)].map(([, id]) => id).sort();
    expect(sentIds).toEqual(['c0', 'c3', 'c6']);
    expect(lines).toHaveLength(1);
  });

  it('asks the next day to look at yesterday first, and a removed comment is a removal in the ledger and the daily counts', async () => {
    const at = quenHome();
    await postedYesterday(at);
    saveCards(at.dir, '2026-12-17', cardsOf(3).map((card) => ({ ...card, id: `n${card.id}`, url: card.url.replace('/posts/1', '/posts/2') })));
    expect(await nextRun(at, 1)).toBe('3 cards sent to Quen, 3 to check');
    const task = taskOf(at, '2026-12-17');
    expect(task.indexOf('check yesterday')).toBeGreaterThan(-1);
    expect(task.indexOf('Our text: comment 1')).toBeLessThan(task.indexOf('## 1. id nc0'));
    for (const word of ['still-up', 'removed', 'unknown']) expect(task).toContain(word);
    writeChecks(at, '2026-12-17', [{ id: 'c0', status: 'still-up' }, { id: 'c1', status: 'removed' }, { id: 'c2', status: 'unknown' }, { id: 'nc0', status: 'removed' }]);
    await nextRun(at, 2);
    const events = readLedger(at.groupsDir);
    expect(events.filter(({ event }: Loose) => event === 'removed').map(({ groupId }: Loose) => groupId)).toEqual(['open-porch']);
    expect(removedThere(at.groups.find(({ id }: Loose) => id === 'open-porch'), at.groups, events)).toBe(true);
    expect(dayCounts({ date: localDate(new Date(day(2))), marks: [], events }).removals).toBe(1);
  });

  it('asks again only for the checks Quen did not answer, and still asks after a long stop', async () => {
    const at = quenHome();
    await postedYesterday(at);
    saveCards(at.dir, '2026-12-17', oneCard('later', 555));
    expect(await nextRun(at, 1)).toBe('1 cards sent to Quen, 3 to check');
    writeChecks(at, '2026-12-17', [{ id: 'c0', status: 'still-up' }]);
    // Facebook warns on 12-18: three days of nothing, then a person clears it.
    record(at.groupsDir, { event: 'warning', at: iso(2) });
    saveCards(at.dir, '2026-12-18', oneCard('stopped-day', 666));
    expect(await nextRun(at, 2)).toMatch(/^stopped/);
    expect(await nextRun(at, 4)).toMatch(/^stopped/);
    // Meanwhile the first day is counted, which empties its day file: the checks still stand.
    expect(await countDay(at.dir, DAY, { hook: null, events: readLedger(at.groupsDir) })).not.toBeNull();
    expect(readDay(at.dir, DAY).cards).toEqual([]);
    record(at.groupsDir, { event: 'cleared', at: iso(5) });
    saveCards(at.dir, '2026-12-22', oneCard('much-later', 777));
    expect(await nextRun(at, 6)).toBe('1 cards sent to Quen, 2 to check');
    const task = taskOf(at, '2026-12-22');
    expect(task).toContain('id c1\n');
    expect(task).toContain('id c2\n');
    expect(task).not.toContain('id c0\n');
  });

  it('records a removed comment once, even when another check of that day is asked again', async () => {
    const at = quenHome();
    await postedYesterday(at);
    saveCards(at.dir, '2026-12-17', oneCard('later', 555));
    await nextRun(at, 1);
    writeChecks(at, '2026-12-17', [{ id: 'c0', status: 'still-up' }, { id: 'c1', status: 'removed' }]);
    saveCards(at.dir, '2026-12-18', oneCard('again', 666));
    expect(await nextRun(at, 2)).toBe('1 cards sent to Quen, 1 to check');
    expect(taskOf(at, '2026-12-18')).not.toContain('id c1\n');
    // Quen repeats c1 though it was not asked: not a second removal.
    writeChecks(at, '2026-12-18', [{ id: 'c1', status: 'removed' }, { id: 'c2', status: 'still-up' }]);
    saveCards(at.dir, '2026-12-19', oneCard('third', 888));
    expect(await nextRun(at, 3)).toBe('1 cards sent to Quen, 0 to check');
    expect(readLedger(at.groupsDir).filter(({ event }: Loose) => event === 'removed')).toHaveLength(1);
  });

  it('asks for yesterday only once, and not for comments that were not posted', async () => {
    const at = quenHome();
    saveCards(at.dir, DAY, cardsOf(3));
    await run(at, { bridge: fakeBridge().bridge });
    writeResult(at, [{ id: 'c0', status: 'skipped', note: '' }]);
    saveCards(at.dir, '2026-12-17', oneCard('later', 555));
    expect(await nextRun(at, 1)).toBe('1 cards sent to Quen, 0 to check');
  });

  it('asks nothing for a day whose checks file is gone, and does not ask for it again', async () => {
    const at = quenHome();
    await postedYesterday(at);
    await nextRun(at, 0.5, { bridge: fakeBridge({ session: null }).bridge });
    rmSync(path.join(at.dir, 'quen', `${DAY}-checks.json`));
    saveCards(at.dir, '2026-12-17', oneCard('later', 555));
    expect(await nextRun(at, 1)).toBe('1 cards sent to Quen, 0 to check');
    expect(JSON.parse(readFileSync(path.join(at.dir, 'quen', 'state.json'), 'utf8')).days[DAY].checked).toBe('gone');
  });

  it('without the profile name posts nothing: Quen reports the name it sees, a code is logged, and the day can still be counted', async () => {
    const at = home(only);
    await makeToday(at);
    const { bridge, lines } = fakeBridge();
    const log: string[] = [];
    expect(expectedProfile(at.groupsDir)).toBeNull();
    expect(await run(at, { bridge, log: (line: string) => log.push(line) })).toMatch(/^no-expected-profile/);
    expect(lines).toHaveLength(1);
    const task = taskOf(at, DAY);
    expect(task).toContain('Nothing is to be posted today');
    expect(task).not.toMatch(/Comment: /);
    // Written to disk: every card is answered as skipped, none as sent or posted, so the counts are made.
    expect(readDay(at.dir, DAY).cards.map(({ quen }: Loose) => quen)).toEqual(['skipped', 'skipped', 'skipped']);
    writeFileSync(resultPath(at), JSON.stringify({ account: 'Example Person', results: [] }));
    await nextRun(at, 1, { log: (line: string) => log.push(line) });
    expect(log.some((line) => line.includes('profile-name-reported'))).toBe(true);
    expect(readLedger(at.groupsDir).some(({ event }: Loose) => event === 'warning')).toBe(false);
  });

  it('asks for the profile name again at the next start when the line did not arrive', async () => {
    const at = home(only);
    await makeToday(at);
    expect(await run(at, { bridge: fakeBridge({ delivered: false }).bridge })).toBe('not delivered: the next start tries again');
    expect(readDay(at.dir, DAY).cards.every(({ quen }: Loose) => quen === undefined)).toBe(true);
    expect(await run(at, { bridge: fakeBridge().bridge })).toMatch(/^no-expected-profile/);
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
