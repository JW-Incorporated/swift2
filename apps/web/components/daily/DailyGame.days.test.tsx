// @vitest-environment jsdom
import type {} from '@testing-library/jest-dom/vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { addDays } from '@/lib/longlive/daily-game';
import { puzzleFor } from '@/lib/longlive/daily-game-state';
import {
  ANSWER,
  DAYS,
  TITLES,
  TODAY,
  arrange,
  card,
  check,
  mount,
  stored,
  swap,
  titles,
} from './daily-test-kit';

// The board when the player's calendar day turns, or is not the day the board is for. The
// clock is injected and moved by hand: no test reads the real one.

beforeEach(() => {
  window.localStorage.clear();
});

describe('the daily board, from one day to the next', () => {
  it('offers the next day’s puzzle at the player’s midnight, and the streak carries', () => {
    const clock = { day: TODAY };
    mount(clock);
    arrange(ANSWER);
    fireEvent.click(check());
    expect(screen.getByText('Solved in 1 of 4')).toBeInTheDocument();

    clock.day = addDays(TODAY, 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // The result stays on screen until the player asks for the new board.
    expect(screen.getByText('Solved in 1 of 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play today’s five' }));
    expect(screen.getByText(/No\. 16 · Thursday/)).toBeInTheDocument();
    expect(screen.queryByText(/A new puzzle is out/)).toBeNull();
    arrange(TITLES.map((title) => `${title} 16`));
    fireEvent.click(check());
    expect(stored().stats).toMatchObject({ played: 2, wins: 2, streak: 2, best: 2 });
  });

  it('never swaps a half-played board at midnight: it says a new puzzle is out and waits', () => {
    const clock = { day: TODAY };
    mount(clock);
    arrange(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    fireEvent.click(check());
    fireEvent.click(card('Charlie 15'));

    clock.day = addDays(TODAY, 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // The same board, the same try, the same card in hand.
    expect(screen.getByText(/No\. 15 · Wednesday/)).toBeInTheDocument();
    expect(titles()).toEqual(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    expect(card('Charlie 15')).toHaveAttribute('aria-pressed', 'true');
    expect(check()).toHaveTextContent('try 2 of 4');
    expect(screen.getByText(/A new puzzle is out/)).toBeInTheDocument();
    // And it can still be finished.
    fireEvent.click(card('Charlie 15'));
    arrange(ANSWER);
    fireEvent.click(check());
    expect(screen.getByText('Solved in 2 of 4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play today’s five' }));
    expect(screen.getByText(/No\. 16 · Thursday/)).toBeInTheDocument();
  });

  it('lets the player leave a half-played board for the new day when they choose to', () => {
    const clock = { day: TODAY };
    mount(clock);
    swap('Charlie 15', 'Alpha 15');
    clock.day = addDays(TODAY, 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Leave this one and play today’s five' }));
    expect(titles()).toEqual(['Charlie 16', 'Alpha 16', 'Echo 16', 'Bravo 16', 'Delta 16']);
    expect(stored().stats.played).toBe(0);
  });

  it('keeps a later day’s board when the device’s day goes back (a flight west over the date line)', () => {
    const first = mount({ day: addDays(TODAY, 1) });
    swap('Charlie 16', 'Alpha 16');
    first.unmount();
    mount({ day: TODAY });
    expect(screen.getByText(/No\. 16 · Thursday/)).toBeInTheDocument();
    expect(titles()).toEqual(['Alpha 16', 'Charlie 16', 'Echo 16', 'Bravo 16', 'Delta 16']);
    expect(screen.queryByText(/A new puzzle is out/)).toBeNull();
  });

  it('says a new puzzle is out when the day turns to one the page was never sent', () => {
    const clock = { day: TODAY };
    mount(clock);
    clock.day = addDays(TODAY, 5);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('link', { name: 'Load today’s five' })).toHaveAttribute(
      'href',
      '/daily',
    );
    expect(titles()[0]).toBe('Charlie 15');
  });

  it('gives a device whose clock is far off the nearest puzzle, with no nagging', () => {
    mount({ day: addDays(TODAY, 400) });
    expect(screen.getByText(/No\. 16 ·/)).toBeInTheDocument();
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByRole('link', { name: 'Load today’s five' })).toBeNull();
    expect(screen.queryByText(/A new puzzle is out/)).toBeNull();
    expect(puzzleFor(DAYS, '2020-01-01')?.number).toBe(14);
    expect(puzzleFor([], TODAY)).toBeUndefined();
  });
});
