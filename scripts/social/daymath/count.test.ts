// The count of a Day Math piece (docs/social/day-math.md): how it is made from two dates, and how much of it a
// caption may say. The piece, the chooser and the planner: daymath.test.ts.
import { describe, expect, it } from 'vitest';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { archive as fixture, carouselItem } from '../lib/carousel-test-item.ts';
import { countLine, countOf, countText, spanOf } from '../lib/day-math.mjs';
import { buildDayMath } from './build.mjs';

const stories = fixture();
const render = async (slides: object[]) => slides.map((_, i) => Buffer.from(`counted picture ${i}`));
const pieceOf = async (story: string, day: string, body: string) => (await buildDayMath({ pieceId: `carousel-daymath-${day}`, facts: [{ story, note: true }], body, scheduledAt: `${day}T13:00:00.000Z` } as never, { archive: stories, render } as never)).item as { body: string; slides: { kind: string; note?: string }[] };
const issues = (item: object, body: string) => carouselFactIssues({ ...item, body } as never, stories as never);

describe('the span in years, months and days', () => {
  const day = (year: number, month: number, d: number) => ({ year, month, day: d });
  it('counts whole years and months first, and the days that are left', () => {
    expect(spanOf(day(2007, 11, 7), day(2027, 1, 6))).toEqual({ years: 19, months: 1, days: 30 });
    expect(spanOf(day(2018, 5, 8), day(2023, 3, 17))).toEqual({ years: 4, months: 10, days: 9 });
    expect(spanOf(day(2023, 1, 28), day(2023, 2, 28))).toEqual({ years: 0, months: 1, days: 0 });
    expect(spanOf(day(2020, 2, 29), day(2024, 2, 29))).toEqual({ years: 4, months: 0, days: 0 });
    expect(spanOf(day(2024, 1, 31), day(2024, 3, 31))).toEqual({ years: 0, months: 2, days: 0 });
  });
  it('a month is whole only when it ends on the same day of the month: nothing is rounded up', () => {
    // Until the review of 2026-12-23 the day was moved back to the end of a shorter month, and these read "1 month".
    expect(spanOf(day(2023, 1, 29), day(2023, 2, 28))).toEqual({ years: 0, months: 0, days: 30 });
    expect(spanOf(day(2023, 1, 30), day(2023, 2, 28))).toEqual({ years: 0, months: 0, days: 29 });
    expect(spanOf(day(2023, 1, 31), day(2023, 2, 28))).toEqual({ years: 0, months: 0, days: 28 });
    expect(spanOf(day(2024, 1, 31), day(2024, 3, 1))).toEqual({ years: 0, months: 0, days: 30 }); // there is no February 31 to be a month from
    expect(spanOf(day(2024, 1, 31), day(2024, 5, 1))).toEqual({ years: 0, months: 2, days: 31 }); // nor an April 31: two months to March 31
  });
  it('a leap day has no year on February 28', () => {
    expect(spanOf(day(2020, 2, 29), day(2021, 2, 28))).toEqual({ years: 0, months: 11, days: 30 }); // it read "1 year"
    expect(spanOf(day(2020, 2, 29), day(2021, 3, 1))).toEqual({ years: 0, months: 11, days: 31 });
    expect(spanOf(day(2020, 2, 29), day(2021, 3, 29))).toEqual({ years: 1, months: 1, days: 0 });
    expect(spanOf(day(2020, 2, 29), day(2023, 2, 28))).toEqual({ years: 2, months: 11, days: 30 });
  });
  it('whatever the two days, the parts add up to the count again', () => {
    const add = ({ year, month, day: d }: { year: number; month: number; day: number }, months: number, days: number) => Date.UTC(year, month - 1 + months, d + days);
    for (let n = 0; n < 1500; n += 1) {
      const from = new Date(Date.UTC(2006, 0, 1) + n * 5 * 86_400_000);
      const to = new Date(from.getTime() + (1 + ((n * 37) % 4000)) * 86_400_000);
      const [a, b] = [from, to].map((d) => day(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()));
      const span = spanOf(a, b);
      expect(add(a, span.years * 12 + span.months, span.days), `${from.toISOString()} to ${to.toISOString()}`).toBe(to.getTime());
      expect(span.days).toBeLessThan(62);
    }
  });
});

