import { describe, expect, it } from 'vitest';
import { ERAS } from '@swift2/experience';

import { ERA_WINDOWS } from './on-this-day-meta';
import {
  BIRTHDAY_STORAGE_KEY,
  TAYLOR_BIRTH,
  atYourAgeFact,
  atYourAgeLine,
  birthDate,
  bornFact,
  bornLine,
  isRealDate,
  parseBirthday,
  serializeBirthday,
  shareLine,
  sharesHerBirthday,
  type Ymd,
} from './your-day';

// The clock is always passed in: these facts must read the same on any day the suite runs.
const TODAY: Ymd = { year: 2026, month: 12, day: 23 };
const ymd = (iso: string): Ymd => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
};

describe('the era windows the facts stand on', () => {
  it('are the vault’s own eras, in career order, starting at the debut', () => {
    expect(ERA_WINDOWS.map((era) => era.id)).toEqual(ERAS.map((era) => era.id));
    expect(ERA_WINDOWS[0]).toEqual({ id: 'debut', phrase: 'debut era', start: '2006-10-24' });
    const starts = ERA_WINDOWS.map((era) => era.start);
    expect(starts).toEqual([...starts].sort());
  });

  it('uses the birth date the vault records', () => {
    expect(TAYLOR_BIRTH).toEqual({ year: 1989, month: 12, day: 13 });
  });
});

describe('the era you were born in', () => {
  it('names the era for a fan born once the debut era had begun', () => {
    expect(bornFact(ymd('2010-06-14'), ERA_WINDOWS)).toMatchObject({ kind: 'era', era: { id: 'fearless' } });
    expect(bornLine(bornFact(ymd('2010-06-14'), ERA_WINDOWS))).toBe('You were born in her Fearless era.');
    // The window is inclusive of its first day, and the day before belongs to the era before.
    expect(bornFact(ymd('2008-11-11'), ERA_WINDOWS)).toMatchObject({ era: { id: 'fearless' } });
    expect(bornFact(ymd('2008-11-10'), ERA_WINDOWS)).toMatchObject({ era: { id: 'debut' } });
    expect(bornFact(ymd('2006-10-24'), ERA_WINDOWS)).toMatchObject({ era: { id: 'debut' } });
  });

  it('gives her age for a fan born after her and before the debut', () => {
    expect(bornFact(ymd('2006-10-23'), ERA_WINDOWS)).toEqual({ kind: 'taylor-was', age: 16 });
    expect(bornFact(ymd('1994-12-12'), ERA_WINDOWS)).toEqual({ kind: 'taylor-was', age: 4 });
    expect(bornFact(ymd('1994-12-13'), ERA_WINDOWS)).toEqual({ kind: 'taylor-was', age: 5 });
    expect(bornLine({ kind: 'taylor-was', age: 5 })).toBe('Taylor was 5 when you were born.');
    expect(bornLine(bornFact(ymd('1990-03-01'), ERA_WINDOWS))).toBe('Taylor was not yet 1 when you were born.');
  });

  it('gives the fan’s age for one born before her', () => {
    expect(bornFact(ymd('1975-03-02'), ERA_WINDOWS)).toEqual({ kind: 'you-were', age: 14 });
    expect(bornLine({ kind: 'you-were', age: 14 })).toBe('You were 14 when Taylor was born.');
    expect(bornLine(bornFact(ymd('1989-06-01'), ERA_WINDOWS))).toBe('You were not yet 1 when Taylor was born.');
  });
});

