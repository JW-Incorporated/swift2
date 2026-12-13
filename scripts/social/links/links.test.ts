import { describe, expect, it } from 'vitest';
import { createEngine, pickSet } from './engine.mjs';
import { factGate } from './fact-gate.mjs';
import { statedYears } from './links.mjs';
import { recentUse } from './recent-use.mjs';
import { BAR } from './score.mjs';
import { liveStory, loadArchive, vaultStory } from './stories.mjs';
import { gapLabel, quotable } from './text.mjs';
import { blockedTopic } from './topics.mjs';
import { buildVocabulary, loadSongs, mentions } from './vocabulary.mjs';

const vocabulary = buildVocabulary(['Our Song', 'Clean', 'All Too Well', 'White Horse']);

type Fields = Record<string, unknown>;
const vault = (slug: string, date: string, title: string, { snippet = '', context = '', ...rest }: Fields = {}) => {
  const [year, month, day] = date.split('-').map(Number);
  return vaultStory({
    id: `vault-${slug}`,
    slug,
    eraId: 'x',
    item: {
      year, month, day, title, snippet, category: 'music',
      moment: { context, sources: [{ outlet: 'AP', url: 'https://apnews.com/a' }], photos: [{ url: 'https://img.example/p.jpg', credit: 'AP' }] },
      ...rest,
    },
  });
};
const live = (fields: Fields = {}) =>
  liveStory({
    id: 'live-1', observedOn: '2026-11-08', headline: 'Taylor seen with Karlie Kloss at Arrowhead', summary: '', detail: '', status: 'reported',
    confidence: 'reputable_reporting', redlineOk: true, entities: ['Karlie Kloss'], mediaKind: 'image', imageUrl: 'https://img.example/n.jpg',
    sources: [{ name: 'People', url: 'https://people.com/a' }], ...fields,
  });

const meets = vault('meets-kloss', '2013-11-13', "Meets Karlie Kloss at the Victoria's Secret Fashion Show");
const engineWith = (archive: unknown[], options: Fields = {}) => createEngine({ archive, vocabulary, ...options });
const only = (archive: unknown[], newer: unknown, options: Fields = {}) => {
  const { pairs, refused } = engineWith(archive, options).pairsFor(newer);
  return { pair: pairs[0], refused: refused[0] };
};

describe('finding a pair', () => {
  it('joins two stories by a person both headlines name, with the evidence on each side', () => {
    const { pair } = only([meets], live());
    expect(pair.link).toMatchObject({ type: 'person', name: 'Karlie Kloss', evidence: { old: { field: 'title' }, new: { field: 'title' } } });
    expect(pair.sentence).toBe(
      'The first Karlie Kloss story in our archive is “Meets Karlie Kloss at the Victoria’s Secret Fashion Show” (November 13, 2013); about 13 years later comes “Taylor seen with Karlie Kloss at Arrowhead” (reported November 8, 2026).',
    );
  });

  it('favours the older story a new headline counts back to', () => {
    const stage = vault('cma-2013', '2013-11-06', 'An award at the CMAs');
    const score = (headline: string) => engineWith([stage]).judge(stage, live({ observedOn: '2026-11-18', headline })).score;
    expect(score('Taylor returns to the CMAs after 13 years')).toBeGreaterThan(score('Taylor returns to the CMAs after 9 years'));
  });

  it('gives nothing when a name is only in passing, or the two stories are one episode', () => {
    const passing = vault('road-trip', '2014-03-06', 'A California road trip', { context: 'Karlie Kloss drove.' });
    expect(only([passing], live()).pair).toBeUndefined();
    const lastYear = vault('last-year', '2025-11-13', 'Dinner with Karlie Kloss');
    expect(engineWith([lastYear]).pairsFor(live())).toEqual({ pairs: [], refused: [] });
  });

  it('prefers a rare name to a common one', () => {
    const crowd = Array.from({ length: 30 }, (_, i) => vault(`k${i}`, `${2014 + (i % 10)}-${1 + (i % 12)}-03`, `Evening ${i} with Karlie Kloss`));
    expect(engineWith([meets, ...crowd]).judge(meets, live()).score).toBeLessThan(engineWith([meets]).judge(meets, live()).score);
  });

  it('does not call it the first when an earlier story names her, even a held one or only in its body', () => {
    const held = vault('held', '2012-01-01', 'A rumored lunch', { context: 'Karlie Kloss was there.' });
    expect(held.hold).toBe('unconfirmed');
    expect(only([held, meets], live()).pair.sentence).not.toMatch(/first/);
  });

  it('marks an anniversary only when the new story counts the years and the old one is a landmark', () => {
    const debut = vault('debut', '2006-10-24', 'The album arrives', { significance: 'defining' });
    const turns = vault('turns', '2026-10-24', 'The debut turns 20');
    expect(only([debut], turns).pair.sentence).toBe('20 years to the day after “The album arrives” (October 24, 2006) came “The debut turns 20” (October 24, 2026).');
    expect(only([debut], vault('other', '2026-10-24', 'A night at the movies')).pair).toBeUndefined();
    const liveTurns = live({ observedOn: '2026-10-24', headline: 'The debut turns 20' });
    expect(engineWith([debut]).pairsFor(liveTurns)).toEqual({ pairs: [], refused: [] });
  });

  it('follows a confirmed clue from its plant to its payoff, and never an unconfirmed one', () => {
    const plant = vault('finale', '2024-12-08', 'The final bow in Vancouver', { snippet: 'She left through an orange door.' });
    const payoff = vault('album', '2025-08-13', 'The orange album is announced', { snippet: 'A podcast reveal.' });
    const clue = { title: 'The orange door', confirmed: true, plant: { date: '2024-12-08', what: 'An orange door at the final show in Vancouver.' }, payoff: { date: '2025-08-12', what: 'The podcast announced the orange album.' } };
    expect(only([plant], payoff, { clues: [clue] }).pair.link).toMatchObject({ type: 'clue-pair' });
    expect(engineWith([plant], { clues: [{ ...clue, confirmed: false }] }).pairsFor(payoff)).toEqual({ pairs: [], refused: [] });
  });

  it('keeps a thread and a round number of days as links too weak to stand alone', () => {
    const then = vault('then', '2020-01-01', 'One evening', { threadIds: ['t'] });
    const now = vault('now', '2025-06-23', 'Another morning', { threadIds: ['t'] });
    const { pair, refused } = only([then], now, { threads: [{ id: 't', title: 'End Game' }] });
    expect(pair).toBeUndefined();
    expect([refused.link, ...refused.others].map(({ type }: { type: string }) => type).sort()).toEqual(['round-days', 'thread']);
  });

  it('picks no older story, no name and no new story twice', () => {
    const again = live({ id: 'live-2', observedOn: '2026-12-01' });
    const engine = engineWith([meets, vault('trip', '2014-03-06', 'On the road with Karlie Kloss')]);
    expect(pickSet([live(), again].flatMap((story) => engine.pairsFor(story).pairs))).toHaveLength(1);
  });
});

