import { describe, expect, it } from 'vitest';

import { addDays } from './daily-game';
import { revealKey, seal } from './daily-game-seal';
import {
  alreadyTried,
  currentStreak,
  dayStatus,
  emptyStats,
  openDay,
  openSealedDay,
  parseSave,
  revealOf,
  sealDay,
  submitTry,
  swapCards,
  toPuzzle,
  type DailyAnswer,
  type DailyPuzzle,
  type DailySave,
} from './daily-game-state';

const DAY = '2027-01-06';
const ANSWER = ['a', 'b', 'c', 'd', 'e'];
const DATES = [
  'June 19, 2006',
  'November 11, 2008',
  'October 2010',
  'October 22, 2012',
  'October 27, 2014',
];

/** A day with its answer in the open, as only the server holds it. */
function answer(day = DAY): DailyAnswer {
  return {
    day,
    number: 15,
    difficulty: 'medium',
    cards: ANSWER.map((slug, i) => ({
      slug,
      title: `Moment ${slug.toUpperCase()}`,
      tag: 'Music',
      dateLabel: DATES[i]!,
      eraName: `Era ${i + 1}`,
      href: `/story/${slug}`,
      theme: { '--era-bg': '#101820', '--era-accent': '#7fb8e6' },
    })),
    start: ['c', 'a', 'e', 'b', 'd'],
  };
}

/** The same day as a browser holds it. */
const puzzle = (day = DAY): DailyPuzzle => toPuzzle(answer(day));

const fresh = (day = DAY): DailySave => openDay({ v: 1, stats: emptyStats() }, puzzle(day));

/** Put the board in `order` (swaps only, as a player would) and submit it. */
function play(save: DailySave, order: string[]): DailySave {
  let progress = save.progress!;
  for (let i = 0; i < order.length; i += 1) {
    const from = progress.order.indexOf(order[i]!);
    progress = swapCards(progress, i, from);
  }
  expect(progress.order).toEqual(order);
  return submitTry({ ...save, progress });
}

const LOSING = [
  ['b', 'a', 'd', 'c', 'e'],
  ['c', 'a', 'b', 'd', 'e'],
  ['b', 'c', 'a', 'd', 'e'],
  ['a', 'c', 'b', 'd', 'e'],
];
const lose = (save: DailySave) => LOSING.reduce(play, save);

describe('a day’s board', () => {
  it('opens on the shuffled start, with every try left', () => {
    const save = fresh();
    expect(save.progress?.order).toEqual(['c', 'a', 'e', 'b', 'd']);
    expect(dayStatus(save.progress!)).toMatchObject({
      rows: [],
      done: false,
      solved: false,
      triesLeft: 4,
    });
  });

  it('keeps the board the device already holds for the day, whatever the server sends later', () => {
    const started = play(fresh(), ['a', 'c', 'b', 'd', 'e']);
    const redrawn = toPuzzle({ ...answer(), start: ['e', 'd', 'c', 'b', 'a'] });
    expect(openDay(started, redrawn)).toBe(started);
  });

  it('starts a new board on a new day and keeps the record', () => {
    const done = play(fresh(), ANSWER);
    const next = openDay(done, puzzle(addDays(DAY, 1)));
    expect(next.progress?.puzzle.day).toBe(addDays(DAY, 1));
    expect(next.progress?.guesses).toEqual([]);
    expect(next.stats).toEqual(done.stats);
  });

  it('swaps two cards, and ignores a swap that makes no sense', () => {
    const { progress } = fresh();
    expect(swapCards(progress!, 0, 4).order).toEqual(['d', 'a', 'e', 'b', 'c']);
    expect(swapCards(progress!, 2, 2)).toBe(progress);
    expect(swapCards(progress!, -1, 2)).toBe(progress);
    expect(swapCards(progress!, 0, 5)).toBe(progress);
  });

  it('locks a card the last try put in place', () => {
    const save = play(fresh(), ['a', 'c', 'b', 'e', 'd']);
    const status = dayStatus(save.progress!);
    expect(status.rows).toEqual([['hit', 'near', 'near', 'near', 'near']]);
    expect(status.locked).toEqual([true, false, false, false, false]);
    expect(swapCards(save.progress!, 0, 1)).toBe(save.progress);
    expect(swapCards(save.progress!, 1, 2).order).toEqual(['a', 'b', 'c', 'e', 'd']);
  });

  it('will not spend a try on an order already tried', () => {
    const once = play(fresh(), ['a', 'c', 'b', 'e', 'd']);
    expect(alreadyTried(once.progress!)).toBe(true);
    expect(submitTry(once)).toBe(once);
    expect(dayStatus(once.progress!).triesLeft).toBe(3);
  });

  it('is solved by the right order, and then takes no more tries or moves', () => {
    const won = play(play(fresh(), ['a', 'c', 'b', 'e', 'd']), ANSWER);
    const status = dayStatus(won.progress!);
    expect(status).toMatchObject({ solved: true, done: true, tries: 2 });
    expect(submitTry(won)).toBe(won);
    expect(swapCards(won.progress!, 0, 1)).toBe(won.progress);
  });

  it('ends after four tries without a solve', () => {
    const save = lose(fresh());
    expect(dayStatus(save.progress!)).toMatchObject({
      solved: false,
      done: true,
      tries: null,
      triesLeft: 0,
    });
    expect(save.stats).toMatchObject({ played: 1, wins: 0, streak: 1 });
  });
});

