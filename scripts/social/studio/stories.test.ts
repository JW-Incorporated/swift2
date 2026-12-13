// What a reel may say about a story, decided on the archive's data.
import { describe, expect, it } from 'vitest';
import { normalize as sharedNormalize } from '../../../packages/shared/src/redline';
import { auditFilms } from './audit.mjs';
import { distance, saysDate } from './claims.mjs';
import { rumorMark, storyFault, trusted, unsettled } from './standing.mjs';
import { CROSS_ERA, openingAlbum, storyFindings } from './stories.mjs';
import { blockedTopic, normalize, storyTopic } from './topics.mjs';

const press = [{ name: 'Billboard', url: 'https://www.billboard.com/a' }];
const fans = [{ name: 'A fan blog', url: 'https://swift.example.com/a' }];
const story = (id: string, extra = {}) => ({
  id,
  eraId: id.split('-')[1],
  title: 'A quiet day',
  summary: 'Nothing happened.',
  body: ['She sold 1.2 million copies.'],
  date: '2017-08-21',
  sources: press,
  ...extra,
});
const clue = (extra = {}) => ({
  title: 'The door',
  confirmed: true,
  sources: press,
  plant: { date: '2024-12-08', eraId: 'ttpd', what: 'A door.' },
  payoff: { date: '2025-08-12', eraId: 'tloas', what: 'An album.' },
  ...extra,
});
const dot = (label: string, confirmed: boolean) => ({
  label,
  confirmed,
  detail: '',
  sources: press,
});
const A = 'vault-1989-a';
const B = 'vault-1989-b';
const archive = (stories = [story(A), story(B, { date: '2017-08-27' })], extra = {}) => ({
  stories: new Map(stories.map((s) => [s.id, s])),
  clues: new Map([['clue-door', clue()]]),
  trails: new Map([
    ['The Snake', [dot('a', true), dot('b', true)]],
    ['Colors', [dot('a', true), dot('Karma', false)]],
  ]),
  dots: new Map([
    ['a', dot('a', true)],
    ['Karma', dot('Karma', false)],
  ]),
  theories: [
    { title: 'It came true', outcome: 'confirmed', confidence: 'official' },
    { title: 'It might be', outcome: 'open', confidence: 'plausible' },
  ],
  looks: new Map([
    ['Good Gown', { sources: press }],
    ['Blog Gown', { sources: fans }],
  ]),
  ...extra,
});
const reel = (options: object, text: object[] = []) => ({
  scenes: { s: options },
  text: text.map((t) => ({ at: 0, len: 2, ...t })),
});
const of = (options: object, books = archive()) => storyFindings(reel(options), books).join('\n');

