import { describe, expect, it } from 'vitest';

import {
  DAILY_BLOCK_DAYS,
  DAILY_CARD_COUNT,
  DAILY_LAUNCH_DAY,
  DAILY_RULES,
  addDays,
  dayNumber,
  difficultyFor,
  formatCountdown,
  hash,
  isSolved,
  localDayKey,
  markGuess,
  msUntilNextLocalDay,
  orderIsKnown,
  pickDailyMoments,
  puzzleNumber,
  startOrder,
  utcDayKey,
  weekdayName,
  type PoolMoment,
} from './daily-game';
import { resultTitle, shareText } from './daily-game-share';

// Every day in this file is written out or counted from one: nothing reads the wall clock, so
// the suite gives the same answers on any date it is run.

const ERAS = ['debut', 'fearless', 'speak-now', 'red', '1989', 'reputation', 'lover', 'folklore'];

/** 400 moments, one every 17 days from 2006, across eight eras; every seventh is a landmark. */
function pool(size = 400): PoolMoment[] {
  return Array.from({ length: size }, (_, i) => ({
    slug: `moment-${i}`,
    date: addDays('2006-06-19', i * 17),
    eraId: ERAS[Math.floor((i * ERAS.length) / size)] ?? 'debut',
    landmark: i % 7 === 0,
  }));
}

const bySlug = (moments: PoolMoment[]) => new Map(moments.map((m) => [m.slug, m]));
const gaps = (dates: string[]) => dates.slice(1).map((d, i) => dayNumber(d) - dayNumber(dates[i]!));

describe('the day', () => {
  it('is the player’s own calendar day, and the server’s is UTC', () => {
    expect(localDayKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
    expect(localDayKey(new Date(2027, 0, 6, 0, 0))).toBe('2027-01-06');
    expect(utcDayKey(new Date('2027-01-05T23:59:59Z'))).toBe('2027-01-05');
  });

  it('counts days without a timezone, across a month, a year and a leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(dayNumber('2027-01-05') - dayNumber('2026-12-23')).toBe(13);
  });

  it('numbers puzzles from the launch day, and never below 1', () => {
    expect(puzzleNumber(DAILY_LAUNCH_DAY)).toBe(1);
    expect(puzzleNumber(addDays(DAILY_LAUNCH_DAY, 1))).toBe(2);
    expect(puzzleNumber(addDays(DAILY_LAUNCH_DAY, 400))).toBe(401);
    expect(puzzleNumber('2020-01-01')).toBe(1);
  });

  it('knows the weekday, and ramps the week: landmarks, then anything, then one stretch', () => {
    expect(weekdayName('2026-12-23')).toBe('Wednesday');
    expect(weekdayName('2027-01-04')).toBe('Monday');
    const week = Array.from({ length: 7 }, (_, i) => difficultyFor(addDays('2027-01-04', i)));
    expect(week).toEqual(['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard']);
  });

  it('counts down to the player’s midnight', () => {
    expect(msUntilNextLocalDay(new Date(2027, 0, 5, 18, 48, 0))).toBe((5 * 60 + 12) * 60_000);
    expect(formatCountdown((5 * 60 + 12) * 60_000)).toBe('5h 12m');
    expect(formatCountdown(7 * 3_600_000 + 5 * 60_000)).toBe('7h 05m');
    expect(formatCountdown(12 * 60_000)).toBe('12m');
    expect(formatCountdown(20_000)).toBe('under a minute');
  });
});

