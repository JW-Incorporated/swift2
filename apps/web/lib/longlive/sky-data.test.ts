import { describe, expect, it } from 'vitest';
import { skyEraPath, skyStarPath, skyThreadPath } from './findable-paths';
import {
  DAY_MAX_WINDOW,
  dayName,
  dayReach,
  isDayLabel,
  isRealDay,
  parseSkyHash,
  skyHash,
  starFacts,
  starsOnDay,
  waitLabel,
} from './sky-data';

// The helpers the canvas and the server share (docs/specs/2026-12-23-the-sky.md).

const on = (...dates: string[]) => dates.map((d) => ({ d }));

describe('the stories of a day', () => {
  it('takes the day itself, in any year, when it has enough', () => {
    const stars = on('2009-03-14', '2015-03-14', '2015-03-15', '2022-03-14', '2022-07-01');
    expect(starsOnDay(stars, 3, 14)).toEqual({ stars: [0, 1, 3], window: 0 });
  });

  it('takes in the days either side, one at a time, when the day is thin, and says how many', () => {
    const stars = on('2009-03-14', '2015-03-15', '2018-03-12', '2022-07-01');
    expect(starsOnDay(stars, 3, 14)).toEqual({ stars: [0, 1, 2], window: 2 });
  });

  it('stops widening at the limit, with whatever it has', () => {
    const stars = on('2009-03-14', '2015-03-25');
    expect(starsOnDay(stars, 3, 14)).toEqual({ stars: [0], window: DAY_MAX_WINDOW });
    expect(starsOnDay(on('2015-08-01'), 3, 14)).toEqual({ stars: [], window: DAY_MAX_WINDOW });
  });

  it('wraps the year: the first of January is one day from the last of December', () => {
    const stars = on('2012-12-31', '2014-01-01', '2019-01-02');
    expect(starsOnDay(stars, 1, 1)).toEqual({ stars: [0, 1, 2], window: 1 });
  });

  it('gives the 29th of February its own place', () => {
    const stars = on('2016-02-29', '2020-02-29', '2024-02-29', '2021-03-01');
    expect(starsOnDay(stars, 2, 29)).toEqual({ stars: [0, 1, 2], window: 0 });
  });

  it('never finds a story whose day the vault does not know, on the 1st or any day near it', () => {
    // "Early 2015", "August 2016" and "Spring 2007" are stored as the 1st of a month.
    const stars = [
      { d: '2015-01-01', r: 1 as const },
      { d: '2014-01-01' },
      { d: '2016-08-01', r: 1 as const },
      { d: '2019-08-01' },
      { d: '2007-04-01', r: 1 as const },
    ];
    expect(starsOnDay(stars, 1, 1)).toEqual({ stars: [1], window: DAY_MAX_WINDOW });
    expect(starsOnDay(stars, 8, 1)).toEqual({ stars: [3], window: DAY_MAX_WINDOW });
    expect(starsOnDay(stars, 4, 2)).toEqual({ stars: [], window: DAY_MAX_WINDOW });
  });

  it('finds nothing for a day that does not exist', () => {
    expect(starsOnDay(on('2016-02-29'), 2, 30)).toEqual({ stars: [], window: 0 });
    expect(isRealDay(2, 30)).toBe(false);
    expect(isRealDay(13, 1)).toBe(false);
    expect(isRealDay(12, 13)).toBe(true);
  });
});

describe('words', () => {
  it('names a day of the year, and how far either side of it was looked', () => {
    expect(dayName(12, 13)).toBe('December 13');
    expect(dayReach(0)).toBe('on');
    expect(dayReach(1)).toBe('within 1 day of');
    expect(dayReach(3)).toBe('within 3 days of');
  });

  it('knows a date label that names its day from one that names a month, a season or a year', () => {
    for (const label of ['November 15, 2014', 'June 1, 2006', 'May 31, 2026'])
      expect(isDayLabel(label), label).toBe(true);
    for (const label of [
      'August 2016',
      'Spring 2007',
      'Early 2015',
      'Late 2014',
      '2011 Tour',
      '2019',
      'Nov 15, 2014',
      'Smarch 3, 2014',
      'November 15, 2014 (evening)',
    ])
      expect(isDayLabel(label), label).toBe(false);
  });

  it('says how long a clue waited', () => {
    expect(waitLabel(0)).toBe('0 days');
    expect(waitLabel(1)).toBe('1 day');
    expect(waitLabel(45)).toBe('45 days');
    expect(waitLabel(150)).toBe('5 months');
    expect(waitLabel(365)).toBe('1 year');
    expect(waitLabel(392)).toBe('1 year 1 month');
    expect(waitLabel(365 * 5 + 61)).toBe('5 years 2 months');
  });

  it('describes a star by its tags and its sources, never by its summary', () => {
    expect(starFacts({ g: ['Music', 'Tour'], n: 3 })).toBe('Music · Tour · 3 sources');
    expect(starFacts({ g: ['Lore'], n: 1 })).toBe('Lore · 1 source');
    expect(starFacts({ g: [], n: 0 })).toBe('');
  });
});

describe('the view a link carries', () => {
  it('round-trips every layer and a star', () => {
    for (const layer of [
      { kind: 'strings' } as const,
      { kind: 'decode' } as const,
      { kind: 'eggs' } as const,
      { kind: 'thread', id: 'love-story' } as const,
      { kind: 'day', month: 3, day: 4 } as const,
    ]) {
      expect(parseSkyHash(skyHash(layer, 'a-story'))).toEqual({ layer, star: 'a-story' });
    }
    expect(skyHash({ kind: 'none' })).toBe('');
    expect(parseSkyHash('')).toEqual({});
  });

  it('writes an era back, and a star in place of it when one is picked', () => {
    expect(skyHash({ kind: 'none' }, undefined, 'speak-now')).toBe('#era=speak-now');
    expect(parseSkyHash(skyHash({ kind: 'none' }, undefined, 'speak-now'))).toEqual({
      era: 'speak-now',
    });
    expect(skyHash({ kind: 'strings' }, undefined, 'red')).toBe('#layer=strings&era=red');
    expect(skyHash({ kind: 'none' }, 'a-story', 'red')).toBe('#star=a-story');
  });

  it('reads the links the era, story and Blank Spaces pages give', () => {
    const after = (path: string) => path.slice(path.indexOf('#'));
    expect(parseSkyHash(after(skyStarPath('red-the-song')))).toEqual({ star: 'red-the-song' });
    expect(parseSkyHash(after(skyEraPath('speak-now')))).toEqual({ era: 'speak-now' });
    expect(parseSkyHash(after(skyThreadPath('love-story')))).toEqual({
      layer: { kind: 'thread', id: 'love-story' },
    });
  });

  it('ignores a day that is not one, and a layer it does not have', () => {
    expect(parseSkyHash('#day=02-30')).toEqual({});
    expect(parseSkyHash('#day=1-1')).toEqual({});
    expect(parseSkyHash('#layer=constructor')).toEqual({});
  });
});
