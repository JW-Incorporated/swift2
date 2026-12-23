import { describe, expect, it } from 'vitest';
import { confidenceLabel, type ContentItem } from '@swift2/experience';

import {
  DAILY_BLOCK_DAYS,
  DAILY_CARD_COUNT,
  DAILY_LAUNCH_DAY,
  addDays,
  dayNumber,
  difficultyFor,
} from './daily-game';
import {
  DAILY_SETTLE_DAYS,
  dailyPool,
  dailyPuzzle,
  dailyPuzzleWindow,
  isDailyCandidate,
  quotedSpans,
  quotesOnlyTitles,
} from './daily-game-pool';
import { findStory, isIndexableStory, stories, storyKey } from './story';
import './vault-wiring';

// The real vault, on days that are written out: the launch day and the 440 after it. No test
// here reads the wall clock, so the suite passes on whatever date it is run.

const DAYS = Array.from({ length: 441 }, (_, i) => addDays(DAILY_LAUNCH_DAY, i));
const bySlug = new Map(stories().map((item) => [storyKey(item), item]));
const puzzles = DAYS.map((day) => dailyPuzzle(day));

describe('the daily pool', () => {
  it('is large, and holds enough landmarks for the easy days', () => {
    const pool = dailyPool(DAILY_LAUNCH_DAY);
    expect(pool.length).toBeGreaterThan(400);
    expect(pool.filter((m) => m.landmark).length).toBeGreaterThan(40);
    expect(new Set(pool.map((m) => m.slug)).size).toBe(pool.length);
  });

  it('holds confirmed, sourced stories with a page of their own and a date the vault states', () => {
    for (const { slug } of dailyPool(DAILY_LAUNCH_DAY)) {
      const item = bySlug.get(slug)!;
      expect(confidenceLabel(item.confidence), slug).toBeUndefined();
      expect(item.sources?.length ?? 0, slug).toBeGreaterThan(0);
      expect(isIndexableStory(item), slug).toBe(true);
      expect(findStory(slug), slug).toEqual({ kind: 'story', item });
      expect(item.dateLabel, slug).toMatch(/\d{4}$/);
    }
  });

  it('never uses a headline that prints the year, or quotes anything but a song or album title', () => {
    for (const { slug } of dailyPool(DAILY_LAUNCH_DAY)) {
      const { title } = bySlug.get(slug)!;
      expect(title, slug).not.toMatch(/\b20[0-4]\d\b/);
      expect(quotesOnlyTitles(title), title).toBe(true);
    }
  });

  it('leaves out a sub-confirmed story, a covered one and one with no source', () => {
    const base = stories().find((item) => isDailyCandidate(item, DAILY_LAUNCH_DAY))!;
    expect(isDailyCandidate({ ...base, confidence: 'plausible' }, DAILY_LAUNCH_DAY)).toBe(false);
    expect(isDailyCandidate({ ...base, sources: [] }, DAILY_LAUNCH_DAY)).toBe(false);
    expect(isDailyCandidate({ ...base, title: `${base.title} in 2019` }, DAILY_LAUNCH_DAY)).toBe(
      false,
    );
    expect(
      isDailyCandidate(
        { ...base, title: `${base.title}: "a line someone said"` },
        DAILY_LAUNCH_DAY,
      ),
    ).toBe(false);
    expect(isDailyCandidate({ ...base, dateLabel: '2012' }, DAILY_LAUNCH_DAY)).toBe(false);
  });

  it('holds a story back until it has been on the site a week, so a day’s pool is settled before the day starts', () => {
    const base = stories().find((item) => isDailyCandidate(item, DAILY_LAUNCH_DAY))!;
    const day = '2027-06-20';
    const published = (publishedOn: string): ContentItem => ({ ...base, publishedOn });
    expect(isDailyCandidate(published(addDays(day, -DAILY_SETTLE_DAYS)), day)).toBe(true);
    expect(isDailyCandidate(published(addDays(day, -DAILY_SETTLE_DAYS + 1)), day)).toBe(false);
    expect(isDailyCandidate(published(day), day)).toBe(false);
    // Nor a moment that only just happened: it would be the obvious last card.
    expect(isDailyCandidate({ ...base, publishedOn: undefined, date: addDays(day, -2) }, day)).toBe(
      false,
    );
  });
});

describe('quoted words in a headline', () => {
  it('finds double and single quoted spans, and leaves apostrophes alone', () => {
    expect(quotedSpans('The "willow" video’s final scene')).toEqual(['willow']);
    expect(quotedSpans('“Anti-Hero” dominates')).toEqual(['Anti-Hero']);
    expect(
      quotedSpans("An unknown 16-year-old, performing for Yahoo's 'Who's Next?' showcase"),
    ).toEqual(["Who's Next?"]);
    expect(quotedSpans("Sixteen hours' notice: Taylor's announcement")).toEqual([]);
    expect(quotedSpans('A quote that "never closes')).toBeUndefined();
  });

  it('passes a song or album title and nothing else', () => {
    expect(quotesOnlyTitles('“Blank Space” flips the narrative')).toBe(true);
    expect(quotesOnlyTitles("The 'Anti-Hero' video, and the scale scene that got cut")).toBe(true);
    expect(quotesOnlyTitles('"All Too Well" on SNL')).toBe(true);
    expect(quotesOnlyTitles('No quotes at all')).toBe(true);
    expect(quotesOnlyTitles('She says "something that is not a title"')).toBe(false);
    expect(quotesOnlyTitles("Delicate's confession: 'words from the song'")).toBe(false);
    expect(quotesOnlyTitles('"Karma" and "not a title"')).toBe(false);
  });
});

