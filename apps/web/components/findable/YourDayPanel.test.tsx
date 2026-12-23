// @vitest-environment jsdom
import type {} from '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findDay } from '@/lib/longlive/on-this-day-paths';
import { ERA_WINDOWS } from '@/lib/longlive/on-this-day-meta';
import { BIRTHDAY_STORAGE_KEY } from '@/lib/longlive/your-day';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

import { BirthdayPicker, LocalToday } from './BirthdayPicker';
import { YourDayPanel } from './YourDayPanel';

// The visitor's clock is injected: noon on 23 December 2026, local time.
const NOW = new Date(2026, 11, 23, 12);
const stored = () => window.localStorage.getItem(BIRTHDAY_STORAGE_KEY);
const store = (value: object) => window.localStorage.setItem(BIRTHDAY_STORAGE_KEY, JSON.stringify(value));
const panel = () => within(screen.getByRole('region', { name: 'Your Taylor day' }));
const mount = (slug: string, years: number[] = []) =>
  render(<YourDayPanel day={findDay(slug)!} eras={ERA_WINDOWS} years={years} />);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.localStorage.clear();
  push.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('YourDayPanel', () => {
  it('asks whether the date is the visitor’s birthday when none is saved', () => {
    mount('june-14');
    expect(panel().getByText('Is June 14 your birthday?')).toBeInTheDocument();
    expect(panel().getByText(/Saved in this browser only, never sent to us/)).toBeInTheDocument();
    expect(panel().getByRole('link', { name: 'Find another date' })).toHaveAttribute('href', '/on-this-day');
  });

  it('saves the birthday in this browser and shows the two facts', () => {
    mount('june-14');
    fireEvent.change(panel().getByLabelText('Birth year (optional)'), { target: { value: '2010' } });
    fireEvent.click(panel().getByRole('button', { name: 'It’s my birthday' }));
    expect(JSON.parse(stored()!)).toEqual({ month: 6, day: 14, year: 2010 });
    expect(panel().getByText('June 14 is your Taylor day.')).toBeInTheDocument();
    expect(panel().getByText(/You were born in her Fearless era\./)).toBeInTheDocument();
    expect(panel().getByRole('link', { name: 'See that era' })).toHaveAttribute('href', '/era/fearless');
    expect(panel().getByText(/At your age, Taylor’s debut album was still 4 months away\./)).toBeInTheDocument();
  });

  it('links the era she was in at the fan’s age', () => {
    store({ month: 12, day: 13, year: 1994 });
    mount('december-13');
    expect(panel().getByText('You share your birthday with Taylor.')).toBeInTheDocument();
    expect(panel().getByText(/Taylor was 5 when you were born\./)).toBeInTheDocument();
    expect(panel().getByText(/At your age, Taylor was in her evermore era\. It was December 2021\./)).toBeInTheDocument();
    expect(panel().getByRole('link', { name: 'See what she was doing' })).toHaveAttribute('href', '/era/evermore');
  });

  it('points at the year the fan was born when the page has something from that very day', () => {
    store({ month: 12, day: 13, year: 2012 });
    mount('december-13', [2012, 2019]);
    expect(panel().getByRole('link', { name: 'Jump to 2012' })).toHaveAttribute('href', '#y2012');
    cleanup();
    mount('december-13', [2019]);
    expect(panel().queryByRole('link', { name: /Jump to/ })).toBeNull();
  });

  it('tells a fan older than Taylor the truth', () => {
    store({ month: 3, day: 2, year: 1975 });
    mount('march-2');
    expect(panel().getByText(/You were 14 when Taylor was born\./)).toBeInTheDocument();
    expect(panel().getByText(/Taylor has not been your age yet\./)).toBeInTheDocument();
  });

  it('works without a birth year, and takes one later', () => {
    store({ month: 3, day: 2 });
    mount('march-2');
    expect(panel().getByText('March 2 is your Taylor day.')).toBeInTheDocument();
    expect(panel().queryByText(/At your age/)).toBeNull();
    fireEvent.change(panel().getByLabelText('Birth year (optional)'), { target: { value: '1975' } });
    fireEvent.click(panel().getByRole('button', { name: 'Add my birth year' }));
    expect(JSON.parse(stored()!)).toEqual({ month: 3, day: 2, year: 1975 });
    expect(panel().getByText(/Taylor has not been your age yet\./)).toBeInTheDocument();
  });

  it('never gives the year field a name, in either form, so no request can carry it', () => {
    mount('june-14');
    expect(panel().getByLabelText('Birth year (optional)')).not.toHaveAttribute('name');
    cleanup();
    store({ month: 3, day: 2 });
    mount('march-2');
    expect(panel().getByLabelText('Birth year (optional)')).not.toHaveAttribute('name');
  });

  it('ignores a year that is not one, or is in the future', () => {
    mount('june-14');
    fireEvent.change(panel().getByLabelText('Birth year (optional)'), { target: { value: '2099' } });
    fireEvent.click(panel().getByRole('button', { name: 'It’s my birthday' }));
    expect(JSON.parse(stored()!)).toEqual({ month: 6, day: 14 });
  });

  it('on another date, links to the saved one', () => {
    store({ month: 6, day: 14, year: 2010 });
    mount('july-24');
    expect(panel().getByRole('link', { name: 'Your Taylor day is June 14' })).toHaveAttribute(
      'href',
      '/on-this-day/june-14',
    );
    expect(panel().queryByText(/At your age/)).toBeNull();
  });

  it('forgets the birthday when asked', () => {
    store({ month: 6, day: 14, year: 2010 });
    mount('june-14');
    fireEvent.click(panel().getByRole('button', { name: 'Forget my birthday' }));
    expect(stored()).toBeNull();
    expect(panel().getByText('Is June 14 your birthday?')).toBeInTheDocument();
  });

  it('shares the date page’s own link and never the birth year', async () => {
    store({ month: 12, day: 13, year: 1994 });
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    mount('december-13');
    fireEvent.click(panel().getByRole('button', { name: 'Share my Taylor day' }));
    expect(share).toHaveBeenCalledWith({
      title: 'December 13 in Taylor Swift history',
      text: 'My birthday in Taylor Swift history: December 13. At my age she was in her evermore era.',
      url: `${window.location.origin}/on-this-day/december-13`,
    });
    expect(JSON.stringify(share.mock.calls)).not.toContain('1994');
    Reflect.deleteProperty(navigator, 'share');
  });

  it('copies the link where the browser cannot share', async () => {
    store({ month: 3, day: 2 });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mount('march-2');
    fireEvent.click(panel().getByRole('button', { name: 'Share my Taylor day' }));
    expect(await panel().findByText('Link copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(
      `My birthday in Taylor Swift history: March 2. ${window.location.origin}/on-this-day/march-2`,
    );
  });
});

describe('BirthdayPicker', () => {
  const pick = (month: string, day: string, year?: string) => {
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: month } });
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: day } });
    if (year) fireEvent.change(screen.getByLabelText('Birth year (optional)'), { target: { value: year } });
    fireEvent.click(screen.getByRole('button', { name: 'Show my Taylor day' }));
  };

  it('saves the birthday here and opens its date page', () => {
    render(<BirthdayPicker />);
    pick('6', '14', '2010');
    expect(JSON.parse(stored()!)).toEqual({ month: 6, day: 14, year: 2010 });
    expect(push).toHaveBeenCalledWith('/on-this-day/june-14');
  });

  it('refuses a date that does not exist and saves nothing', () => {
    render(<BirthdayPicker />);
    pick('2', '30');
    expect(screen.getByText('February does not have that many days.')).toBeInTheDocument();
    expect(stored()).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('opens on a saved birthday and links to it', () => {
    store({ month: 6, day: 14, year: 2010 });
    render(<BirthdayPicker />);
    expect(screen.getByLabelText('Month')).toHaveValue('6');
    expect(screen.getByLabelText('Day')).toHaveValue('14');
    expect(screen.getByLabelText('Birth year (optional)')).toHaveValue('2010');
    expect(screen.getByRole('link', { name: 'June 14' })).toHaveAttribute('href', '/on-this-day/june-14');
  });

  it('never gives the year field a name, so no request can carry it', () => {
    render(<BirthdayPicker />);
    expect(screen.getByLabelText('Birth year (optional)')).not.toHaveAttribute('name');
  });
});

describe('LocalToday', () => {
  it('says nothing when the visitor’s date is the server’s', () => {
    const { container } = render(<LocalToday serverDay={findDay('december-23')!} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers the visitor’s own date when it differs from the server’s UTC date', () => {
    render(<LocalToday serverDay={findDay('december-24')!} />);
    expect(screen.getByText(/It is December 23 where you are\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See December 23 in Taylor Swift history' })).toHaveAttribute(
      'href',
      '/on-this-day/december-23',
    );
  });
});
