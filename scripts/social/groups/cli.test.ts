import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildPost, offeredEvent } from './build.mjs';
import { cardFile, cardMessages } from './card.mjs';
import { run } from './cli.mjs';
import { type Loose, aboutSite, archive, DAY, example, exampleList, group, hello, NOW, offered, question, threeOld } from './fixtures.test-helper';
import { cardsDir, headPath, ledgerPath, markPath, readLedger, record, startLedger } from './ledger.mjs';
import { locked, lockPath } from './lock.mjs';
import { pickCard, planDays } from './plan.mjs';
import { cardOf, recheck } from './recheck.mjs';
import { groupListProblems, groupsPath, loadGroups } from './registry.mjs';
import { stepsFor } from './steps.mjs';
import { switchReasons } from './switches.mjs';

const HOUR = 3_600_000;
const AT = new Date(NOW).toISOString();
const vars = (values: object) => () => JSON.stringify(Object.entries(values).map(([name, value]) => ({ name, value })));
const copy = (value: Loose): Loose => JSON.parse(JSON.stringify(value));

describe('the switches', () => {
  it('lets a post out only with the switch exactly "true" and no freeze', () => {
    expect(switchReasons(vars({ GROUP_POSTS_ENABLED: 'true', SOCIAL_FREEZE: 'false' }))).toEqual([]);
    expect(switchReasons(vars({ GROUP_POSTS_ENABLED: 'true' }))).toEqual([]);
    for (const value of ['false', 'TRUE', '1', '']) expect(switchReasons(vars({ GROUP_POSTS_ENABLED: value })).join()).toMatch(/off/);
    expect(switchReasons(vars({ SOCIAL_FREEZE: 'false' })).join()).toMatch(/off/);
    expect(switchReasons(vars({ GROUP_POSTS_ENABLED: 'true', SOCIAL_FREEZE: 'true' })).join()).toMatch(/SOCIAL_FREEZE is on/);
  });
  it('refuses when the freeze cannot be read', () => {
    for (const list of [() => { throw new Error('offline'); }, () => '', () => 'null', () => '[]', () => '{}']) expect(switchReasons(list).join()).toMatch(/could not be read/);
  });
});

describe('the list of groups', () => {
  const broken = (change: (one: Loose) => void) => { const list = exampleList(); change(list.groups[0]); return groupListProblems(list).join(' | '); };
  it('takes the example, and names what is missing, wrong or unknown', () => {
    expect(groupListProblems(exampleList())).toEqual([]);
    for (const field of Object.keys(example('lake-readers')).filter((name) => name !== 'sharedAdmin')) expect(broken((one) => { delete one[field]; })).toContain(`"${field}" is missing or wrong`.replace('"permission" is missing or wrong', '"permission" is missing'));
    expect(broken((one) => { one.site = 'sometimes'; })).toMatch(/"site" is missing or wrong/);
    expect(broken((one) => { one.everyDays = 1; })).toMatch(/"everyDays"/);
    expect(broken((one) => { one.shardAdmin = 'x'; })).toMatch(/"shardAdmin" is not a known field/);
    expect(broken((one) => { one.state = 'paused'; })).toMatch(/pausedBecause/);
    expect(broken((one) => { one.id = 'open-porch'; })).toMatch(/same id/);
    for (const list of [null, {}, { groups: [] }, { groups: [null] }]) expect(groupListProblems(list as Loose)).not.toEqual([]);
  });
  it('refuses a missing list, a broken one, and the example itself', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'group-list-'));
    expect(() => loadGroups(dir)).toThrow(/could not be read/);
    writeFileSync(groupsPath(dir), JSON.stringify(exampleList()));
    expect(() => loadGroups(dir)).toThrow(/invented groups/);
    writeFileSync(groupsPath(dir), JSON.stringify({ groups: [{ ...group(), site: undefined }] }));
    expect(() => loadGroups(dir)).toThrow(/"site"/);
    writeFileSync(groupsPath(dir), JSON.stringify({ groups: exampleList().groups }));
    expect(loadGroups(dir)).toHaveLength(7);
  });
});

