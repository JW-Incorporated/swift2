import { describe, expect, it } from 'vitest';
import { confidenceLabel, type ContentItem } from '@swift2/experience';

import {
  DAILY_BLOCK_DAYS,
  DAILY_CARD_COUNT,
  DAILY_LAUNCH_DAY,
  addDays,
  dayNumber,
  difficultyFor,
  orderIsKnown,
} from './daily-game';
import {
  DAILY_SETTLE_DAYS,
  dailyPool,
  dailyPuzzle,
  datePrecision,
  isDailyCandidate,
  isSettled,
  quotedSpans,
  quotesOnlyTitles,
  wasThereAtLaunch,
} from './daily-game-pool';
import { findStory, isIndexableStory, stories, storyKey } from './story';
import './vault-wiring';

// The real vault, on days that are written out: the launch day and the 440 after it. No test
// here reads the wall clock, so the suite passes on whatever date it is run.

const DAYS = Array.from({ length: 441 }, (_, i) => addDays(DAILY_LAUNCH_DAY, i));
const bySlug = new Map(stories().map((item) => [storyKey(item), item]));
const puzzles = DAYS.map((day) => dailyPuzzle(day));
const A_MONTH =
  /^(January|February|March|April|May|June|July|August|September|October|November|December) /;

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
      expect(item.dateLabel, slug).toMatch(A_MONTH);
    }
  });

  it('takes a date to the day or to a named month, never a season or a part of a year', () => {
    expect(datePrecision('October 30, 2012')).toBe('day');
    expect(datePrecision('October 2012')).toBe('month');
    for (const label of [
      'Late 2014',
      'Fall 2025',
      'Spring 2009',
      'Early 2020',
      'Summer 2016',
      '2012',
      'Mid-October 2012',
      'Octember 2012',
      'October 30',
    ]) {
      expect(datePrecision(label), label).toBeUndefined();
    }
    const base = stories().find((item) => isDailyCandidate(item, DAILY_LAUNCH_DAY))!;
    expect(
      isDailyCandidate({ ...base, dateLabel: 'Late 2014', date: '2014-11-01' }, DAILY_LAUNCH_DAY),
    ).toBe(false);
    expect(
      isDailyCandidate({ ...base, dateLabel: 'Fall 2025', date: '2025-10-01' }, DAILY_LAUNCH_DAY),
    ).toBe(false);
    // The vault's own season-dated stories are out of the pool on every day checked.
    const seasonal = stories().filter((item) =>
      /^(Late|Early|Mid|Fall|Spring|Summer|Winter|Autumn)\b/.test(item.dateLabel),
    );
    expect(seasonal.length).toBeGreaterThan(0);
    for (const day of [DAYS[0]!, DAYS[220]!, DAYS[440]!]) {
      const pool = new Set(dailyPool(day).map((m) => m.slug));
      for (const item of seasonal) expect(pool.has(storyKey(item)), item.dateLabel).toBe(false);
    }
  });

  it('marks a month-only date as such, so the picker can keep it apart from its own month', () => {
    for (const moment of dailyPool(DAILY_LAUNCH_DAY)) {
      const item = bySlug.get(moment.slug)!;
      expect(moment.monthOnly, moment.slug).toBe(!/\d, \d{4}$/.test(item.dateLabel));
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

  it('needs a publish day from any story added after the launch: no stamp, no card', () => {
    const day = '2027-06-20';
    // A story that was in the vault at the launch with no publish day keeps its place.
    const old = stories().find(
      (item) => item.publishedOn === undefined && isDailyCandidate(item, DAILY_LAUNCH_DAY),
    )!;
    expect(isSettled(old, day)).toBe(true);
    // The same story under a name the launch never saw: added later, and not stamped.
    const added: ContentItem = {
      ...old,
      id: 'added-after-launch',
      slug: 'a-story-added-after-the-launch',
      aliases: undefined,
    };
    expect(storyKey(added)).not.toBe(storyKey(old));
    expect(isSettled(added, day)).toBe(false);
    expect(isDailyCandidate(added, day)).toBe(false);
    expect(isDailyCandidate(added, addDays(day, 400))).toBe(false);
    // Renamed since the launch, but the story ledger kept its old name: still the same story.
    const renamed: ContentItem = { ...added, aliases: [storyKey(old)] };
    expect(wasThereAtLaunch(renamed)).toBe(true);
    expect(isSettled(renamed, day)).toBe(true);
    // An id that followed a headline edit, on a story that keeps its slug, changes nothing.
    expect(wasThereAtLaunch({ ...old, slug: storyKey(old), id: 'a-new-headline' })).toBe(true);
    // With its publish day it joins a week later, and not a day sooner.
    const stamped = { ...added, publishedOn: '2027-06-10' };
    expect(isDailyCandidate(stamped, '2027-06-16')).toBe(false);
    expect(isDailyCandidate(stamped, '2027-06-17')).toBe(true);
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
  it('exists every day, numbered from 1, labelled with the rule it was really drawn under', () => {
    let own = 0;
    puzzles.forEach((puzzle, i) => {
      expect(puzzle, DAYS[i]).toBeDefined();
      expect(puzzle!.number).toBe(i + 1);
      expect(puzzle!.day).toBe(DAYS[i]);
      // The weekday's own rule, or the midweek mix it fell back to.
      expect([difficultyFor(DAYS[i]!), 'medium']).toContain(puzzle!.difficulty);
      if (puzzle!.difficulty === difficultyFor(DAYS[i]!)) own += 1;
    });
    // Falling back is the exception.
    expect(own).toBeGreaterThan(DAYS.length * 0.9);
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

  it('never deals two cards the vault’s dates cannot order: no shared day, no month-only date in a card’s month', () => {
    puzzles.forEach((puzzle, i) => {
      const moments = new Map(dailyPool(DAYS[i]!).map((m) => [m.slug, m]));
      const picked = puzzle!.cards.map((card) => moments.get(card.slug)!);
      for (const card of puzzle!.cards) expect(card.dateLabel, card.slug).toMatch(A_MONTH);
      for (const a of picked) {
        for (const b of picked) if (a !== b) expect(orderIsKnown(a, b), puzzle!.day).toBe(true);
      }
    });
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

  it('is not changed by stories added without a publish day, that day or any later one', () => {
    const base = stories().find((item) => item.publishedOn === undefined)!;
    const unstamped: ContentItem[] = Array.from({ length: 30 }, (_, i) => ({
      ...base,
      id: `unstamped-${i}`,
      slug: `unstamped-story-${i}`,
      date: addDays('2010-01-01', i * 150),
    }));
    for (const day of [DAYS[30]!, DAYS[300]!]) {
      expect(dailyPuzzle(day, [...stories(), ...unstamped])).toEqual(dailyPuzzle(day));
    }
  });
});