describe('whether a story is settled', () => {
  it('passes only a confirmed grade, or an official or established source', () => {
    expect(unsettled(story(A, { confidence: 'official' }))).toBeNull();
    expect(unsettled(story(A, { confidence: 'confirmed_interview', sources: fans }))).toBeNull();
    expect(unsettled(story(A))).toBeNull();
    expect(unsettled(undefined)).toMatch(/not in the archive/);
    expect(unsettled(story(A, { sources: fans }))).toMatch(/no stated status/);
    expect(unsettled(story(A, { sources: undefined }))).toMatch(/no stated status/);
    for (const confidence of [
      'reputable_reporting',
      'plausible',
      'clowning',
      'disproven',
      'new_grade',
      null,
      '',
    ])
      expect(unsettled(story(A, { confidence })), String(confidence)).toMatch(/not confirmed/);
  });

  it('refuses a whole page that carries an open rumor, not a card that does not show it', () => {
    const open = [story(A, { rumors: [{ status: 'unconfirmed' }] })];
    expect(of({ scene: 'story-page', era: '1989', item: A }, archive(open))).toMatch(/open rumor/);
    expect(of({ scene: 'story-card', era: '1989', item: A }, archive(open))).toBe('');
  });

  it.each(['story-card', 'story-open', 'story-page'])('looks every %s up', (scene) => {
    expect(of({ scene, era: '1989', item: A })).toBe('');
    expect(of({ scene, era: '1989', item: 'vault-1989-gone' })).toMatch(/not in the archive/);
    expect(
      of({ scene, era: '1989', item: A }, archive([story(A, { confidence: 'plausible' })])),
    ).toMatch(/not confirmed/);
  });

  it('wants every clue on a trail, a map tap or a decode card confirmed', () => {
    expect(of({ scene: 'trail', trail: 'The Snake' })).toBe('');
    expect(of({ scene: 'trail', trail: 'Colors' })).toMatch(/"Karma", which nobody confirmed/);
    expect(of({ scene: 'trail', trail: 'Nope' })).toMatch(/not a trail/);
    expect(of({ scene: 'constellation', taps: ['a', 'Karma'] })).toMatch(/Karma/);
    expect(of({ scene: 'constellation', taps: ['gone'] })).toMatch(/not on the Clue Web/);
    expect(of({ scene: 'decode', era: 'tloas', clue: 'clue-door' })).toBe('');
    expect(of({ scene: 'decode', era: 'tloas', clue: 'clue-gone' })).toMatch(/not a clue/);
    const open = archive(undefined, {
      clues: new Map([['clue-door', clue({ confirmed: false })]]),
    });
    expect(of({ scene: 'decode', era: 'tloas', clue: 'clue-door' }, open)).toMatch(
      /nobody confirmed/,
    );
  });

  it('looks up every story seen on screen, named or not, and reads the hedging words', () => {
    const films = (look: object) => ({
      s: { audit: [{ at: 1, text: '', images: [], items: [], ...look }] },
    });
    const used = { s: [[0, 2]] };
    expect(auditFilms(used, films({ items: [A] }), archive())).toEqual([]);
    expect(auditFilms(used, films({ items: ['vault-1989-gone'] }), archive())[0]).toMatch(
      /not in the archive/,
    );
    const unsure = archive([story(A, { title: 'A doubtful day', sources: fans })]);
    expect(
      auditFilms(used, films({ text: 'Moments · A doubtful  day · 2017' }), unsure)[0],
    ).toMatch(/names the story/);
    expect(auditFilms(used, films({ text: 'It might be' }), archive())[0]).toMatch(
      /theory, not confirmed/,
    );
    expect(
      auditFilms(
        used,
        films({ text: 'It came true', items: ['look:Good Gown', 'era-thread-red-x'] }),
        archive(),
      ),
    ).toEqual([]);
    for (const id of ['look:Blog Gown', 'look:Gone', 'era-current-9', 'era-egg-gone'])
      expect(auditFilms(used, films({ items: [id] }), archive()), id).toHaveLength(1);
    expect(
      auditFilms(used, films({ text: 'It cost a reported $26 million. She reported for work' })),
    ).toEqual([]);
    for (const text of [
      'Reported by Us',
      'Music · Reported · May 2',
      'she reportedly',
      'unverified',
      'alleged',
      'rumored',
      'We use cookies',
    ])
      expect(auditFilms(used, films({ text })), text).toHaveLength(1);
  });
});

describe('what a planner can ask before it picks a story', () => {
  it('trusts an outlet only on a link that can be its own', () => {
    expect(trusted({ name: 'Billboard', url: 'https://evil.example/a' })).toBe(false);
    expect(trusted({ name: 'Billboard', url: 'https://billboard.com.evil.example/a' })).toBe(false);
    expect(trusted({ name: 'W Magazine', url: 'https://www.capitalfm.com/a' })).toBe(false);
    expect(trusted({ name: 'Billboard', url: 'javascript:alert(1)' })).toBe(false);
    expect(trusted({ name: 'Billboard', url: undefined })).toBe(false);
    expect(trusted({ name: 'A fan blog', url: 'https://www.yahoo.com/a' })).toBe(false);
    expect(trusted({ name: 'Billboard', url: 'https://www.billboard.com/a' })).toBe(true);
    expect(trusted({ name: 'People', url: 'https://www.yahoo.com/a' })).toBe(true);
    expect(trusted({ name: 'W Magazine', url: 'https://www.wmagazine.com/a' })).toBe(true);
    const faked = story(A, { sources: [{ name: 'Billboard', url: 'https://evil.example/a' }] });
    expect(unsettled(faked)).toMatch(/no stated status/);
  });

  it('refuses before filming whatever would stop the film', () => {
    const doubt = story(A, { body: ['She reportedly left early.'] });
    expect(storyFault(doubt)).toBeNull();
    expect(storyFault(doubt, { wholePage: true })).toMatch(/says "reportedly"/);
    expect(storyFault(story(A, { summary: 'A rumored plan.' }))).toMatch(/says "rumored"/);
    expect(
      storyFault(story(A, { body: ['It made a reported $26 million.'] }), { wholePage: true }),
    ).toBeNull();
    expect(storyFault(story(A, { tags: ['Relationship'] }))).toMatch(/private life/);
    expect(storyFault(undefined)).toMatch(/not in the archive/);
    expect(rumorMark('Vote.org reported 65,000')).toBeNull();
    expect(of({ scene: 'story-page', era: '1989', item: A }, archive([doubt]))).toMatch(
      /reportedly/,
    );
  });
});