describe('the last check before Post', () => {
  const groups = [group()];
  const pieces = [hello()];
  const post = buildPost({ group: groups[0], groups, piece: pieces[0], day: DAY, now: NOW, events: [], stories: archive() } as Loose).post!;
  const event = offeredEvent(post, AT);
  const card = copy(cardOf(post, groups[0]));
  const check = (extra: object = {}) => recheck({ card, now: NOW, events: [event], stories: archive(), switches: [], groups, pieces, ...extra } as Loose).join(' | ');

  it('says yes for the card of today', () => expect(check()).toBe(''));
  it('says no on another day, to a card that was never offered, and to a second press', () => {
    expect(check({ now: NOW + 24 * HOUR })).toMatch(/the card is for/);
    expect(check({ events: [] })).toMatch(/never offered/);
    for (const done of ['pressing', 'pending', 'posted', 'unused', 'unanswered']) expect(check({ events: [event, { ...event, event: done }] })).toMatch(/never press twice/);
  });
  it('asks every limit again', () => {
    expect(check({ switches: ['SOCIAL_FREEZE is on'] })).toMatch(/FREEZE/);
    expect(check({ events: [event, { event: 'warning', at: AT }] })).toMatch(/warning/);
    expect(check({ events: [event, { event: 'removed', at: AT, groupId: 'open-porch' }] })).toMatch(/a post was removed/);
    expect(check({ events: [offered(DAY, 'other', 'other'), event] })).toMatch(/one group post a day/);
    expect(check({ groups: [group({ state: 'paused' })] })).toMatch(/is paused/);
  });
  it('says no when any part of the saved card was changed, or a story was', () => {
    const changed = (change: (one: Loose) => void) => { const other = copy(card); change(other); return check({ card: other }); };
    const paste = card.steps.findIndex((step: Loose) => step.text);
    expect(changed((one) => { one.post.text += ' longlivets.com'; })).toMatch(/not what the builder makes now \(post\)/);
    expect(changed((one) => { one.steps[paste].text += ' longlivets.com'; })).toMatch(/\(steps\)/);
    expect(changed((one) => { one.messages[1].content += '.'; })).toMatch(/\(messages\)/);
    expect(changed((one) => { one.file += '.'; })).toMatch(/\(file\)/);
    expect(changed((one) => { one.stopSigns.pop(); })).toMatch(/\(stopSigns\)/);
    // A piece with a story: another year changes its text, another body takes its source away.
    const piece = question({ on: '12-16', wordings: [{ open: 'Cruel Summer was #1 {years:cruel-summer} years ago today. what should be next?' }] });
    const stories = archive();
    stories.get('cruel-summer').date = { year: 2023, month: 12, day: 16 };
    const old = threeOld('open-porch');
    const dated = buildPost({ group: groups[0], groups, piece, day: DAY, now: NOW, events: old, stories } as Loose).post!;
    const look = () => check({ card: copy(cardOf(dated, groups[0])), events: [...old, offeredEvent(dated, AT)], stories, pieces: [piece] });
    expect(look()).toBe('');
    stories.get('cruel-summer').date.year = 2022;
    expect(look()).toMatch(/not what the builder makes now \(post\)/);
    stories.get('cruel-summer').body = 'It took a while.';
    expect(look()).toMatch(/does not say/);
  });
});

describe('the plan', () => {
  const plain = question({ id: 'plain', facts: [], wordings: [{ open: 'which bridge is the best?' }] });
  const plan = (groups: Loose[], pieces: Loose[], events: Loose[] = []) => planDays({ from: '2026-12-14', days: 13, events, stories: archive(), groups, pieces } as Loose)
    .filter(({ post }: Loose) => post).map(({ day, post }: Loose) => [day.slice(5), post.groupId, post.pieceId]);
  it('gives one card a day at most, says hello in each group first, and then nothing when nothing is left', () => {
    const second = { ...hello(), id: 'hello-2', own: { first: 'our first post' }, wordings: [{ open: 'hey all, first post here. which song should be a single?' }] };
    expect(plan([group(), example('saturday-club'), example('no-machines')], [question(), hello(), second])).toEqual([['12-14', 'open-porch', 'hello'], ['12-17', 'saturday-club', 'hello-2'], ['12-21', 'open-porch', 'cruel']]);
  });
  it('waits for Saturday to name the site, and puts a plain question after a fact', () => {
    expect(plan([example('saturday-club')], [question(), aboutSite()], threeOld('saturday-club'))).toEqual([['12-19', 'saturday-club', 'site'], ['12-26', 'saturday-club', 'cruel']]);
    expect(plan([example('half-read')], [question(), question({ id: 'more' }), plain], threeOld('half-read'))).toEqual([['12-14', 'half-read', 'cruel'], ['12-21', 'half-read', 'plain']]);
  });
  it('keeps the only free group for a dated piece', () => {
    const dated = question({ on: '12-18', wordings: [{ open: 'Cruel Summer again today?' }] });
    const pick = (day: string) => pickCard({ day, now: Date.parse(`${day}T17:00:00Z`), events: threeOld('open-porch'), stories: archive(), groups: [group(), example('no-machines')], pieces: [plain, dated] } as Loose).post;
    expect(pick('2026-12-16')).toBeNull();
    expect(pick('2026-12-18')!.pieceId).toBe('cruel');
  });
});