describe('stories that may not be used', () => {
  it.each([
    ['a rumour', live({ status: 'rumor' }), 'unconfirmed (rumor)'],
    ['a row the redline check did not clear', live({ redlineOk: false }), 'withdrawn or not cleared'],
    ['a retracted row', live({ retractedAt: '2026-11-09' }), 'withdrawn or not cleared'],
    ['a story only a gossip outlet stands behind', live({ sources: [{ name: 'TMZ', url: 'https://www.tmz.com/a' }] }), 'only refused outlets as sources'],
    ['an unconfirmed vault story', vault('u', '2026-08-09', 'A dinner with Karlie Kloss', { confidence: 'plausible' }), 'unconfirmed (plausible)'],
    ['a story told by another', vault('c', '2026-08-09', 'A dinner with Karlie Kloss', { coveredBy: 'x' }), 'told by another story (x)'],
  ])('holds %s', (_name, story, reason) => {
    expect(story.hold).toBe(reason);
    expect(only([meets], story).pair).toBeUndefined();
  });

  it('drops a photo a refused outlet supplied or is credited with', () => {
    expect(live({ imageUrl: 'https://imagez.tmz.com/x.jpg' }).photo).toBeNull();
    const credited = vault('p', '2014-01-01', 'A walk', { moment: { sources: [{ outlet: 'AP', url: 'https://apnews.com/a' }], photos: [{ url: 'https://img.example/p.jpg', credit: 'via Us Weekly' }] } });
    expect(credited.photo).toBeNull();
  });

  it('marks a picture our credit says is of another night', () => {
    const photoOf = (credit: string) => vault('p', '2014-01-01', 'A walk', { moment: { sources: [{ outlet: 'AP', url: 'https://apnews.com/a' }], photos: [{ url: 'https://img.example/p.jpg', credit }] } }).photo;
    expect(photoOf('Wikimedia Commons (archival, era context; not the tour)').standIn).toBe(true);
    expect(photoOf('Kevin Mazur/Getty Images').standIn).toBe(false);
  });

  it.each([
    ['A quiet dinner with Harry Styles', 'music', 'past relationship'],
    ['The call with Kanye West', 'music', 'feud'],
    ['A fan died at the show', 'tour', 'grief or violence'],
    ['The lawsuit is thrown out', 'business', 'legal dispute'],
    ['An endorsement before the election', 'business', 'politics'],
    ['A selfie with Prince William and Prince George', 'tour', 'children'],
    ['Taylor and Travis marry', 'relationship', null],
  ])('%s -> %s', (title, category, reason) => {
    expect(blockedTopic({ title, lead: '', category })).toBe(reason);
  });

  it('refuses an older story we posted lately, by link, campaign or words', () => {
    const post = { item: null, campaign: 'a', words: new Set<string>() };
    expect(recentUse(meets, [{ ...post, item: 'meets-kloss' }])).toBe('a');
    expect(recentUse(meets, [{ ...post, campaign: 'then-now:meets-kloss' }])).toBe('then-now:meets-kloss');
    expect(recentUse(meets, [{ ...post, words: new Set(['karlie', 'kloss', 'victoria', 'secret', 'fashion']) }])).toBe('a');
    expect(recentUse(meets, [{ ...post, words: new Set(['karlie', 'kloss']) }])).toBeNull();
    expect(only([meets], live(), { posts: [{ ...post, item: 'meets-kloss' }] }).refused.refused).toMatch(/posted in the last 60 days/);
  });
});