describe('the era a story is shown under', () => {
  const folklore = story('vault-evermore-f', { title: 'folklore makes her the first woman' });
  it.each(['story-card', 'story-open', 'story-page'])('is checked for a %s', (scene) => {
    expect(of({ scene, era: 'reputation', item: A })).toMatch(
      /filed under 1989, shown under reputation/,
    );
    expect(of({ scene, era: 'evermore', item: folklore.id }, archive([folklore]))).toMatch(
      /opens with the folklore/,
    );
    const crossEra = 'The archive files this one under the era it closed.';
    expect(of({ scene, era: 'reputation', item: A, crossEra })).toMatch(/only for the stories in/);
    const snake = story('vault-1989-the-snake-video-that-announced-reputation');
    const told = (era: string, why?: string) =>
      of({ scene, era, item: snake.id, crossEra: why }, archive([snake]));
    expect(told('reputation', crossEra)).toBe('');
    expect(told('reputation')).toMatch(/filed under 1989/);
    expect(told('lover', crossEra)).toMatch(/only for the stories in/);
    expect(Object.keys(CROSS_ERA)).toContain(snake.id);
  });

  it('is checked for a decode card', () => {
    expect(of({ scene: 'decode', era: 'red', clue: 'clue-door' })).toMatch(/shown under red/);
    const crossEra = 'A reason that is long enough to read.';
    expect(of({ scene: 'decode', era: 'red', clue: 'clue-door', crossEra })).toMatch(
      /may not cross/,
    );
  });

  it('tells an album from a word that starts like one', () => {
    expect(openingAlbum('Red sells 1.2 million')).toBe('red');
    expect(openingAlbum("1989 (Taylor's Version) announced")).toBe('1989');
    expect(openingAlbum('“TTPD” joins the tour')).toBe('ttpd');
    expect(openingAlbum('Red carpet looks')).toBeNull();
    expect(openingAlbum('Reductive')).toBeNull();
  });
});

describe('blocked topics', () => {
  it('refuses politics and the guardrail list, by headline or by source', () => {
    const political = (extra: object) =>
      of({ scene: 'story-card', era: '1989', item: A }, archive([story(A, extra)]));
    expect(political({ title: 'An endorsement signed "Childless Cat Lady"' })).toMatch(/politics/);
    expect(
      political({
        sources: [{ name: 'NBC News', url: 'https://www.nbcnews.com/politics/2024-election/x' }],
      }),
    ).toMatch(/politics/);
    for (const text of ['a lawsuit', 'pregnant', 'she voted', 'a funeral', 'getting divorced'])
      expect(blockedTopic(text), text).not.toBeNull();
    expect(
      storyFindings(reel({ scene: 'era-wall' }, [{ lines: ['go *vote*'] }]), archive())[0],
    ).toMatch(/politics/);
  });

  it.each([
    'the first Calvin Harris sighting',
    'A HOCKEY DATE WITH TAYLOR LAUTNER',
    'They got engaged',
    'She is dating again',
    'He broke up with her',
    'sick with cancer',
    'her wedding week',
    'a night at Arrowhead',
    'her baby bump',
    'a custody court hearing',
    'a bomb threat',
    'he died in May',
  ])('refuses "%s", in a song too', (text) => {
    expect(blockedTopic(text)).not.toBeNull();
    if (!/broke up/.test(text)) expect(blockedTopic(text, { song: true })).not.toBeNull();
  });

  it.each([
    '"Patient Zero" is No. 1',
    'the Kids’ Choice Awards',
    'a fan-voted award',
    'on the chart dating back to 1958',
    'critics engaged with it',
    'a nude lace gown',
    'a couple of days later',
    'Travis Scott is nominated',
    'the trademark red lip',
    '"Guilty as Sin?" live',
  ])('lets "%s" through', (text) => expect(blockedTopic(text)).toBeNull());

  it('lets a song be about love, but never about hers', () => {
    const song = (title: string, extra = {}) =>
      storyTopic(story(A, { title, tags: ['Music'], ...extra }));
    expect(song('A breakup told from both sides')).toBeNull();
    expect(song('A wedding she never crashed')).toBeNull();
    expect(song('Written about her breakup with Joe Jonas')).not.toBeNull();
    expect(song('The wedding week nudges the catalog back')).not.toBeNull();
    expect(song('A breakup told from both sides', { tags: ['Lore'] })).not.toBeNull();
  });

  it('reads the tags, headline, summary, body and sources of a story', () => {
    const at = { scene: 'story-card', era: '1989', item: A };
    for (const extra of [
      { tags: ['Lore', 'Relationship'] },
      { title: 'Their wedding' },
      { summary: 'Dinner with Joe Alwyn.' },
      { body: ['A quiet start.', 'Her father was in hospital.'] },
    ])
      expect(of(at, archive([story(A, extra)])), JSON.stringify(extra)).toMatch(/touches/);
    expect(of({ scene: 'glide', path: '/?lens=the-proposal' })).toMatch(/private life/);
    expect(of({ scene: 'search', query: 'travis kelce' })).toMatch(/private life/);
  });

  it('folds text the way the shared gates expect', () => {
    for (const text of ['Fiancé’s “day” — 13!', 'ＰＲＥＧＮＡＮＴ'])
      expect(normalize(text)).toBe(sharedNormalize(text));
  });
});

