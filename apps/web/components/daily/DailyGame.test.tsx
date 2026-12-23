// @vitest-environment jsdom
import type {} from '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DAILY_STORAGE_KEY } from '@/lib/longlive/daily-game-state';
import { TestHostProvider } from '@/lib/test-host';
import { DailyGame } from './DailyGame';
import {
  ANSWER,
  DAYS,
  TITLES,
  TODAY,
  arrange,
  card,
  check,
  mount,
  noon,
  stored,
  swap,
  titles,
} from './daily-test-kit';

// The board, driven the way a player drives it, on an injected clock: no test reads the real one.
// What happens when the day turns is in DailyGame.days.test.tsx.

beforeEach(() => {
  window.localStorage.clear();
});

describe('the daily board', () => {
  it('renders no moment on the server: the visitor’s day is only known in the browser', () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>
        <DailyGame days={DAYS} now={() => noon(TODAY)} />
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

  it('is sent, and keeps on the device, nothing that reads as the answer until the day is over', () => {
    const sent = JSON.stringify(DAYS);
    expect(sent).not.toMatch(/Alpha|Bravo|October|1989|\/story\//);
    mount();
    arrange(['Alpha 15', 'Charlie 15', 'Bravo 15', 'Echo 15', 'Delta 15']);
    fireEvent.click(check());
    const held = window.localStorage.getItem(DAILY_STORAGE_KEY) ?? '';
    expect(held).toContain('Alpha 15');
    expect(held).not.toMatch(/October|1989|\/story\//);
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

  it('says so when there is no puzzle at all', () => {
    render(
      <TestHostProvider>
        <DailyGame days={[]} now={() => noon(TODAY)} />
      </TestHostProvider>,
    );
    expect(screen.getByText(/No puzzle today/)).toBeInTheDocument();
  });
});
