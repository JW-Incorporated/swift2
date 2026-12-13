import { describe, expect, it } from 'vitest';
import { buildPost } from './build.mjs';
import { type Loose, answer, archive, DAY, example, exampleList, group, NOW, offered, question, timeline } from './fixtures.test-helper';
import { PIECES } from './pieces.mjs';
import { namesSite, SITE_LINES, textProblems } from './text-rules.mjs';

const at = (day: string, time = '17:00') => Date.parse(`${day}T${time}:00Z`);
const build = (extra: Loose = {}) => {
  const { groups = exampleList().groups } = extra;
  return buildPost({ group: group(), piece: timeline(), day: DAY, now: extra.day ? at(extra.day) : NOW, events: [], stories: archive(), ...extra, groups } as Loose);
};
const why = (extra: Loose = {}) => {
  const { post, reasons } = build(extra);
  expect(post === null).toBe(reasons.length > 0);
  return reasons.join(' | ');
};
/** An earlier post without the site, so the next one may name it. */
const gaveFirst = [offered('2026-12-01', 'open-porch', 'other')];
const gaveIn = (id: string) => [offered('2026-12-01', id, 'other')];

describe('a post that is allowed', () => {
  it('is put together from the stories, with their dates, and is text only', () => {
    const { post, reasons } = build();
    expect(reasons).toEqual([]);
    expect(post!.text).toBe('Some of the ways she has told everyone:\n\n2012: Red, from her living room\n2022: Midnights, in the middle of a speech at the VMAs\n\nWhich one was the best?');
    // The stories have an approved photo with a credit, and it still goes nowhere.
    expect(JSON.stringify(post)).not.toMatch(/agency|photo|attach/i);
  });
  it('names the site in our fixed words only, above the question', () => {
    const { post } = build({ site: true, events: gaveFirst });
    expect(SITE_LINES.filter((line: string) => post!.text.includes(line))).toHaveLength(1);
    expect(post!.text.indexOf('longlivets.com')).toBeLessThan(post!.text.indexOf('Which one'));
  });
  it('may end without a question', () => expect(why({ piece: question(), wording: 1 })).toBe(''));
});