describe('where the answer is', () => {
  it('is nowhere in what the browser holds: no date, era, link or order before the day is over', () => {
    const held = JSON.stringify(fresh());
    for (const card of answer().cards) {
      expect(held).not.toContain(card.dateLabel);
      expect(held).not.toContain(card.eraName);
      expect(held).not.toContain(card.href);
    }
    // The cards are held in the shuffled order, never the true one.
    expect(fresh().progress!.puzzle.cards.map((card) => card.slug)).toEqual(answer().start);
    expect(revealOf(fresh().progress!)).toBeUndefined();
    expect(revealOf(play(fresh(), ['a', 'c', 'b', 'e', 'd']).progress!)).toBeUndefined();
  });

  it('marks a try from the checks alone, exactly as the open answer would', () => {
    const save = play(play(fresh(), ['b', 'a', 'c', 'e', 'd']), ['e', 'b', 'c', 'a', 'd']);
    expect(dayStatus(save.progress!).rows).toEqual([
      ['near', 'near', 'hit', 'near', 'near'],
      ['miss', 'hit', 'hit', 'miss', 'near'],
    ]);
  });

  it('opens the dates, eras and links in true order once the day is solved', () => {
    const won = play(fresh(), ANSWER);
    expect(revealOf(won.progress!)).toEqual(
      answer().cards.map(({ slug, dateLabel, eraName, href, theme }) => ({
        slug,
        dateLabel,
        eraName,
        href,
        theme,
      })),
    );
  });

  it('opens them after the last try too, when the player never found the order', () => {
    const lost = lose(fresh());
    expect(dayStatus(lost.progress!).solved).toBe(false);
    expect(revealOf(lost.progress!)?.map((card) => card.dateLabel)).toEqual(DATES);
    // And again after a reload.
    expect(revealOf(parseSave(JSON.stringify(lost)).progress!)?.map((c) => c.slug)).toEqual(ANSWER);
  });

  it('a sealed day shows no headline, and opens only as the day it says it is', () => {
    const sealed = sealDay(puzzle());
    const sent = JSON.stringify(sealed);
    for (const card of answer().cards) {
      expect(sent).not.toContain(card.title);
      expect(sent).not.toContain(card.dateLabel);
      expect(sent).not.toContain(card.href);
    }
    expect(openSealedDay(sealed)).toEqual(puzzle());
    expect(openSealedDay({ ...sealed, day: addDays(DAY, 1) })).toBeUndefined();
    expect(openSealedDay({ ...sealed, board: sealed.board.slice(4) })).toBeUndefined();
    expect(openSealedDay({ day: DAY, board: 'not base64 !!' })).toBeUndefined();
  });
});

describe('days only go forward', () => {
  it('never opens a day earlier than the one the device holds (a flight west over the date line)', () => {
    const tomorrow = play(fresh(addDays(DAY, 1)), ['a', 'c', 'b', 'e', 'd']);
    expect(openDay(tomorrow, puzzle(DAY))).toBe(tomorrow);
    const finished = play(fresh(addDays(DAY, 1)), ANSWER);
    expect(openDay(finished, puzzle(DAY))).toBe(finished);
  });

  it('never opens a day at or before the last one finished, even with no board held', () => {
    const { stats } = play(fresh(addDays(DAY, 1)), ANSWER);
    const recordOnly: DailySave = { v: 1, stats };
    expect(openDay(recordOnly, puzzle(DAY))).toBe(recordOnly);
    expect(openDay(recordOnly, puzzle(addDays(DAY, 1)))).toBe(recordOnly);
    expect(openDay(recordOnly, puzzle(addDays(DAY, 2))).progress?.puzzle.day).toBe(addDays(DAY, 2));
  });

  it('never moves the record back: a day at or before the last finished one changes nothing in it', () => {
    const { stats } = play(fresh(addDays(DAY, 1)), ANSWER);
    // A board for an earlier day that storage was made to hold.
    const earlier: DailySave = { v: 1, stats, progress: fresh(DAY).progress! };
    const played = play(earlier, ANSWER);
    expect(dayStatus(played.progress!).solved).toBe(true);
    expect(played.stats).toEqual(stats);
    expect(played.stats.lastDay).toBe(addDays(DAY, 1));
  });
});