describe('the card and the steps', () => {
  const made = (extra: object = {}) => buildPost({ group: group(), groups: [group()], piece: hello(), day: DAY, now: NOW, events: [], stories: archive(), ...extra } as Loose).post!;
  const withSite = made({ site: true, piece: aboutSite(), events: threeOld('open-porch') });
  it('has the link, the reason, the rule and the text alone to copy, and no photo', () => {
    const messages = cardMessages(made(), group());
    expect(messages).toHaveLength(2);
    for (const part of [group().url, 'First post.', 'Rules read 2026-12-13', 'Text only, no photo', 'This is our first post here']) expect(messages[0].content).toContain(part);
    expect(messages[1].content).toBe(`\`\`\`\n${made().text}\n\`\`\``);
    expect(cardFile(made(), example('half-read'))).toMatch(/only in part/);
  });
  it('tells the person to say yes when asked about a fan site, and without its name where the post does not name it', () => {
    expect(cardFile(made(), group())).toContain('If someone asks whether you work on a fan site, say yes, without its name.\n');
    expect(cardFile(withSite, group())).toContain('If someone asks whether you work on a fan site, say yes.\n');
  });
  it('leaves the press, the check before it and the look at the mood of the group to a person', () => {
    const { steps } = stepsFor(made(), group());
    const press = steps.findIndex(({ do: what }: Loose) => what.startsWith('Press Post'));
    expect(steps[press].by).toBe('person');
    expect(steps[press - 1]).toMatchObject({ by: 'person', run: expect.stringContaining('record pressing') });
    expect(steps.find(({ expect: sees }: Loose) => /anything sad|nothing sad/.test(sees))!.by).toBe('person');
    // Nothing a worker runs claims to be a person.
    for (const step of steps.filter(({ by }: Loose) => by === 'worker')) expect(step.run ?? '').not.toMatch(/--actor/);
  });
  it('takes the link preview away when the post names the site, and only then', () => {
    expect(JSON.stringify(stepsFor(withSite, group()).steps)).toMatch(/take it away with its X/);
    expect(JSON.stringify(stepsFor(made(), group()).steps)).not.toMatch(/take it away with its X/);
    expect(cardFile(withSite, group())).toMatch(/link preview/);
    expect(cardFile(withSite, group())).not.toMatch(/our first post here/);
  });
  it('stops at other rules, at a post that waits for an admin, and at any dialog it does not know', () => {
    const { stopSigns } = stepsFor(made(), group());
    const sign = (words: RegExp) => stopSigns.find(({ sign: what }: Loose) => words.test(what)) as Loose;
    expect(sign(/rules of the group are not/).then).toMatch(/post nothing/);
    expect(sign(/waits for an admin/)).toMatchObject({ run: expect.stringContaining(`record pending --card ${made().postId}`), then: expect.stringMatching(/do not post it again/) });
    expect(sign(/any dialog/).then).toMatch(/without an answer/);
  });
});

