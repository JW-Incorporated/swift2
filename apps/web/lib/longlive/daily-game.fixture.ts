import { expect } from 'vitest';

import {
  emptyStats,
  openDay,
  submitTry,
  swapCards,
  toPuzzle,
  type DailyAnswer,
  type DailyPuzzle,
  type DailySave,
} from './daily-game-state';

// One made-up day for the state tests, and the moves a player makes on it. Test code only.

export const DAY = '2027-01-06';
export const ANSWER = ['a', 'b', 'c', 'd', 'e'];
export const DATES = [
  'June 19, 2006',
  'November 11, 2008',
  'October 2010',
  'October 22, 2012',
  'October 27, 2014',
];

/** A day with its answer in the open, as only the server holds it. */
export function answer(day = DAY): DailyAnswer {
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
export const puzzle = (day = DAY): DailyPuzzle => toPuzzle(answer(day));

export const fresh = (day = DAY): DailySave => openDay({ v: 1, stats: emptyStats() }, puzzle(day));

/** Put the board in `order` (swaps only, as a player would) and submit it. */
export function play(save: DailySave, order: string[]): DailySave {
  let progress = save.progress!;
  for (let i = 0; i < order.length; i += 1) {
    const from = progress.order.indexOf(order[i]!);
    progress = swapCards(progress, i, from);
  }
  expect(progress.order).toEqual(order);
  return submitTry({ ...save, progress });
}

export const LOSING = [
  ['b', 'a', 'd', 'c', 'e'],
  ['c', 'a', 'b', 'd', 'e'],
  ['b', 'c', 'a', 'd', 'e'],
  ['a', 'c', 'b', 'd', 'e'],
];
export const lose = (save: DailySave) => LOSING.reduce(play, save);
