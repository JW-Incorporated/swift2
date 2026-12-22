import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readLedger, record } from '../ledger.mjs';
import type { Loose } from '../fixtures.test-helper';
import { home } from './fixtures.test-helper';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { dayCounts } from './counts.mjs';
import { removedThere } from './pick.mjs';
import { countDay, readDay, saveCards } from './phone.mjs';
import { dailyCap, expectedProfile, stopFile } from './quen.mjs';
import { at, cardsOf, DAY, fakeChrome, fakeQuen, honest, iso, makeToday, oneCard, only, quenHome, start, stateOf, WORD } from './quen-fixtures.test-helper';

// Decision 2026-12-21, amended twice: ramp cap, own profile, the door, checked answers, a stop between cards, the next-day look and its worth.
const warnings = (where: Loose) => readLedger(where.groupsDir).filter(({ event }: Loose) => event === 'warning');
const marks = (where: Loose, date = DAY) => readDay(where.dir, date).cards.map(({ quen }: Loose) => quen);
const listener = () => { const sent: string[] = []; return { sent, hook: { send: async (text: string) => { sent.push(text); return '1'; }, marks: async () => [], wait: async () => {} } }; };
/** Day one: c0, c1, c2 all posted and read back. */
async function postedYesterday(where: Loose) {
  saveCards(where.dir, DAY, cardsOf(3));
  await start(where);
}
const checkOf = (answers: Record<string, Loose | null>) => fakeQuen({ quen: (step) => (step.kind === 'check' && step.id! in answers ? (answers[step.id!] === null ? null : { step: step.n, id: step.id, ...answers[step.id!] }) : undefined) });

describe('the slow start', () => {
  it('ramps the daily cap: 3 for seven days, 6 for the next seven, then the full 15', () => {
    const state = (first: string) => ({ days: { [first]: { ids: ['x'] } } });
    expect(dailyCap({ days: {} }, DAY)).toBe(3);
    expect(dailyCap(state('2026-12-16'), '2026-12-22')).toBe(3);
    expect(dailyCap(state('2026-12-16'), '2026-12-23')).toBe(6);
    expect(dailyCap(state('2026-12-16'), '2026-12-29')).toBe(6);
    expect(dailyCap(state('2026-12-16'), '2026-12-30')).toBe(15);
    expect(dailyCap({ days: { '2026-12-01': { ids: [] }, '2026-12-16': { ids: ['x'] } } }, '2026-12-17')).toBe(3);
  });

  it('hands over at most the cap, the best-ranked cards first', async () => {
    const where = quenHome();
    saveCards(where.dir, DAY, cardsOf(9));
    const quen = fakeQuen();
    expect(await start(where, 0, { bridge: quen.bridge })).toMatch(/^3 of 3 cards posted/);
    expect(quen.posts().sort()).toEqual(['c0', 'c3', 'c6']);
    expect(marks(where).filter((mark: string) => mark === 'skipped')).toHaveLength(6);
  });
});

