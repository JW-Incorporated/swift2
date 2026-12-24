import { fireEvent, render, screen } from '@testing-library/react';
import { expect } from 'vitest';

import { addDays } from '@/lib/longlive/daily-game';
import {
  DAILY_STORAGE_KEY,
  parseSave,
  sealDay,
  toPuzzle,
  type DailyAnswer,
} from '@/lib/longlive/daily-game-state';
import { TestHostProvider } from '@/lib/test-host';
import { DailyGame } from './DailyGame';

// What the board's tests share: three made-up days as the page is sent them, a clock to
// inject, and the moves a player makes. Test code only.

export const TODAY = '2027-01-06';
export const TITLES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'];

export function answer(day: string, number: number): DailyAnswer {
  const slugs = TITLES.map((title) => `${title.toLowerCase()}-${number}`);
  return {
    day,
    number,
    difficulty: 'medium',
    cards: TITLES.map((title, i) => ({
      slug: slugs[i]!,
      title: `${title} ${number}`,
      tag: 'Music',
      dateLabel: `October ${i + 1}, 2014`,
      eraName: '1989',
      href: `/story/${slugs[i]}`,
      theme: { '--era-bg': '#101820' },
    })),
    // Charlie, Alpha, Echo, Bravo, Delta
    start: [2, 0, 4, 1, 3].map((i) => slugs[i]!),
  };
}

/** What the page is sent: yesterday, today and tomorrow, each sealed. */
export const DAYS = [-1, 0, 1].map((offset) =>
  sealDay(toPuzzle(answer(addDays(TODAY, offset), 15 + offset))),
);

/** Noon on `day`, local time: the component reads the player's own calendar day. */
export const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12, 0, 0);
};

export function mount(clock: { day: string } = { day: TODAY }) {
  const now = () => noon(clock.day);
  return render(
    <TestHostProvider>
      <DailyGame days={DAYS} now={now} />
    </TestHostProvider>,
  );
}

export const board = () =>
  screen.getAllByRole('listitem').filter((li) => li.querySelector('.text-pretty'));
export const titles = () => board().map((li) => li.querySelector('.text-pretty')?.textContent);
export const card = (title: string) =>
  screen.getByRole('button', { name: new RegExp(`: ${title}$`) });
export const check = () => screen.getByRole('button', { name: /Check the order/ });
export const swap = (a: string, b: string) => {
  fireEvent.click(card(a));
  fireEvent.click(card(b));
};
/** Arrange the board top to bottom with swaps, skipping places already right. */
export function arrange(order: string[]) {
  order.forEach((title, i) => {
    const now = titles();
    if (now[i] !== title) swap(now[i]!, title);
  });
  expect(titles()).toEqual(order);
}
export const stored = () => parseSave(window.localStorage.getItem(DAILY_STORAGE_KEY));
export const ANSWER = TITLES.map((title) => `${title} 15`);