describe('dates, numbers and distances in the words', () => {
  const says = (lines: string[], claims?: object[]) =>
    storyFindings(reel({ scene: 'era-wall' }, [{ lines, claims }]), archive()).join('\n');

  it('wants a record behind every one', () => {
    expect(says(['go get *lost*'])).toBe('');
    expect(says(['*6* days later'])).toMatch(/"6" with no claim/);
    expect(says(['six weeks on'])).toMatch(/"six" with no claim/);
    expect(says(['back in August'])).toMatch(/"august" with no claim/);
  });

  it('works a distance out from the two dates', () => {
    const six = { says: '6 days later', from: A, to: B, unit: 'days' };
    expect(says(['the video came', '*6* *days* later'], [six])).toBe('');
    expect(says(['the video came', '3 days later'], [{ ...six, says: '3 days later' }])).toMatch(
      /is 6 days/,
    );
    expect(says(['6 days later'], [{ ...six, unit: 'weeks' }])).toMatch(/does not say weeks/);
    expect(distance('2017-08-21', '2017-09-04', 'weeks')).toBe(2);
    expect(distance('2017-08-21', '2017-08-27', 'weeks')).toBeNull();
    expect(distance('2016-08-21', '2017-08-20', 'years')).toBe(0);
  });

  it('checks a date and a quoted number against their own fields', () => {
    const date = { says: 'August 2017', story: A, field: 'date' };
    expect(says(['planted', 'August 2017'], [date])).toBe('');
    expect(says(['planted', 'August 2018'], [{ ...date, says: 'August 2018' }])).toMatch(
      /dated 2017-08-21/,
    );
    expect(
      says(['1.2 million copies'], [{ says: '1.2 million copies', story: A, field: 'body' }]),
    ).toBe('');
    expect(
      says(['2 million copies'], [{ says: '2 million copies', story: A, field: 'title' }]),
    ).toMatch(/does not say/);
    expect(saysDate(['21'], '2017-08-21')).toBe(false);
    expect(saysDate(['august', '22', '2017'], '2017-08-21')).toBe(false);
  });

  it('counts the eras and dates a clue', () => {
    expect(says(['twelve eras'], [{ says: 'twelve', count: 'eras' }])).toBe('');
    expect(says(['eleven eras'], [{ says: 'eleven', count: 'eras' }])).toMatch(/there are 12 eras/);
    expect(
      says(['December 2024'], [{ says: 'December 2024', clue: 'clue-door', at: 'plant' }]),
    ).toBe('');
    expect(
      says(['December 2024'], [{ says: 'December 2024', clue: 'clue-door', at: 'payoff' }]),
    ).toMatch(/2025-08-12/);
  });
});