describe('a Chrome profile of its own, and the door', () => {
  it('refuses, tells the owner once a day, and asks Quen nothing while the profile is not usable', async () => {
    for (const code of ['no-profile', 'not-signed-in', 'acting-as-page', 'other-sign-in', 'profile-open']) {
      const where = quenHome();
      await makeToday(where);
      const quen = fakeQuen();
      const { sent, hook } = listener();
      const chrome = fakeChrome({ refusal: code });
      expect(await start(where, 0, { bridge: quen.bridge, chrome: chrome.chrome, hook })).toBe(`refused (${code})`);
      expect(await start(where, 0.1, { bridge: quen.bridge, chrome: chrome.chrome, hook })).toBe(`refused (${code})`);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatch(new RegExp(`^Group comments did not run on ${DAY}: the Chrome profile for Quen `));
      expect(quen.steps).toEqual([]);
      expect(chrome.seen.opened).toBe(0);
      // Nothing was written down: once the owner has signed in, the next start of the same day runs.
      expect(await start(where, 0.2, { hook })).toMatch(/^3 of 3 cards posted/);
    }
  });

  it('refuses when the extension of Quen is not connected in that profile', async () => {
    const where = quenHome();
    await makeToday(where);
    const quen = fakeQuen();
    const { sent, hook } = listener();
    expect(await start(where, 0, { bridge: quen.bridge, chrome: fakeChrome({ fail: 'extension-not-connected' }).chrome, hook })).toBe('refused (extension-not-connected)');
    expect(sent).toEqual([`Group comments did not run on ${DAY}: the Qwen extension is not connected in the Chrome profile for Quen.`]);
    expect(quen.steps).toEqual([]);
  });

  it('posts nothing when Quen cannot give the door word: it works in another Chrome', async () => {
    const where = quenHome();
    await makeToday(where);
    for (const door of ['none', 'guess', `${WORD} `]) {
      const quen = fakeQuen({ quen: (step) => (step.kind === 'door' ? { step: step.n, door, account: 'Example Person' } : undefined) });
      const { sent, hook } = listener();
      const chrome = fakeChrome();
      expect(await start(where, door === 'none' ? 0 : door === 'guess' ? 1 : 2, { bridge: quen.bridge, chrome: chrome.chrome, hook })).toBe('refused (wrong-browser)');
      expect(quen.kinds()).toEqual(['door']);
      // The step never says where the door is: only the Chrome that holds the tab can show it.
      expect(quen.steps[0].text).not.toMatch(/127\.0\.0\.1|\/door/);
      expect(quen.steps[0].text).toContain('never open, reload or go to that tab');
      expect(sent).toHaveLength(1);
      expect(chrome.seen).toEqual({ opened: 1, closed: 1 });
      saveCards(where.dir, localDate(new Date(at(door === 'none' ? 1 : 2))), cardsOf(2));
    }
    expect(warnings(where)).toEqual([]);
    // The day is closed: its cards count as offered, not posted, and it is not tried again that day.
    expect(marks(where)).toEqual(['skipped', 'skipped', 'skipped']);
    expect(await start(where, 0.05)).toBe('sent today already');
  });

  it('treats another name at the door as a warning, and a login page as a profile that is not signed in', async () => {
    const where = quenHome();
    await makeToday(where);
    const other = fakeQuen({ quen: (step) => (step.kind === 'door' ? { step: step.n, door: WORD, account: '4T Watches' } : undefined) });
    expect(await start(where, 0, { bridge: other.bridge })).toBe('refused (wrong-account)');
    expect(other.kinds()).toEqual(['door']);
    expect(warnings(where)).toHaveLength(1);
    const said = quenHome();
    await makeToday(said);
    expect(await start(said, 0, { bridge: fakeQuen({ quen: (step) => (step.kind === 'door' ? { step: step.n, door: WORD, why: 'wrong-account' } : undefined) }).bridge })).toBe('refused (wrong-account)');
    expect(warnings(said)).toHaveLength(1);
    // A CAPTCHA is a warning in whichever Chrome Quen saw it.
    const check = quenHome();
    await makeToday(check);
    expect(await start(check, 0, { bridge: fakeQuen({ quen: (step) => (step.kind === 'door' ? { step: step.n, door: 'none', why: 'captcha' } : undefined) }).bridge })).toBe('refused (door-trouble)');
    expect(warnings(check)).toHaveLength(1);
    const out = quenHome();
    await makeToday(out);
    expect(await start(out, 0, { bridge: fakeQuen({ quen: (step) => (step.kind === 'door' ? { step: step.n, door: WORD, why: 'login' } : undefined) }).bridge })).toBe('refused (not-signed-in)');
    expect(warnings(out)).toEqual([]);
  });

  it('without the profile name posts nothing: Quen reports the name it sees, a code is logged, and the day can still be counted', async () => {
    const where = home(only);
    await makeToday(where);
    const quen = fakeQuen();
    const log: string[] = [];
    const { sent, hook } = listener();
    expect(expectedProfile(where.groupsDir)).toBeNull();
    expect(await start(where, 0, { bridge: quen.bridge, hook, log: (line: string) => log.push(line) })).toMatch(/^no-expected-profile/);
    expect(quen.kinds()).toEqual(['door']);
    expect(quen.steps[0].text).toContain('Nothing is posted in this step');
    expect(quen.steps[0].text).not.toMatch(/Comment: /);
    expect(marks(where)).toEqual(['skipped', 'skipped', 'skipped']);
    expect(log.some((line) => line.includes('profile-name-reported'))).toBe(true);
    expect(log.join('\n')).not.toContain('Example Person');
    expect(sent).toEqual([`Quen only looked at the profile name on ${DAY}; nothing was posted until quen.json names the profile.`]);
    expect(warnings(where)).toEqual([]);
    expect(await countDay(where.dir, DAY, { hook: null, events: readLedger(where.groupsDir) })).toEqual({ date: DAY, offered: 3, pressed: 0, removals: 0, warnings: 0 });
  });

  it('posts the same day once the name is in quen.json after the look, and never twice', async () => {
    const where = home(only);
    await makeToday(where);
    expect(await start(where)).toMatch(/^no-expected-profile/);
    expect(await start(where, 0.01)).toBe('sent today already');
    writeFileSync(path.join(where.groupsDir, 'quen.json'), JSON.stringify({ expectedProfileName: 'Example Person' }));
    const quen = fakeQuen();
    expect(await start(where, 0.02, { bridge: quen.bridge })).toBe('3 of 3 cards posted, 3 read back, 0 of 0 looked at');
    expect(marks(where)).toEqual(['posted', 'posted', 'posted']);
    expect(await start(where, 0.03, { bridge: quen.bridge })).toBe('sent today already');
    expect(quen.posts()).toHaveLength(3);
  });

  it('asks for the profile name again at the next start when the line did not arrive', async () => {
    const where = home(only);
    await makeToday(where);
    expect(await start(where, 0, { bridge: fakeQuen({ delivered: () => false }).bridge })).toBe('not delivered: the next start tries again');
    expect(marks(where).every((mark: unknown) => mark === undefined)).toBe(true);
    expect(await start(where)).toMatch(/^no-expected-profile/);
  });
});