describe('Taylor at your age', () => {
  it('finds the era she was in when she was exactly as old as the fan is today', () => {
    // Born the same month and day five years after her: she was this age five years ago today.
    const fact = atYourAgeFact(ymd('1994-12-13'), TODAY, ERA_WINDOWS);
    expect(fact).toMatchObject({ kind: 'era', era: { id: 'evermore' }, when: 'December 2021' });
    expect(atYourAgeLine(fact)).toBe('At your age, Taylor was in her evermore era. It was December 2021.');
  });

  it('counts down to the debut album for a fan younger than she was then', () => {
    // 16 years and about six months old today; her debut came out when she was 16 years and ten months.
    const fact = atYourAgeFact(ymd('2010-06-14'), TODAY, ERA_WINDOWS);
    expect(fact).toEqual({ kind: 'before-debut', years: 0, months: 4 });
    expect(atYourAgeLine(fact)).toBe('At your age, Taylor’s debut album was still 4 months away.');
    expect(atYourAgeLine(atYourAgeFact(ymd('2020-01-01'), TODAY, ERA_WINDOWS))).toMatch(
      /^At your age, Taylor’s debut album was still 9 years and \d+ months? away\.$/,
    );
    expect(atYourAgeLine({ kind: 'before-debut', years: 1, months: 0 })).toBe(
      'At your age, Taylor’s debut album was still 1 year away.',
    );
    expect(atYourAgeLine({ kind: 'before-debut', years: 0, months: 0 })).toBe(
      'At your age, Taylor’s debut album was still less than a month away.',
    );
  });

  it('says she has not been that age yet for a fan older than she is', () => {
    expect(atYourAgeFact(ymd('1975-03-02'), TODAY, ERA_WINDOWS)).toEqual({ kind: 'not-yet' });
    expect(atYourAgeFact(ymd('1989-12-12'), TODAY, ERA_WINDOWS)).toEqual({ kind: 'not-yet' });
    expect(atYourAgeLine({ kind: 'not-yet' })).toBe('Taylor has not been your age yet.');
  });

  it('puts a fan born the same day as her in the era that is current today', () => {
    const fact = atYourAgeFact(ymd('1989-12-13'), TODAY, ERA_WINDOWS);
    expect(fact).toMatchObject({ kind: 'era', era: { id: ERAS[ERAS.length - 1].id }, when: 'December 2026' });
  });

  it('moves with the clock it is given, never the machine’s', () => {
    const early = atYourAgeFact(ymd('2000-01-01'), { year: 2017, month: 1, day: 1 }, ERA_WINDOWS);
    const late = atYourAgeFact(ymd('2000-01-01'), { year: 2026, month: 1, day: 1 }, ERA_WINDOWS);
    expect(early).toMatchObject({ kind: 'era', era: { id: 'debut' }, when: 'December 2006' });
    expect(late).toMatchObject({ kind: 'era', when: 'December 2015' });
  });
});

describe('the birthday itself', () => {
  it('accepts only dates that exist', () => {
    expect(isRealDate({ year: 2000, month: 2, day: 29 })).toBe(true);
    expect(isRealDate({ year: 2001, month: 2, day: 29 })).toBe(false);
    expect(isRealDate({ year: 2001, month: 4, day: 31 })).toBe(false);
  });

  it('has a birth date only with a real year that is not in the future', () => {
    expect(birthDate({ month: 6, day: 14 }, TODAY)).toBeUndefined();
    expect(birthDate({ month: 6, day: 14, year: 2010 }, TODAY)).toEqual(ymd('2010-06-14'));
    expect(birthDate({ month: 2, day: 29, year: 2001 }, TODAY)).toBeUndefined();
    expect(birthDate({ month: 12, day: 24, year: 2026 }, TODAY)).toBeUndefined();
    expect(birthDate({ month: 6, day: 14, year: 1850 }, TODAY)).toBeUndefined();
  });

  it('knows a fan who shares her birthday', () => {
    expect(sharesHerBirthday({ month: 12, day: 13 })).toBe(true);
    expect(sharesHerBirthday({ month: 12, day: 14, year: 1989 })).toBe(false);
  });

  it('round-trips through storage and refuses anything that is not a birthday', () => {
    expect(BIRTHDAY_STORAGE_KEY).toBe('longlive.birthday');
    expect(parseBirthday(serializeBirthday({ month: 6, day: 14, year: 2010 }))).toEqual({ month: 6, day: 14, year: 2010 });
    expect(parseBirthday(serializeBirthday({ month: 6, day: 14 }))).toEqual({ month: 6, day: 14 });
    for (const bad of [null, '', 'nope', '[]', '{"month":2,"day":30}', '{"month":"6","day":"14"}', 'null']) {
      expect(parseBirthday(bad), String(bad)).toBeUndefined();
    }
    expect(parseBirthday('{"month":6,"day":14,"year":"2010"}')).toEqual({ month: 6, day: 14 });
  });

  it('shares the date and the era, never the birth year', () => {
    const atAge = atYourAgeFact(ymd('1994-12-13'), TODAY, ERA_WINDOWS);
    const line = shareLine('December 13', atAge);
    expect(line).toBe('My birthday in Taylor Swift history: December 13. At my age she was in her evermore era.');
    expect(line).not.toMatch(/\d{4}/);
    expect(shareLine('March 2', { kind: 'not-yet' })).toBe('My birthday in Taylor Swift history: March 2.');
    expect(shareLine('March 2')).toBe('My birthday in Taylor Swift history: March 2.');
  });
});