describe('the day’s five moments', () => {
  const moments = pool();
  const lookup = bySlug(moments);

  it('is the same for everyone: the day decides, not the order the pool arrives in', () => {
    const day = '2027-03-10';
    const pick = pickDailyMoments(moments, day);
    expect(pick).toBeDefined();
    expect(pickDailyMoments([...moments].reverse(), day)).toEqual(pick);
    expect(pickDailyMoments(moments, addDays(day, 1))?.answer).not.toEqual(pick?.answer);
  });

  it('hashes the same on every engine', () => {
    expect(hash('')).toBe(0x811c9dc5);
    expect(hash('2027-03-10|moment-1')).toBe(hash('2027-03-10|moment-1'));
    expect(hash('a')).toBe(0xe40c292c);
  });

  it('gives five different moments, earliest first, far enough apart that the order is never a coin toss', () => {
    for (let i = 0; i < 120; i += 1) {
      const day = addDays('2026-12-23', i * 3);
      const pick = pickDailyMoments(moments, day)!;
      const rule = DAILY_RULES[pick.difficulty];
      const dates = pick.answer.map((slug) => lookup.get(slug)!.date);
      expect(new Set(pick.answer).size).toBe(DAILY_CARD_COUNT);
      expect([...dates].sort()).toEqual(dates);
      expect(Math.min(...gaps(dates))).toBeGreaterThanOrEqual(rule.minGapDays);
    }
  });

  it('keeps each difficulty’s promise: landmarks from five eras, at most two an era, one stretch of time', () => {
    for (let i = 0; i < 70; i += 1) {
      const day = addDays('2027-01-04', i);
      const pick = pickDailyMoments(moments, day)!;
      const picked = pick.answer.map((slug) => lookup.get(slug)!);
      const perEra = new Map<string, number>();
      for (const m of picked) perEra.set(m.eraId, (perEra.get(m.eraId) ?? 0) + 1);
      if (pick.difficulty === 'easy') {
        expect(picked.every((m) => m.landmark)).toBe(true);
        expect(Math.max(...perEra.values())).toBe(1);
      } else if (pick.difficulty === 'medium') {
        expect(Math.max(...perEra.values())).toBeLessThanOrEqual(2);
      } else {
        const span = dayNumber(picked.at(-1)!.date) - dayNumber(picked[0]!.date);
        expect(span).toBeLessThanOrEqual(2 * DAILY_RULES.hard.withinDaysOfFirst!);
      }
    }
  });

  it('deals no pair the vault’s dates cannot order: the same day, or a month-only date in that month', () => {
    const at = (date: string, monthOnly = false): PoolMoment => ({
      slug: `${date}-${monthOnly}`,
      date,
      eraId: 'red',
      landmark: false,
      monthOnly,
    });
    expect(orderIsKnown(at('2014-11-01'), at('2014-11-01'))).toBe(false);
    // "November 2014" is stored as the 1st: it could be any day of that month.
    expect(orderIsKnown(at('2014-11-01', true), at('2014-11-20'))).toBe(false);
    expect(orderIsKnown(at('2014-11-20'), at('2014-11-01', true))).toBe(false);
    expect(orderIsKnown(at('2014-11-01', true), at('2014-10-31'))).toBe(true);
    expect(orderIsKnown(at('2014-11-01', true), at('2014-12-01'))).toBe(true);
    expect(orderIsKnown(at('2014-11-01'), at('2014-11-20'))).toBe(true);

    // A pool where every date comes twice, and one in three is only dated to its month.
    const twins = pool(300).flatMap((m, i) => [
      { ...m, monthOnly: i % 3 === 0, date: i % 3 === 0 ? `${m.date.slice(0, 7)}-01` : m.date },
      { ...m, slug: `${m.slug}-twin` },
    ]);
    const twinLookup = bySlug(twins);
    for (let i = 0; i < 60; i += 1) {
      const picked = pickDailyMoments(twins, addDays('2026-12-23', i))!.answer.map((slug) =>
        twinLookup.get(slug)!,
      );
      for (const a of picked) {
        for (const b of picked) if (a !== b) expect(orderIsKnown(a, b)).toBe(true);
      }
    }
  });

  // For a pool that stays as it is: a story that joins or leaves mid-fortnight can bring a card
  // back early (see `pickDailyMoments`).
  it('never brings a moment back within a fortnight', () => {
    const lastSeen = new Map<string, number>();
    for (let i = 0; i < 400; i += 1) {
      for (const slug of pickDailyMoments(moments, addDays('2026-12-23', i))!.answer) {
        const before = lastSeen.get(slug);
        if (before !== undefined) expect(i - before).toBeGreaterThan(DAILY_BLOCK_DAYS);
        lastSeen.set(slug, i);
      }
    }
  });

  it('a story added to the vault leaves the day alone unless it out-ranks one of the five', () => {
    const day = '2027-03-10';
    const before = pickDailyMoments(moments, day)!;
    let unchanged = 0;
    for (let i = 0; i < 40; i += 1) {
      const added = {
        slug: `new-story-${i}`,
        date: addDays('2012-01-01', i * 97),
        eraId: 'red',
        landmark: false,
      };
      if (pickDailyMoments([...moments, added], day)!.answer.join() === before.answer.join())
        unchanged += 1;
    }
    // A reshuffle of the whole pool would change nearly every one of the forty.
    expect(unchanged).toBeGreaterThanOrEqual(30);
  });

  it('starts shuffled, with no moment already in its place', () => {
    for (let i = 0; i < 200; i += 1) {
      const day = addDays('2026-12-23', i);
      const pick = pickDailyMoments(moments, day)!;
      expect([...pick.start].sort()).toEqual([...pick.answer].sort());
      expect(pick.start.some((slug, at) => slug === pick.answer[at])).toBe(false);
      expect(startOrder(pick.answer, day)).toEqual(pick.start);
    }
  });

  it('falls back to a looser rule before giving up, and gives up without five moments', () => {
    const few = pool(400).filter((m) => !m.landmark);
    const monday = pickDailyMoments(few, '2027-01-04');
    // It says the rule it really used, not the weekday's own: no landmarks, so not "easy".
    expect(monday?.difficulty).toBe('medium');
    expect(monday?.answer).toHaveLength(DAILY_CARD_COUNT);
    expect(pickDailyMoments(pool(4), '2027-01-04')).toBeUndefined();
    expect(pickDailyMoments([], '2027-01-04')).toBeUndefined();
    // Five moments a week apart can never be 45 days apart.
    const crowded = Array.from({ length: 5 }, (_, i) => ({
      slug: `c-${i}`,
      date: addDays('2020-01-01', i * 7),
      eraId: 'lover',
      landmark: true,
    }));
    expect(pickDailyMoments(crowded, '2027-01-06')).toBeUndefined();
  });
});