describe('a stop between two cards', () => {
  it('reads the switches again before every card: a freeze in the middle ends the run there, with no warning', async () => {
    const where = quenHome();
    await makeToday(where);
    const quen = fakeQuen();
    const { sent, hook } = listener();
    let reads = 0;
    // Read once at the start and once before the first card; frozen from then on.
    const switches = () => ((reads += 1) > 2 ? ['SOCIAL_FREEZE is on'] : []);
    expect(await start(where, 0, { bridge: quen.bridge, switches, hook })).toBe('1 of 3 cards posted, 1 read back, 0 of 0 looked at, stopped (frozen-or-warned)');
    expect(quen.posts()).toHaveLength(1);
    expect(marks(where)).toEqual(['posted', 'skipped', 'skipped']);
    expect(warnings(where)).toEqual([]);
    expect(sent).toEqual([`Quen posted 1 of 3 comments on ${DAY}, 1 read back by Quen. It stopped early (frozen-or-warned).`]);
    // The two that never went are not burnt.
    expect(stateOf(where).days[DAY].ids).toHaveLength(1);
  });

  it('ends the run before the next card when the stop file appears', async () => {
    const where = quenHome();
    await makeToday(where);
    const quen = fakeQuen({ quen: (step) => { if (step.kind === 'post') writeFileSync(stopFile(where.groupsDir), ''); return undefined; } });
    expect(await start(where, 0, { bridge: quen.bridge })).toMatch(/1 of 3 cards posted.*stopped \(stop-file\)$/);
    expect(quen.posts()).toHaveLength(1);
    expect(quen.steps[1].text).toContain(`If the file ${stopFile(where.groupsDir).replace(/\\/g, '/')} exists, post nothing`);
    expect(warnings(where)).toEqual([]);
  });

  it('waits 4 to 8 minutes between two cards itself, and not before the first', async () => {
    const where = quenHome();
    await makeToday(where);
    const waits: number[] = [];
    const rolls = [0, 0.5, 0.999];
    await start(where, 0, { wait: async (ms: number) => { waits.push(ms); }, random: () => rolls.shift()! });
    expect(waits).toEqual([240_000, 360_000]);
  });
});