describe('the fact gate', () => {
  const { pair } = only([meets], live());
  const check = (sentence: string) => factGate({ ...pair, sentence });

  it('passes the engine’s own sentence', () => expect(check(pair.sentence)).toEqual([]));

  it.each([
    ['a changed date', 'November 13, 2013', 'November 14, 2013'],
    ['a live date told as an event date', 'reported November 8', 'November 8'],
    ['a changed distance', 'about 13 years', 'about 15 years'],
    ['a name neither story has', 'later comes', 'later, with Gigi Hadid, comes'],
    ['a number neither story has', 'later comes', 'and 40 parties later comes'],
    ['a number written as a word', 'later comes', 'and twelve parties later comes'],
    ['an order nobody counted', 'later comes', 'later she is back for the first time:'],
    ['a record nobody sourced', 'later comes', 'later comes the most watched:'],
    ['an altered headline', 'Meets Karlie Kloss at', 'Befriends Karlie Kloss at'],
  ])('refuses %s', (_name, from, to) => {
    expect(pair.sentence).toContain(from);
    expect(check(pair.sentence.replace(from, to))).not.toEqual([]);
  });

  it('refuses "the first ... in our archive" when the count does not say so', () => {
    const link = { ...pair.link, standing: { first: false, last: false } };
    expect(factGate({ ...pair, link })).not.toEqual([]);
  });
});

describe('reading names and dates', () => {
  const found = (title: string) => [...mentions({ title, lead: '', body: '' }, vocabulary).keys()];

  it('takes a short song title only in quotes or at the head of a headline', () => {
    expect(found('Our Song becomes her first No. 1')).toEqual(['Our Song']);
    expect(found("She sang a bit of 'Our Song'")).toEqual(['Our Song']);
    expect(found('Clean lines and a red lip')).toEqual([]);
    expect(found('Clean, and the storm')).toEqual(['Clean']);
  });

  it('reads the longest name, not a shorter one inside it', () => {
    expect(found('A night at the Grammy Museum')).toEqual(['Grammy Museum']);
  });

  it('hears the years a story counts, and not an age', () => {
    expect(statedYears({ title: 'Back after 13 years', lead: 'The debut turns 20.' })).toEqual([13, 20]);
    expect(statedYears({ title: 'The 15-year-old on the roster', lead: '' })).toEqual([]);
  });

  it('never rounds a distance up past what is true', () => {
    const story = (year: number, month: number) => ({ kind: 'vault', date: { year, month, day: 1 } });
    expect(gapLabel(story(2010, 3), story(2026, 10))).toBe('more than 16 years');
    expect(gapLabel(story(2013, 11), story(2026, 10))).toBe('about 13 years');
  });

  it('sets quotes inside a headline as single quotes', () => {
    expect(quotable('The "Blank Space" castle, and Taylor\'s view.')).toBe('The ‘Blank Space’ castle, and Taylor’s view');
  });
});

describe('the real archive', () => {
  it('gives only pairs above the bar whose sentence passes the gate, and no held story', async () => {
    const [archive, songs] = await Promise.all([loadArchive(undefined), loadSongs()]);
    const engine = createEngine({ archive, vocabulary: buildVocabulary(songs) });
    const pairs = archive.filter(({ date }) => date.year >= 2026).flatMap((story) => engine.pairsFor(story).pairs);
    expect(pairs.length).toBeGreaterThan(0);
    for (const pair of pairs) {
      expect(pair.score).toBeGreaterThanOrEqual(BAR);
      expect([pair.older.hold, pair.newer.hold]).toEqual([null, null]);
      expect(factGate(pair)).toEqual([]);
    }
  });
});