describe('the count', () => {
  it('says the count to the day a post goes out, and between two stories', () => {
    const [, b, c] = stories;
    expect(countOf(c, '2021-05-30')).toEqual({ days: 3000, today: true, from: 'vault-c', to: '2021-05-30', words: { cover: '3,000 days ago today', kicker: 'March 13, 2013 to May 30, 2021', title: '3,000 days', note: 'That is 8 years, 2 months and 17 days. Counted day by day from the date in our archive.' } });
    expect(countOf(b, c)).toMatchObject({ days: 1460, today: false, from: 'vault-b', to: 'vault-c', words: { cover: '1,460 days apart', kicker: 'March 14, 2009 to March 13, 2013', note: 'That is 3 years, 11 months and 27 days. Counted day by day from the dates in our archive.' } });
  });
  it('one day is "1 day"', () => {
    expect(countOf(stories[2], '2013-03-14')!.words).toMatchObject({ cover: '1 day ago today', title: '1 day', note: 'That is 1 day. Counted day by day from the date in our archive.' });
    expect(countOf(stories[2], '2013-03-15')!.words.title).toBe('2 days');
  });
  it('adds the thirteen only when it divides the count', () => {
    expect(countOf(stories[2], '2018-08-23')!.words.note).toBe('That is 5 years, 5 months and 10 days. Counted day by day from the date in our archive. And 1,989 is 13 × 153.');
    expect(countOf(stories[2], '2013-03-26')!.words.note).not.toContain('13 ×'); // thirteen days are thirteen days
  });
  it('makes no count without two exact days in the right order', () => {
    const [monthOnly, b, c] = stories;
    expect(countOf(monthOnly, c)).toBeNull();
    expect(countOf(c, b)).toBeNull();
    expect(countOf(c, '2013-03-13')).toBeNull();
    expect(countOf(c, '2021-02-30')).toBeNull();
    expect(countOf({ ...b, kind: 'live' }, c)).toBeNull(); // a live item carries the day it was seen
  });
});

describe('what a caption may say of the count', () => {
  it('the days and the two dates, with a name of its story', async () => {
    const item = await pieceOf('vault-c', '2021-05-30', 'x');
    expect(issues(item, '3,000 days since omaha and it feels like a week')).toEqual([]);
    expect(issues(item, 'march 13, 2013 to may 30, 2021. omaha, i counted')).toEqual([]);
    expect(issues(item, '4,000 days since omaha')).toContain('the caption: the number 4000 is in none of the stories');
    // Without a count nothing changes for a carousel: the number of another story is still refused.
    expect(carouselFactIssues(carouselItem({ body: '3,000 days since omaha' }) as never, stories as never).join(' ')).toContain('the number 3000 is in none of the stories');
  });
  it('not the span in years and months: that stays on the slide, where code wrote it', async () => {
    const item = await pieceOf('vault-c', '2021-05-30', 'x');
    expect(item.slides.find((s) => s.kind === 'count')!.note).toContain('8 years, 2 months and 17 days');
    expect(issues(item, '8 years, 2 months and 17 days since omaha')).toEqual(['the caption: the number 8 is in none of the stories', 'the caption: the number 2 is in none of the stories']);
    expect([countText(item), countLine(item)]).toEqual(['March 13, 2013 to May 30, 2021. 3,000 days', 'Day count (made by code from the stored dates, not by a person): 3,000 days, from March 13, 2013 until May 30, 2021.']);
  });
  it('not the factors of the line about thirteen: "101 weeks" on a piece of 1,313 days is refused', async () => {
    // Until the review of 2026-12-23 the whole count slide counted as said, so 13 and 101 were free to use.
    const item = await pieceOf('vault-c', '2016-10-16', 'x');
    expect(item.slides.find((s) => s.kind === 'count')!.note).toContain('And 1,313 is 13 × 101.');
    expect(issues(item, "1,313 days since omaha, that's 101 weeks")).toEqual(['the caption: the number 101 is in none of the stories']);
    expect(issues(item, '1,313 days since omaha')).toEqual([]);
  });
  it('and no thirteen from the slide: "13 years ago" on a piece of under three years is refused', async () => {
    const item = await pieceOf('vault-b', '2011-12-09', 'x'); // March 14, 2009: no 13 in the story or its dates
    expect(item.slides.find((s) => s.kind === 'count')!.note).toContain('That is 2 years, 8 months and 25 days.');
    expect(issues(item, 'fearless, 13 years ago')).toEqual(['the caption: the number 13 is in none of the stories']);
    expect(issues(item, 'fearless, thirteen years ago')).toEqual(['the caption: the number 13 is in none of the stories']);
    expect(issues(item, 'fearless, 1,000 days ago')).toEqual([]);
  });
});