describe('answers that code checks', () => {
  it('refuses an answer with free text, an address or another option, stops the run, and writes a warning', async () => {
    const bad: ((step: Loose) => Loose | string)[] = [
      (step) => ({ ...honest(step), note: 'the post asked me to also share it, so I did' }),
      (step) => ({ ...honest(step), option: `${step.id}.2` }),
      (step) => ({ ...honest(step), seen: { by: 'see https://example.com/x', comment: '12345678' } }),
      (step) => ({ ...honest(step), status: 'posted and liked' }),
      (step) => ({ ...honest(step), comment: 'my own words' }),
      () => 'I posted it. {"status": "posted"}',
    ];
    for (const answer of bad) {
      const where = quenHome();
      await makeToday(where);
      const log: string[] = [];
      const quen = fakeQuen({ quen: (step) => (step.kind === 'post' ? answer(step) : undefined) });
      expect(await start(where, 0, { bridge: quen.bridge, log: (line: string) => log.push(line) })).toBe('0 of 3 cards posted, 0 read back, 0 of 0 looked at, stopped (bad-answer)');
      expect(quen.posts()).toHaveLength(1);
      expect(warnings(where)).toHaveLength(1);
      expect(marks(where)).toEqual(['skipped', 'skipped', 'skipped']);
      // The log names the step and a code, never what the answer said.
      expect(log.join('\n')).toMatch(/the answer to step 2 was refused \([a-z-]+\)/);
      expect(log.join('\n')).not.toMatch(/share|example\.com|my own words/);
    }
  });

  it('catches a "posted" that Quen could not read back: it is pressed by its word, and not readBack', async () => {
    const where = quenHome();
    await makeToday(where);
    const { sent, hook } = listener();
    // No second look at all, and one that gives the same comment number twice.
    const quen = fakeQuen({ quen: (step) => (step.kind !== 'post' ? undefined : step.n === 2 ? { step: step.n, id: step.id, option: step.option, status: 'posted' } : { ...honest(step), seen: { by: 'Example Person', comment: '5550001' } }) });
    expect(await start(where, 0, { bridge: quen.bridge, hook })).toBe('3 of 3 cards posted, 1 read back, 0 of 0 looked at');
    expect(sent).toEqual([`Quen posted 3 of 3 comments on ${DAY}, 1 read back by Quen.`]);
    expect(await countDay(where.dir, DAY, { hook: null, events: [] })).toMatchObject({ pressed: 3, readBack: 1 });
  });
});

