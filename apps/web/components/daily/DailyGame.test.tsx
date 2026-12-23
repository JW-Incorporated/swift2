// @vitest-environment jsdom
import type {} from '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { addDays } from '@/lib/longlive/daily-game';
import { DAILY_STORAGE_KEY, parseSave, type DailyPuzzle } from '@/lib/longlive/daily-game-state';
import { TestHostProvider } from '@/lib/test-host';
import { DailyGame, puzzleFor } from './DailyGame';

// The board, driven the way a player drives it, on an injected clock: no test reads the real one.

const TODAY = '2027-01-06';
const TITLES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'];

function puzzle(day: string, number: number): DailyPuzzle {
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

const PUZZLES = [-1, 0, 1, 2].map((offset) => puzzle(addDays(TODAY, offset), 15 + offset));

/** Noon on `day`, local time: the component reads the player's own calendar day. */
const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12, 0, 0);
};

function mount(clock: { day: string } = { day: TODAY }) {
  const now = () => noon(clock.day);
  return render(
    <TestHostProvider>
      <DailyGame puzzles={PUZZLES} now={now} />
    </TestHostProvider>,
  );
}

const board = () =>
  screen.getAllByRole('listitem').filter((li) => li.querySelector('.text-pretty'));
const titles = () => board().map((li) => li.querySelector('.text-pretty')?.textContent);
const card = (title: string) => screen.getByRole('button', { name: new RegExp(`: ${title}$`) });
const check = () => screen.getByRole('button', { name: /Check the order/ });
const swap = (a: string, b: string) => {
  fireEvent.click(card(a));
  fireEvent.click(card(b));
};
/** Arrange the board top to bottom with swaps, skipping places already right. */
function arrange(order: string[]) {
  order.forEach((title, i) => {
    const now = titles();
    if (now[i] !== title) swap(now[i]!, title);
  });
  expect(titles()).toEqual(order);
}
const stored = () => parseSave(window.localStorage.getItem(DAILY_STORAGE_KEY));
const ANSWER = TITLES.map((title) => `${title} 15`);

beforeEach(() => {
  window.localStorage.clear();
});