describe('the ledger', () => {
  let dir: string;
  beforeEach(() => { dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-ledger-')), 'data'); });
  const lines = () => readFileSync(ledgerPath(dir), 'utf8').split('\n').filter(Boolean);
  const rewrite = (change: (all: string[]) => string[]) => writeFileSync(ledgerPath(dir), change(lines()).map((line) => `${line}\n`).join(''));
  const filled = () => { startLedger(dir, AT); record(dir, offered(DAY, 'open-porch', 'x')); record(dir, { event: 'removed', at: AT, groupId: 'open-porch' }); };

  it('reads back what was written, and takes no event for a card that never was', () => {
    filled();
    expect(readLedger(dir).map(({ event }: Loose) => event)).toEqual(['started', 'offered', 'removed']);
    expect(() => record(dir, { event: 'posted', at: AT, postId: 'x' })).toThrow(/no card was offered/);
    expect(() => record(dir, { event: 'removed', at: AT })).toThrow(/needs a group/);
  });
  it.each([
    ['emptied', () => rewrite(() => []), /empty/],
    ['cut off at the end', () => rewrite((all) => all.slice(0, -1)), /shorter or longer/],
    ['cut off in the middle of a line', () => rewrite((all) => [...all.slice(0, -1), all.at(-1)!.slice(0, 20)]), /ledger line 3/],
    ['without its first lines', () => rewrite((all) => all.slice(1)), /ledger line 1/],
    ['edited by hand', () => rewrite((all) => all.map((line) => line.replace('removed', 'resumed'))), /ledger line 3: was changed by hand/],
    ['without its head', () => unlinkSync(headPath(dir)), /shorter or longer/],
    ['gone', () => unlinkSync(ledgerPath(dir)), /no ledger/],
  ])('refuses a ledger that is %s, for reading and for writing', (_what, damage, reason) => {
    filled();
    damage();
    expect(() => readLedger(dir)).toThrow(reason);
    expect(() => record(dir, { event: 'resumed', at: AT, groupId: 'open-porch' })).toThrow(reason);
  });
  it('does not start over while anything of an earlier one is left', () => {
    filled();
    expect(() => startLedger(dir, AT)).toThrow(/there was a ledger here before/);
    // The whole folder is gone: the mark beside it still knows.
    rmSync(dir, { recursive: true });
    expect(existsSync(markPath(dir))).toBe(true);
    expect(() => startLedger(dir, AT)).toThrow(/there was a ledger here before/);
    startLedger(dir, AT, { again: true });
    expect(readLedger(dir)).toEqual([{ event: 'started', at: AT, again: true }]);
  });
});

describe('two runs at once', () => {
  it('keep the chain whole, and only one of them may press', async () => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-lock-')), 'data');
    startLedger(dir, AT);
    const card = offered(DAY, 'open-porch', 'x');
    record(dir, card);
    // On a busy PC a run can wait longer for the lock than it is willing to. It then writes nothing
    // and says so, which is right; here it simply comes again, as the next run would.
    const code = `const ledger = await import(process.argv[1]);
      const record = (...args) => { for (;;) try { return ledger.record(...args); } catch (error) { if (!/another run is still writing/.test(error.message)) throw error; } };
      for (let n = 0; n < 15; n += 1) record(process.argv[2], { event: 'removed', at: '${AT}', groupId: 'g' + n });
      try { record(process.argv[2], { event: 'pressing', at: '${AT}', postId: '${card.postId}' }); } catch {}`;
    const go = () => new Promise((done) => execFile(process.execPath, ['--input-type=module', '-e', code, new URL('./ledger.mjs', import.meta.url).href, dir], (error) => done(error)));
    expect(await Promise.all([go(), go(), go(), go()])).toEqual([null, null, null, null]);
    const names = readLedger(dir).map(({ event }: Loose) => event);
    expect(names.filter((name: string) => name === 'removed')).toHaveLength(60);
    expect(names.filter((name: string) => name === 'pressing')).toHaveLength(1);
    expect(existsSync(lockPath(dir))).toBe(false);
  }, 180_000);
  it('wait for a living owner, and take over from a dead one', () => {
    const dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-lock-')), 'data');
    writeFileSync(lockPath(dir), String(process.pid));
    expect(() => locked(dir, () => 1, 50)).toThrow(/another run is still writing/);
    writeFileSync(lockPath(dir), String(spawnSync(process.execPath, ['-e', '']).pid));
    expect(locked(dir, () => 1)).toBe(1);
  });
});

describe('the commands', () => {
  let dir: string;
  let said: string[];
  const world = { groups: [group()], pieces: [hello(), question()] };
  const call = (args: string[], extra: object = {}) => run(args, { env: { GROUP_POSTS_DIR: dir }, now: NOW, log: (line: string) => said.push(line), switches: () => [], stories: async () => archive(), ...world, ...extra } as Loose);
  const events = () => readLedger(dir).map(({ event }: Loose) => event);
  beforeEach(() => { dir = path.join(mkdtempSync(path.join(tmpdir(), 'group-posts-')), 'data'); said = []; });

  it('makes no card without a ledger, with a switch off, or after a warning, and writes nothing', async () => {
    await expect(call(['card'])).rejects.toThrow(/no ledger/);
    await call(['init']);
    expect(await call(['card'], { switches: () => ['SOCIAL_FREEZE is on'] })).toBe(1);
    expect(await call(['record', 'warning', '--note', 'slow down'])).toBe(0);
    expect(said.join('\n')).toMatch(/TELL THE PERSON WHO POSTS NOW/);
    expect(await call(['card'])).toBe(1);
    expect(said.at(-2)).toMatch(/^- Facebook gave a warning/);
    expect(said.at(-1)).toMatch(/nobody has cleared/);
    expect(existsSync(cardsDir(dir))).toBe(false);
    await call(['record', 'cleared']);
    expect(events()).toEqual(['started', 'warning', 'cleared']);
  });
  it('takes one card from offer to posted, never makes a second one that day, and lets no worker press', async () => {
    await call(['init']);
    expect(await call(['card'])).toBe(0);
    expect(await call(['card'])).toBe(1);
    expect(said.at(-1)).toMatch(/has its card already/);
    expect(await call(['recheck'], { switches: () => ['SOCIAL_FREEZE is on'] })).toBe(1);
    expect(await call(['recheck'])).toBe(0);
    for (const actor of [[], ['--actor', 'worker'], ['--actor', 'somebody']]) expect(await call(['record', 'pressing', ...actor])).toBe(1);
    expect(await call(['record', 'pressing', '--actor', 'person'], { switches: () => ['SOCIAL_FREEZE is on'] })).toBe(1);
    expect(events()).toEqual(['started', 'offered']);
    expect(await call(['record', 'pressing', '--actor', 'person'])).toBe(0);
    expect(await call(['recheck'])).toBe(1);
    await call(['record', 'posted']);
    expect(events()).toEqual(['started', 'offered', 'pressing', 'posted']);
  });
  it('notes a late answer for the card it belongs to, also after midnight and after the next card', async () => {
    await call(['init']);
    await call(['card']);
    const [, first] = readLedger(dir);
    // 00:30 in New York, the next day.
    const late = { now: Date.parse('2026-12-17T05:30:00Z') };
    expect(await call(['recheck'], late)).toBe(1);
    expect(await call(['record', 'pending'], late)).toBe(0);
    expect(readLedger(dir).at(-1)).toMatchObject({ event: 'pending', postId: first.postId });
    record(dir, offered('2026-12-18', 'another', 'x'));
    await call(['record', 'posted', '--card', first.postId], late);
    expect(readLedger(dir).at(-1)).toMatchObject({ event: 'posted', postId: first.postId });
    await expect(call(['record', 'posted', '--card', 'nope'])).rejects.toThrow(/no card was offered as nope/);
  });
  it('sees a change in the files of the card', async () => {
    await call(['init']);
    await call(['card']);
    const file = path.join(cardsDir(dir), `${DAY}.md`);
    writeFileSync(file, readFileSync(file, 'utf8').replace('favorite era?', 'See the site?'));
    expect(await call(['recheck'])).toBe(1);
    expect(said.at(-1)).toMatch(/\(file\)/);
  });
  it('starts again on purpose: the cards come along, and nothing goes out', async () => {
    await call(['init']);
    await call(['card']);
    unlinkSync(ledgerPath(dir));
    await expect(call(['init'])).rejects.toThrow(/there was a ledger here before/);
    expect(await call(['init', '--again'])).toBe(0);
    expect(events()).toEqual(['started', 'offered']);
    expect(await call(['card'], { now: NOW + 24 * HOUR })).toBe(1);
    expect(said.at(-1)).toMatch(/Nothing goes out for a week/);
    expect(await call(['card'], { now: NOW + 9 * 24 * HOUR })).toBe(1);
    expect(said.at(-1)).toMatch(/waits until a person has cleared it/);
    await call(['record', 'resumed', '--group', 'open-porch']);
    expect(await call(['card'], { now: NOW + 9 * 24 * HOUR })).toBe(0);
  });
  it('a removal tells the person who posts, and an unknown group is refused', async () => {
    await call(['init']);
    await call(['record', 'removed', '--group', 'open-porch']);
    expect(said.join('\n')).toMatch(/TELL THE PERSON WHO POSTS/);
    await expect(call(['record', 'removed', '--group', 'nope'])).rejects.toThrow(/unknown group/);
    await expect(call(['record', 'removed'])).rejects.toThrow(/needs a group/);
  });
  it('reads the groups from the local list, and a plan writes no ledger', async () => {
    await expect(call(['plan'], { groups: undefined })).rejects.toThrow(/list of groups/);
    const out = path.join(path.dirname(dir), 'plan.md');
    expect(await call(['plan', '--days', '2', '--out', out])).toBe(0);
    expect(readFileSync(out, 'utf8')).toContain('2026-12-17');
    expect(existsSync(ledgerPath(dir))).toBe(false);
  });
});