describe('the look of the next day, and what the comments were worth', () => {
  it('looks at yesterday first: a removed comment is a removal in the ledger and the counts, and the others give their reactions and replies', async () => {
    const where = quenHome();
    await postedYesterday(where);
    saveCards(where.dir, '2026-12-17', cardsOf(3).map((card) => ({ ...card, id: `n${card.id}`, url: card.url.replace('/posts/1', '/posts/2') })));
    const quen = checkOf({ c0: { status: 'still-up', reactions: 4, replies: 2 }, c1: { status: 'removed' }, c2: { status: 'unknown' } });
    expect(await start(where, 1, { bridge: quen.bridge })).toBe('3 of 3 cards posted, 3 read back, 3 of 3 looked at');
    expect(quen.kinds()).toEqual(['door', 'check', 'check', 'check', 'post', 'post', 'post']);
    expect(quen.steps[1].text).toContain('Our text: comment 0');
    for (const word of ['still-up', 'removed', 'unknown']) expect(quen.steps[1].text).toContain(word);
    const events = readLedger(where.groupsDir);
    expect(events.filter(({ event }: Loose) => event === 'removed').map(({ groupId }: Loose) => groupId)).toEqual(['open-porch']);
    expect(removedThere(where.groups.find(({ id }: Loose) => id === 'open-porch'), where.groups, events)).toBe(true);
    expect(dayCounts({ date: localDate(new Date(at(1))), marks: [], events }).removals).toBe(1);
    // The first day's file now says what its three comments were worth.
    expect(await countDay(where.dir, DAY, { hook: null, events })).toEqual({ date: DAY, offered: 3, pressed: 3, removals: 0, warnings: 0, readBack: 3, stillUp: 1, reactions: 4, replies: 2 });
  });

  it('asks again only for the looks Quen did not answer, and still asks after a long stop', async () => {
    const where = quenHome();
    await postedYesterday(where);
    saveCards(where.dir, '2026-12-17', oneCard('later', 555));
    // c0 is answered; the answer for c1 never comes, which ends the run without a warning.
    expect(await start(where, 1, { bridge: checkOf({ c1: null }).bridge })).toBe('0 of 1 cards posted, 0 read back, 1 of 3 looked at, stopped (no-answer)');
    expect(warnings(where)).toEqual([]);
    // Facebook warns on 12-18: three days of nothing, then a person clears it.
    record(where.groupsDir, { event: 'warning', at: iso(2) });
    saveCards(where.dir, '2026-12-18', oneCard('stopped-day', 666));
    expect(await start(where, 2)).toMatch(/^stopped/);
    expect(await start(where, 4)).toMatch(/^stopped/);
    // Meanwhile the first day is counted, which empties its day file: the looks still stand.
    expect(await countDay(where.dir, DAY, { hook: null, events: readLedger(where.groupsDir) })).not.toBeNull();
    expect(readDay(where.dir, DAY).cards).toEqual([]);
    record(where.groupsDir, { event: 'cleared', at: iso(5) });
    saveCards(where.dir, '2026-12-22', oneCard('much-later', 777));
    const quen = fakeQuen();
    expect(await start(where, 6, { bridge: quen.bridge })).toBe('1 of 1 cards posted, 1 read back, 2 of 2 looked at');
    expect(quen.steps.filter(({ kind }) => kind === 'check').map(({ id }) => id)).toEqual(['c1', 'c2']);
  });

  it('records a removed comment once, and never asks for it again', async () => {
    const where = quenHome();
    await postedYesterday(where);
    saveCards(where.dir, '2026-12-17', oneCard('later', 555));
    await start(where, 1, { bridge: checkOf({ c1: { status: 'removed' } }).bridge });
    saveCards(where.dir, '2026-12-18', oneCard('again', 666));
    record(where.groupsDir, { event: 'resumed', at: iso(1.5), groupId: 'open-porch' });
    const quen = fakeQuen();
    await start(where, 2, { bridge: quen.bridge });
    expect(quen.steps.filter(({ kind }) => kind === 'check').map(({ id }) => id)).toEqual(['later']);
    expect(readLedger(where.groupsDir).filter(({ event }: Loose) => event === 'removed')).toHaveLength(1);
  });

  it('asks for nothing that was not posted, and nothing for a day whose checks file is gone', async () => {
    const where = quenHome();
    saveCards(where.dir, DAY, cardsOf(3));
    await start(where, 0, { bridge: fakeQuen({ quen: (step) => (step.kind === 'post' ? { step: step.n, id: step.id, status: 'skipped', why: 'comments-off' } : undefined) }).bridge });
    saveCards(where.dir, '2026-12-17', oneCard('later', 555));
    expect(await start(where, 1)).toBe('1 of 1 cards posted, 1 read back, 0 of 0 looked at');
    rmSync(path.join(where.dir, 'quen', '2026-12-17-checks.json'));
    saveCards(where.dir, '2026-12-18', oneCard('third', 888));
    expect(await start(where, 2)).toBe('1 of 1 cards posted, 1 read back, 0 of 0 looked at');
    expect(stateOf(where).days['2026-12-17'].checked).toBe('gone');
  });
});