describe('the daily board', () => {
  it('renders no moment on the server: the visitor’s day is only known in the browser', () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>
        <DailyGame puzzles={PUZZLES} now={() => noon(TODAY)} />
      </TestHostProvider>,
    );
    expect(html).not.toContain('Alpha');
    expect(html).toContain('aria-hidden');
  });

  it('opens the puzzle of the player’s own day, shuffled, with no date or era on show', () => {
    mount();
    expect(screen.getByText(/No\. 15 · Wednesday · Across the eras/)).toBeInTheDocument();
    expect(titles()).toEqual(['Charlie 15', 'Alpha 15', 'Echo 15', 'Bravo 15', 'Delta 15']);
    expect(document.body.textContent).not.toMatch(/October \d|1989/);
    expect(document.querySelector('a[href^="/story/"]')).toBeNull();
  });

  it('swaps two tapped moments, and a second tap on the same one puts it down', () => {
    mount();
    fireEvent.click(card('Charlie 15'));
    expect(card('Charlie 15')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Now tap the moment to swap it with.')).toBeInTheDocument();
    fireEvent.click(card('Charlie 15'));
    expect(card('Charlie 15')).toHaveAttribute('aria-pressed', 'false');
    swap('Charlie 15', 'Alpha 15');
    expect(titles()).toEqual(['Alpha 15', 'Charlie 15', 'Echo 15', 'Bravo 15', 'Delta 15']);
  });

  it('moves a focused moment with the arrow keys', () => {
    mount();
    fireEvent.keyDown(card('Charlie 15'), { key: 'ArrowDown' });
    expect(titles()).toEqual(['Alpha 15', 'Charlie 15', 'Echo 15', 'Bravo 15', 'Delta 15']);
    fireEvent.keyDown(card('Charlie 15'), { key: 'ArrowUp' });
    expect(titles()[0]).toBe('Charlie 15');
  });

  it('marks a try, locks what is in place, and will not take the same order twice', () => {
    mount();
    arrange(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    fireEvent.click(check());
    expect(screen.getByLabelText('Try 1: 1 in place, 4 one away')).toBeInTheDocument();
    // Alpha is in place: no longer a button.
    expect(screen.queryByRole('button', { name: /Alpha 15$/ })).toBeNull();
    expect(screen.getByLabelText('Place 1, in place: Alpha 15')).toBeInTheDocument();
    expect(card('Charlie 15')).toHaveAccessibleName('Place 2, one away: Charlie 15');
    expect(check()).toBeDisabled();
    expect(check()).toHaveTextContent('try 2 of 4');
    swap('Charlie 15', 'Bravo 15');
    expect(check()).toBeEnabled();
    // A moved card drops the mark it earned somewhere else.
    expect(card('Charlie 15')).toHaveAccessibleName('Place 3: Charlie 15');
  });

  it('ends on the right order: the score, five story links in date order, and the record on the device', () => {
    mount();
    arrange(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    fireEvent.click(check());
    arrange(ANSWER);
    fireEvent.click(check());

    expect(screen.getByText('Solved in 2 of 4')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fearless' })).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: /Read the story/ });
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      TITLES.map((title) => `/story/${title.toLowerCase()}-15`),
    );
    expect(within(links[0]!).getByText('October 1, 2014')).toBeInTheDocument();
    expect(within(links[0]!).getByText('1989')).toBeInTheDocument();
    expect(links[0]!.style.getPropertyValue('--era-bg')).toBe('#101820');
    expect(screen.queryByRole('button', { name: /Check the order/ })).toBeNull();
    expect(stored().stats).toMatchObject({
      played: 1,
      wins: 1,
      streak: 1,
      dist: [0, 1, 0, 0],
      lastDay: TODAY,
    });
  });

  it('ends after four wrong tries, and still shows the true order with its links', () => {
    mount();
    for (const order of [
      ['Bravo 15', 'Alpha 15', 'Delta 15', 'Charlie 15', 'Echo 15'],
      ['Charlie 15', 'Alpha 15', 'Bravo 15', 'Delta 15', 'Echo 15'],
      ['Bravo 15', 'Charlie 15', 'Alpha 15', 'Delta 15', 'Echo 15'],
      ['Alpha 15', 'Charlie 15', 'Bravo 15', 'Delta 15', 'Echo 15'],
    ]) {
      arrange(order);
      fireEvent.click(check());
    }
    expect(screen.getByText('Not this time')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Begin Again' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Read the story/ })).toHaveLength(5);
    expect(stored().stats).toMatchObject({ played: 1, wins: 0, streak: 1 });
  });

  it('shares squares and a link, never a moment: to the clipboard, or as text to copy by hand', async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mount();
    arrange(ANSWER);
    fireEvent.click(check());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share your result' }));
    });
    const text = String(writeText.mock.calls[0]?.[0]);
    expect(text.split('\n').slice(0, 2)).toEqual(['Long Story Short #15 1/4', '🟩🟩🟩🟩🟩']);
    expect(text).toMatch(/\/daily$/);
    for (const title of TITLES) expect(text).not.toContain(title);
    expect(screen.getByRole('button', { name: /Copied/ })).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error('denied'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Copied/ }));
    });
    expect(screen.getByLabelText('Your result, to copy')).toHaveValue(text);
  });

  it('comes back to the same board after a reload, finished or not', () => {
    const first = mount();
    arrange(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    fireEvent.click(check());
    first.unmount();
    const second = mount();
    expect(titles()).toEqual(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    expect(check()).toHaveTextContent('try 2 of 4');
    arrange(ANSWER);
    fireEvent.click(check());
    second.unmount();
    mount();
    expect(screen.getByText('Solved in 2 of 4')).toBeInTheDocument();
    expect(stored().stats.played).toBe(1);
  });

  it('turns to the next day’s puzzle at the player’s midnight, and the streak carries', () => {
    const clock = { day: TODAY };
    mount(clock);
    arrange(ANSWER);
    fireEvent.click(check());
    expect(screen.getByText('Solved in 1 of 4')).toBeInTheDocument();

    clock.day = addDays(TODAY, 1);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByText(/No\. 16 · Thursday/)).toBeInTheDocument();
    arrange(TITLES.map((title) => `${title} 16`));
    fireEvent.click(check());
    expect(stored().stats).toMatchObject({ played: 2, wins: 2, streak: 2, best: 2 });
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
    expect(screen.getByText(/No\. 17 ·/)).toBeInTheDocument();
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByRole('link', { name: 'Load today’s five' })).toBeNull();
    expect(puzzleFor(PUZZLES, '2020-01-01')?.number).toBe(14);
    expect(puzzleFor([], TODAY)).toBeUndefined();
  });

  it('says so when there is no puzzle at all', () => {
    render(
      <TestHostProvider>
        <DailyGame puzzles={[]} now={() => noon(TODAY)} />
      </TestHostProvider>,
    );
    expect(screen.getByText(/No puzzle today/)).toBeInTheDocument();
  });
});