describe('the puzzle of each day, launch day to 440 days on', () => {
  it('exists every day, numbered from 1, with the weekday’s difficulty', () => {
    puzzles.forEach((puzzle, i) => {
      expect(puzzle, DAYS[i]).toBeDefined();
      expect(puzzle!.number).toBe(i + 1);
      expect(puzzle!.day).toBe(DAYS[i]);
      expect(puzzle!.difficulty).toBe(difficultyFor(DAYS[i]!));
    });
  });

  it('is five stories in true date order, far enough apart that the vault’s dates settle it', () => {
    for (const puzzle of puzzles) {
      const items = puzzle!.cards.map((card) => bySlug.get(card.slug)!);
      expect(items).toHaveLength(DAILY_CARD_COUNT);
      expect(new Set(items).size).toBe(DAILY_CARD_COUNT);
      const days = items.map((item) => dayNumber(item.date));
      const gaps = days.slice(1).map((d, i) => d - days[i]!);
      // 45 days at the least, under every rule and its fallbacks: wider than the month a
      // month-only date could hide in. (Each difficulty's own gap is held in daily-game.test.ts,
      // on a fixed pool, so a content change can never fail it.)
      expect(Math.min(...gaps), puzzle!.day).toBeGreaterThanOrEqual(45);
    }
  });

  it('gives each card its story page, its date and its era, and starts with none in place', () => {
    for (const puzzle of puzzles) {
      const answer = puzzle!.cards.map((card) => card.slug);
      expect([...puzzle!.start].sort()).toEqual([...answer].sort());
      expect(puzzle!.start.some((slug, i) => slug === answer[i])).toBe(false);
      for (const card of puzzle!.cards) {
        const item = bySlug.get(card.slug)!;
        expect(card.href).toBe(`/story/${card.slug}`);
        expect(card.title).toBe(item.title);
        expect(card.dateLabel).toBe(item.dateLabel);
        expect(card.theme['--era-bg']).toMatch(/^#/);
        expect(card.theme).not.toHaveProperty('--era-font');
      }
    }
  });

  it('never repeats a story within a fortnight', () => {
    const lastSeen = new Map<string, number>();
    puzzles.forEach((puzzle, i) => {
      for (const { slug } of puzzle!.cards) {
        const before = lastSeen.get(slug);
        if (before !== undefined) expect(i - before, slug).toBeGreaterThan(DAILY_BLOCK_DAYS);
        lastSeen.set(slug, i);
      }
    });
    expect(lastSeen.size).toBeGreaterThan(300);
  });

  it('is the same puzzle however often it is asked for', () => {
    for (const day of [DAYS[0]!, DAYS[200]!, DAYS[400]!]) {
      expect(dailyPuzzle(day)).toEqual(dailyPuzzle(day));
    }
  });

  it('is not changed by a story published that day', () => {
    const day = DAYS[30]!;
    const base = stories()[0]!;
    const fresh: ContentItem[] = Array.from({ length: 30 }, (_, i) => ({
      ...base,
      id: `fresh-${i}`,
      slug: `fresh-story-${i}`,
      date: addDays('2010-01-01', i * 150),
      publishedOn: day,
    }));
    expect(dailyPuzzle(day, [...stories(), ...fresh])).toEqual(dailyPuzzle(day));
  });
});

describe('what the page is sent', () => {
  it('is yesterday, today, tomorrow and the day after, by the injected clock', () => {
    const now = new Date('2027-03-10T15:30:00Z');
    expect(dailyPuzzleWindow(now).map((puzzle) => puzzle.day)).toEqual([
      '2027-03-09',
      '2027-03-10',
      '2027-03-11',
      '2027-03-12',
    ]);
    expect(dailyPuzzleWindow(now)).toEqual(dailyPuzzleWindow(new Date('2027-03-10T00:00:01Z')));
  });

  it('covers the calendar day of every timezone, and the midnight after it', () => {
    // UTC-12 to UTC+14: a visitor's own date is the server's UTC date, the day before or the day after.
    const now = new Date('2027-12-31T23:30:00Z');
    const days = dailyPuzzleWindow(now).map((puzzle) => puzzle.day);
    expect(days).toContain('2027-12-31');
    expect(days).toContain('2028-01-01');
    expect(days).toContain('2028-01-02');
    expect(days).toContain('2027-12-30');
  });
});