describe('the rules of the group', () => {
  it('names the site only where the group lets us', () => {
    expect(why({ group: group({ site: 'never' }), site: true, events: gaveFirst })).toMatch(/does not allow promotion/);
    expect(why({ group: group({ site: 'something else' }), site: true, events: gaveFirst })).toMatch(/does not allow promotion/);
    expect(why({ group: example('half-read'), site: true, events: gaveIn('half-read') })).toMatch(/read only in part/);
  });
  it('wants the admin to have said yes, on this day or before', () => {
    const asks = (permission: object) => why({ group: example('lake-readers', { permission }), site: true, events: gaveIn('lake-readers') });
    expect(asks({ state: 'none' })).toMatch(/admin's permission/);
    expect(asks({ state: 'refused', on: '2026-12-15' })).toMatch(/admin's permission/);
    expect(asks({ state: 'granted', on: '2026-12-17' })).toMatch(/admin's permission/);
    expect(asks({ state: 'granted', on: '2026-12-15' })).toBe('');
  });
  it('a Saturday post keeps to the hours when it is Saturday from the West Coast to Central Europe', () => {
    const sat = (day: string, now: number) => why({ group: example('saturday-club'), site: true, events: gaveIn('saturday-club'), day, now });
    expect(sat('2026-12-19', at('2026-12-19'))).toBe('');
    expect(sat('2026-12-16', NOW)).toMatch(/Saturdays only/);
    // Friday evening in New York is Saturday in UTC, and Saturday evening there is Sunday.
    expect(sat('2026-12-18', at('2026-12-19', '01:00'))).toMatch(/Saturdays only/);
    expect(sat('2026-12-19', at('2026-12-20', '00:30'))).toMatch(/Saturdays only/);
    for (const [time, fits] of [['07:59', false], ['08:00', true], ['21:59', true], ['22:00', false]] as const) expect(sat('2026-12-19', at('2026-12-19', time)) === '').toBe(fits);
    // The day of the card and the clock both have to say Saturday.
    expect(sat('2026-12-19', at('2026-12-18'))).toMatch(/Saturdays only/);
    expect(sat('2026-12-18', at('2026-12-19'))).toMatch(/Saturdays only/);
    for (const weekday of ['2026-12-18', '2026-12-20']) expect(sat(weekday, at(weekday))).toMatch(/Saturdays only/);
  });
  it('never names the site in our first post, or twice in a row', () => {
    expect(why({ site: true })).toMatch(/first post in a group never/);
    expect(why({ site: true, events: [offered('2026-12-01', 'open-porch', 'other', { namesSite: true })] })).toMatch(/last post .* named the site/);
  });
  it.each(['banned', 'unclear'])('AI text %s: no card at all', (aiText) => expect(why({ group: group({ aiText }) })).toMatch(/bans AI text, or may ban it/));
  it('refuses a paused or closed group, another or an unknown language, and rules read too long ago or not yet', () => {
    expect(why({ group: example('other-tongue') })).toMatch(/is paused: nobody has checked which language/);
    expect(why({ group: group({ state: 'closed' }) })).toMatch(/is closed/);
    for (const language of ['es', 'unknown']) expect(why({ group: group({ language }) })).toMatch(/does not talk in English/);
    expect(why({ group: group({ rulesReadOn: '2026-11-16' }) })).toBe('');
    expect(why({ group: group({ rulesReadOn: '2026-11-15' }) })).toMatch(/read them again/);
    expect(why({ group: group({ rulesReadOn: '2026-12-17' }) })).toMatch(/read them again/);
  });
});

describe('the limits', () => {
  it('one a day in all, one per group per week', () => {
    expect(why({ events: [offered(DAY, 'other', 'other')] })).toMatch(/one group post a day/);
    expect(why({ events: [offered('2026-12-10', 'open-porch', 'other')] })).toMatch(/less than 7 days/);
    expect(why({ events: [offered('2026-12-09', 'open-porch', 'other')] })).toBe('');
    expect(why({ group: group({ everyDays: 14 }), events: [offered('2026-12-09', 'open-porch', 'other')] })).toMatch(/less than 14 days/);
  });
  it('a card without an answer counts as posted; only an unpressed skip gives the day back', () => {
    const card = offered(DAY, 'other', 'other');
    expect(why({ events: [card, answer('skipped', card)] })).toBe('');
    for (const done of ['pressing', 'pending', 'posted']) expect(why({ events: [card, answer(done, card), answer('skipped', card)] })).toMatch(/one group post a day/);
  });
  it('never the same piece in two groups on one day, or soon after, or in the same words', () => {
    expect(why({ events: [offered(DAY, 'other', 'announcements')] })).toMatch(/another group on the same day/);
    expect(why({ wording: 1, events: [offered('2026-12-01', 'other', 'announcements')] })).toMatch(/less than 28 days/);
    expect(why({ events: [offered('2026-11-01', 'other', 'announcements')] })).toMatch(/in these words before/);
    expect(why({ wording: 1, events: [offered('2026-11-01', 'other', 'announcements')] })).toBe('');
    expect(why({ events: [offered('2026-11-01', 'other', 'other', { prose: 'Some of the ways she has told everyone: things. Which one was the best?' })] })).toMatch(/too close to an earlier post/);
  });
  it('a warning stops all for 72 hours, and until a person has cleared it', () => {
    const warning = (hours: number) => ({ event: 'warning', at: new Date(NOW - hours * 3_600_000).toISOString() });
    const cleared = { event: 'cleared', at: new Date(NOW).toISOString() };
    expect(why({ events: [warning(71), cleared] })).toMatch(/Nothing goes out for 72 hours/);
    expect(why({ events: [warning(73)] })).toMatch(/nobody has cleared/);
    expect(why({ events: [cleared, warning(73)] })).toMatch(/nobody has cleared/);
    expect(why({ events: [warning(73), cleared] })).toBe('');
  });
  it('a ledger that was started again stops all for a week, and each group until a person cleared it', () => {
    const again = (days: number) => [{ event: 'started', again: true, at: new Date(NOW - days * 86_400_000).toISOString() }];
    const cleared = { event: 'resumed', at: new Date(NOW).toISOString(), groupId: 'open-porch' };
    expect(why({ events: [...again(6), cleared] })).toMatch(/Nothing goes out for a week/);
    expect(why({ events: again(8) })).toMatch(/waits until a person has cleared it/);
    expect(why({ events: [...again(8), cleared] })).toBe('');
    expect(why({ events: [{ event: 'started', again: false, at: new Date(NOW).toISOString() }] })).toBe('');
  });
});

describe('two groups with one admin', () => {
  const old = offered('2026-11-01', 'lake-readers-2', 'other');
  const inLake = (events: Loose[], extra: object = {}) => why({ group: example('lake-readers'), events, ...extra });
  it('a removal in one pauses both, and no other group, until a person has looked', () => {
    const trouble = answer('removed', old);
    expect(inLake([old, trouble])).toMatch(/in lake-readers-2\. Invented Lake Readers is paused/);
    expect(why({ group: example('lake-readers-2'), events: [old, trouble] })).toMatch(/is paused until a person has looked/);
    expect(why({ events: [old, trouble] })).toBe('');
    expect(inLake([old, trouble, answer('resumed', offered('2026-11-01', 'lake-readers', 'other'))])).toBe('');
  });
  it('a post that waits for the admin holds both, until it is up or a person has looked', () => {
    const pending = answer('pending', old);
    expect(inLake([old, pending])).toMatch(/still waits for its admin/);
    expect(inLake([old, pending, answer('posted', old)])).toBe('');
    expect(inLake([old, pending, answer('resumed', old)])).toBe('');
  });
  it('a question the admin has not answered holds both', () => {
    const groups = exampleList().groups.map((one: Loose) => (one.id === 'lake-readers-2' ? { ...one, permission: { state: 'asked', on: '2026-12-14' } } : one));
    expect(inLake([], { groups })).toMatch(/has not answered our question/);
    expect(why({ groups })).toBe('');
  });
});

describe('the facts', () => {
  const says = (open: string, extra: object = {}) => why({ piece: question({ wordings: [{ open: `${open}\n\nWhich one is yours?` }], ...extra }) });
  it('refuses a story that is held, gone, or does not say the quote', () => {
    const stories = archive();
    stories.get('midnights-vmas').hold = 'unconfirmed (rumor)';
    expect(why({ stories })).toMatch(/is held: unconfirmed/);
    stories.delete('midnights-vmas');
    expect(why({ stories })).toMatch(/is not in the archive/);
    const corrected = archive();
    corrected.get('midnights-vmas').body = 'After a speech.';
    expect(why({ stories: corrected })).toMatch(/does not say/);
  });
  it('believes the body of a story, not its headline or its lead', () => {
    const piece = timeline({ facts: [{ story: 'red-hangout', quote: 'Red announced from her kitchen' }, timeline().facts[1]] });
    expect(why({ piece })).toMatch(/does not say "Red announced from her kitchen"/);
    const stories = archive();
    stories.get('red-hangout').lead = 'Red announced from her kitchen';
    expect(why({ piece, stories })).toMatch(/does not say/);
    // A name that only the headline has is no evidence either.
    expect(says('Cruel Summer hits Nashville.')).toMatch(/not in its sources/);
    const named = archive();
    named.get('cruel-summer').title = 'Cruel Summer in Nashville';
    expect(why({ stories: named, piece: question({ wordings: [{ open: 'Cruel Summer in Nashville.' }] }) })).toMatch(/not in its sources .*Nashville/);
  });
  it.each([
    ['Cruel Summer needed five years.', 'five'],
    ['Cruel Summer got there in 2022.', '2022'],
    ['Cruel Summer, the biggest of them.', 'biggest'],
    ['Cruel Summer and Madonna.', 'Madonna'],
    ['Cruel Summer and "August Nights" again.', '"August Nights"'],
  ])('refuses "%s"', (text, missing) => {
    expect(says(text)).toMatch(new RegExp(`not in its sources .*${missing}`));
  });
  it('checks each line against its own story, not against its neighbour', () => {
    const rows = [{ story: 'red-hangout', say: 'Midnights, from her living room' }];
    expect(why({ piece: timeline({ rows }) })).toMatch(/\(line\): Midnights/);
  });
  it('counts years only on the day itself', () => {
    const piece = question({ on: '10-23', wordings: [{ open: 'Cruel Summer hit No. 1 {years:cruel-summer} years ago today.' }] });
    expect(build({ piece, day: '2026-10-23', group: group({ rulesReadOn: '2026-10-20' }) }).post!.text).toContain('3 years ago today');
    expect(why({ piece })).toMatch(/out of season/);
  });
});

describe('the words', () => {
  it('stop the post', () => {
    expect(why({ piece: question({ wordings: [{ open: 'Cruel Summer again. My favorite.' }], own: { my: 'for this test' } }) })).toMatch(/the text speaks for the person who posts/);
  });
  it.each([
    ['I cried at this. Did you?', /speaks for the person/],
    ['Still not over this one.', /a feeling or a life/],
    ['Still thinking about that night.', /a feeling or a life/],
    ['She wrote it while the rest of us were in school.', /a feeling or a life/],
    ['Tell us everything.', /tells people what to do/],
    ['Write your score before you open the comments.', /tells people what to do/],
    ['Does anyone know when this came out?', /pretends not to know/],
    ['Our community loves this. Do you?', /brand/],
    ['Comment below! Which one?', /begs/],
    ['Which one? See longlivets.com', /the site/],
    ['Which one? It is on the Long Live app', /the site/],
    ['Which one? https://example.test/x', /the site/],
    ['Which one? Link in comments', /the site/],
    ['Which one — this?', /machine/],
    ['Which one? #Swifties', /hashtag/],
    ['Is she pregnant?', /blocked topic/],
    ['Is the lawsuit over?', /blocked topic/],
  ])('refuses "%s"', (text, reason) => {
    expect(textProblems(text).join(' | ')).toMatch(reason);
  });
  it('knows song titles, and lets a post end without a question', () => {
    expect(namesSite('Is Long Live the best closer?')).toBe(false);
    expect(textProblems('Is "I Can See You" the best vault track?')).toEqual([]);
    expect(textProblems('Our Song was a talent show song.')).toEqual([]);
  });
  it('refuses other words for the site than our own', () => {
    expect(textProblems('See longlivets.com, the best site. Which one?', { siteLine: 'See longlivets.com, the best site.' }).join()).toMatch(/not on the list/);
  });
});

describe('the pieces', () => {
  it.each(PIECES.map((piece: Loose) => [piece.id, piece]))('%s has two wordings that pass the word rules, and a source for every line', (_id, piece: Loose) => {
    expect(piece.wordings.length).toBeGreaterThanOrEqual(2);
    const sources = new Set(piece.facts.map(({ story }: Loose) => story));
    for (const { story } of piece.rows ?? []) expect(sources).toContain(story);
    const said = (text?: string) => text?.replace(/\{years:[\w-]+\}/, '19');
    const lines = (piece.rows ?? []).map(({ label, say }: Loose) => `${label ?? ''}: ${say}`).join('\n');
    for (const { open, close } of piece.wordings) expect(textProblems([said(open), lines, close].filter(Boolean).join('\n\n'))).toEqual([]);
  });
  it('do not all end in a question', () => {
    const ends = PIECES.flatMap((piece: Loose) => piece.wordings.map(({ open, close }: Loose) => (close ?? open).trim().endsWith('?')));
    expect(ends.filter((asks: boolean) => !asks).length).toBeGreaterThan(ends.length / 3);
  });
});