describe('the record', () => {
  it('counts a finished day once, with the tries it took', () => {
    const won = play(play(fresh(), ['a', 'c', 'b', 'e', 'd']), ANSWER);
    expect(won.stats).toEqual({
      played: 1,
      wins: 1,
      dist: [0, 1, 0, 0],
      streak: 1,
      best: 1,
      lastDay: DAY,
    });
    expect(play(fresh(), ['a', 'c', 'b', 'e', 'd']).stats.played).toBe(0);
  });

  it('grows the streak on consecutive days, win or lose, and restarts it after a missed day', () => {
    let save = play(fresh(), ANSWER);
    save = lose(openDay(save, puzzle(addDays(DAY, 1))));
    expect(save.stats).toMatchObject({ played: 2, wins: 1, streak: 2, best: 2 });
    save = play(openDay(save, puzzle(addDays(DAY, 2))), ANSWER);
    expect(save.stats).toMatchObject({ streak: 3, best: 3 });
    // Day 3 is missed.
    save = play(openDay(save, puzzle(addDays(DAY, 4))), ANSWER);
    expect(save.stats).toMatchObject({
      played: 4,
      wins: 3,
      streak: 1,
      best: 3,
      dist: [3, 0, 0, 0],
    });
  });

  it('shows the streak as alive today and tomorrow, and gone after that', () => {
    const { stats } = play(fresh(), ANSWER);
    expect(currentStreak(stats, DAY)).toBe(1);
    expect(currentStreak(stats, addDays(DAY, 1))).toBe(1);
    expect(currentStreak(stats, addDays(DAY, 2))).toBe(0);
    expect(currentStreak(stats, addDays(DAY, 400))).toBe(0);
    expect(currentStreak(emptyStats(), DAY)).toBe(0);
  });
});

describe('what storage holds', () => {
  it('round-trips a day in progress', () => {
    const save = play(fresh(), ['a', 'c', 'b', 'e', 'd']);
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('reads anything unreadable as an empty record, and never throws', () => {
    const empty = { v: 1, stats: emptyStats() };
    for (const raw of [
      null,
      undefined,
      '',
      'not json',
      '[]',
      '42',
      '{"v":2}',
      '{"v":1,"stats":"x"}',
    ]) {
      expect(parseSave(raw)).toEqual(empty);
    }
  });

  it('drops a board that does not add up, and keeps the record beside it', () => {
    const save = play(fresh(), ANSWER);
    const broken = (change: (copy: DailySave) => void) => {
      const copy = JSON.parse(JSON.stringify(save)) as DailySave;
      change(copy);
      return parseSave(JSON.stringify(copy));
    };
    const cases = [
      broken((c) => void c.progress!.order.pop()),
      broken((c) => void (c.progress!.order[0] = 'zzz')),
      broken((c) => void (c.progress!.order[0] = c.progress!.order[1]!)),
      broken((c) => void c.progress!.guesses.push(ANSWER, ANSWER, ANSWER, ANSWER)),
      broken((c) => void (c.progress!.puzzle.day = 'tomorrow')),
      broken((c) => void c.progress!.puzzle.cards.pop()),
      broken((c) => void (c.progress!.puzzle.checks = {})),
      broken((c) => void (c.progress!.puzzle.reveal = '')),
    ];
    for (const parsed of cases) {
      expect(parsed.progress).toBeUndefined();
      expect(parsed.stats).toEqual(save.stats);
    }
  });

  it('only ever opens a link to the card’s own story page, and only colour values', () => {
    // A reveal sealed with the right key but altered contents, as a tampered device could hold.
    const revealWith = (change: Record<string, unknown>) => {
      const cards = answer().cards.map(({ slug, dateLabel, eraName, href, theme }, i) => ({
        slug,
        dateLabel,
        eraName,
        href,
        theme,
        ...(i === 0 ? change : {}),
      }));
      const won = play(fresh(), ANSWER);
      const tampered = seal(cards, revealKey(DAY, ANSWER));
      return revealOf({ ...won.progress!, puzzle: { ...won.progress!.puzzle, reveal: tampered } });
    };
    expect(revealWith({ href: 'https://evil.example/x' })).toBeUndefined();
    expect(revealWith({ href: 'javascript:alert(1)' })).toBeUndefined();
    expect(revealWith({ href: '/story/../api/x' })).toBeUndefined();
    expect(revealWith({ href: '/story/b' })).toBeUndefined();
    const themed = revealWith({
      theme: {
        '--era-bg': '#000',
        '--era-accent': 'url(https://evil.example)',
        color: 'red',
        '--era-ink': 'red;x:y',
      },
    });
    expect(themed?.[0]?.theme).toEqual({ '--era-bg': '#000' });
    // A reveal that will not open gives nothing, and does not throw.
    const won = play(fresh(), ANSWER);
    const junk = { ...won.progress!, puzzle: { ...won.progress!.puzzle, reveal: 'AAAA' } };
    expect(revealOf(junk)).toBeUndefined();
  });

  it('resets a record that does not add up', () => {
    const save = play(fresh(), ANSWER);
    const copy = JSON.parse(JSON.stringify(save));
    copy.stats.streak = -3;
    expect(parseSave(JSON.stringify(copy)).stats).toEqual(emptyStats());
  });
});
