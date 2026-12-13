import { describe, expect, it } from 'vitest';
import { createEngine, pickSet } from './engine.mjs';
import { live, vault, type Fields } from './fixtures/stories';
import { statedYears } from './links.mjs';
import { gapLabel, quotable } from './text.mjs';
import { buildVocabulary, mentions } from './vocabulary.mjs';

const vocabulary = buildVocabulary(['Our Song', 'Clean', 'All Too Well', 'White Horse']);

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
      'The first Karlie Kloss story in our archive is “Meets Karlie Kloss at the Victoria’s Secret Fashion Show” (November 13, 2013); about 13 years later comes “Taylor seen with Karlie Kloss at Arrowhead” (reported by People, November 8, 2026).',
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

  it('picks one pair for one awards night, whatever the two headlines are about', () => {
    const archive = [vault('song', '2007-12-22', '"Our Song" hits number one'), vault('award', '2009-11-11', 'Entertainer of the Year at the CMAs', { significance: 'defining' })];
    const sings = live({ id: 'a', observedOn: '2026-11-18', headline: 'Taylor sings "Our Song" at the CMAs' });
    const gives = live({ id: 'b', observedOn: '2026-11-19', headline: 'Taylor returns to the CMAs after 17 years to give an award' });
    const engine = engineWith(archive);
    const pairs = [sings, gives].flatMap((story) => engine.pairsFor(story).pairs);
    expect(new Set(pairs.map(({ older }: { older: { id: string } }) => older.id)).size).toBe(2);
    expect(pickSet(pairs)).toHaveLength(1);
  });

  it('follows a clue only to the story the clue note is about, not to another about the same album', () => {
    const radio = vault('radio', '2022-10-21', 'A six-night Midnights takeover');
    const clip = vault('clip', '2023-01-27', 'The Lavender Haze video', { snippet: 'She released it at midnight.' });
    const clue = { title: 'The trailer', confirmed: true, plant: { date: '2022-10-20', eraId: 'midnights', what: 'A trailer on Thursday night showed Midnights visuals.' }, payoff: { date: '2023-01-27', eraId: 'midnights', what: 'She released the Lavender Haze video.' } };
    expect(engineWith([radio], { clues: [clue] }).pairsFor(clip)).toEqual({ pairs: [], refused: [] });
  });
});

describe('reading names and dates', () => {
  const found = (title: string) => [...mentions({ title, lead: '', body: '' }, vocabulary).keys()];

  it('takes a short song title only in quotes', () => {
    expect(found('Our Song becomes her first No. 1')).toEqual([]);
    expect(found("She sang a bit of 'Our Song'")).toEqual(['Our Song']);
    expect(found('Clean lines and a red lip')).toEqual([]);
    expect(found('Clean, and the storm')).toEqual([]);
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