describe('marking a try', () => {
  const answer = ['a', 'b', 'c', 'd', 'e'];

  it('marks a moment in place, one place away, or further', () => {
    expect(markGuess(['a', 'c', 'b', 'e', 'd'], answer)).toEqual([
      'hit',
      'near',
      'near',
      'near',
      'near',
    ]);
    expect(markGuess(['e', 'b', 'a', 'd', 'c'], answer)).toEqual([
      'miss',
      'hit',
      'miss',
      'hit',
      'miss',
    ]);
    expect(markGuess(answer, answer)).toEqual(['hit', 'hit', 'hit', 'hit', 'hit']);
  });

  it('is solved only by five in place', () => {
    expect(isSolved(markGuess(answer, answer))).toBe(true);
    expect(isSolved(markGuess(['b', 'a', 'c', 'd', 'e'], answer))).toBe(false);
    expect(isSolved([])).toBe(false);
    expect(isSolved(undefined)).toBe(false);
  });

  it('names each result after a song, and a miss after another', () => {
    expect([1, 2, 3, 4].map(resultTitle)).toEqual([
      'Mastermind',
      'Fearless',
      'Daylight',
      'Out of the Woods',
    ]);
    expect(resultTitle(null)).toBe('Begin Again');
  });
});

describe('the share text', () => {
  const answer = ['a', 'b', 'c', 'd', 'e'];
  const rows = [markGuess(['a', 'c', 'b', 'e', 'd'], answer), markGuess(answer, answer)];
  const url = 'https://www.longlivets.com/daily';

  it('is the number, the score and one row of squares a try', () => {
    expect(shareText({ number: 12, rows, url })).toBe(
      [
        'Long Story Short #12 2/4',
        '🟩🟨🟨🟨🟨',
        '🟩🟩🟩🟩🟩',
        'Five Taylor Swift moments, one order (fan-made): https://www.longlivets.com/daily',
      ].join('\n'),
    );
  });

  it('scores a day that was not solved as X, and adds a streak of two or more', () => {
    const lost = Array.from({ length: 4 }, () => markGuess(['e', 'b', 'a', 'd', 'c'], answer));
    const text = shareText({ number: 3, rows: lost, url, streak: 6 });
    expect(text.split('\n')[0]).toBe('Long Story Short #3 X/4');
    expect(text).toContain('⬛🟩⬛🟩⬛');
    expect(text).toContain('6-day streak');
    expect(shareText({ number: 3, rows: lost, url, streak: 1 })).not.toContain('streak');
  });

  it('says it is fan-made and gives nothing away: no slug, title or date can reach it', () => {
    const text = shareText({ number: 12, rows, url, streak: 3 });
    expect(text).toContain('fan-made');
    // Everything but the fixed words, the link and the squares would be a leak.
    const rest = text
      .replace('Long Story Short #12 2/4', '')
      .replace('3-day streak', '')
      .replace(`Five Taylor Swift moments, one order (fan-made): ${url}`, '')
      .replace(/[🟩🟨⬛\n]/gu, '');
    expect(rest).toBe('');
  });
});
