import { describe, expect, it } from 'vitest';

import { DAILY_LAUNCH_DAY, addDays } from './daily-game';
import { dailyPuzzle, dailySealedWindow, daysLiveAt } from './daily-game-pool';
import { dayStatus, openDay, openSealedDay, revealOf, toPuzzle } from './daily-game-state';
import './vault-wiring';

// What leaves the server, on the real vault: the puzzle as a browser holds it, and the sealed
// days the page is sent. The answer must not be readable in either. Every day here is written
// out or counted from the launch day; nothing reads the wall clock.

const DAYS = Array.from({ length: 441 }, (_, i) => addDays(DAILY_LAUNCH_DAY, i));
const puzzles = DAYS.map((day) => dailyPuzzle(day));

describe('what a browser is given of a day', () => {
  it('is the five headlines in the shuffled order, and nothing that reads as the answer', () => {
    for (const puzzle of puzzles) {
      const held = toPuzzle(puzzle!);
      expect(held.cards.map((card) => card.slug)).toEqual(puzzle!.start);
      const text = JSON.stringify(held);
      for (const card of puzzle!.cards) {
        expect(text).not.toContain(card.dateLabel);
        expect(text).not.toContain(card.href);
        expect(text).toContain(JSON.stringify(card.title));
      }
      expect(Object.keys(held).sort()).toEqual(
        ['cards', 'checks', 'day', 'difficulty', 'number', 'reveal', 'seed'].sort(),
      );
    }
  });

  it('still plays to the true order, and opens the dates only then', () => {
    for (const puzzle of [puzzles[0]!, puzzles[100]!, puzzles[440]!]) {
      const save = openDay(
        {
          v: 1,
          stats: { played: 0, wins: 0, dist: [0, 0, 0, 0], streak: 0, best: 0, lastDay: null },
        },
        toPuzzle(puzzle),
      );
      expect(revealOf(save.progress!)).toBeUndefined();
      const answer = puzzle.cards.map((card) => card.slug);
      const solved = { ...save.progress!, order: answer, guesses: [answer] };
      expect(dayStatus(solved).solved).toBe(true);
      expect(revealOf(solved)?.map((card) => card.dateLabel)).toEqual(
        puzzle.cards.map((card) => card.dateLabel),
      );
      expect(revealOf(solved)?.map((card) => card.href)).toEqual(
        puzzle.cards.map((card) => card.href),
      );
    }
  });
});

describe('what the page is sent', () => {
  // 10:30 UTC: the one stretch of the day when three dates are "today" somewhere.
  const now = new Date('2027-03-10T10:30:00Z');
  const sentAt = (iso: string) => dailySealedWindow(new Date(iso)).map((sealed) => sealed.day);

  it('is one sealed day for each calendar day that is today somewhere, by the injected clock', () => {
    expect(sentAt('2027-03-10T10:30:00Z')).toEqual(['2027-03-09', '2027-03-10', '2027-03-11']);
    // Before 10:00 UTC tomorrow has begun nowhere; from 12:00 UTC yesterday is over everywhere.
    expect(sentAt('2027-03-10T00:00:01Z')).toEqual(['2027-03-09', '2027-03-10']);
    expect(sentAt('2027-03-10T09:59:59Z')).toEqual(['2027-03-09', '2027-03-10']);
    expect(sentAt('2027-03-10T10:00:00Z')).toEqual(['2027-03-09', '2027-03-10', '2027-03-11']);
    expect(sentAt('2027-03-10T11:59:59Z')).toEqual(['2027-03-09', '2027-03-10', '2027-03-11']);
    expect(sentAt('2027-03-10T12:00:00Z')).toEqual(['2027-03-10', '2027-03-11']);
    expect(sentAt('2027-12-31T23:30:00Z')).toEqual(['2027-12-31', '2028-01-01']);
    expect(dailySealedWindow(now)).toEqual(dailySealedWindow(new Date('2027-03-10T11:00:00Z')));
  });

  it('holds the calendar day of every timezone at every hour, and no day that has begun nowhere', () => {
    for (let quarter = 0; quarter < 96; quarter += 1) {
      const at = new Date(Date.UTC(2027, 2, 10, 0, quarter * 15, 0));
      // UTC-12 to UTC+14, by the quarter hour: every wall clock on Earth at that instant.
      const wallDays = new Set<string>();
      for (let offset = -12 * 60; offset <= 14 * 60; offset += 15) {
        wallDays.add(new Date(at.getTime() + offset * 60_000).toISOString().slice(0, 10));
      }
      expect(daysLiveAt(at), at.toISOString()).toEqual([...wallDays].sort());
    }
  });

  it('never holds a day before the launch, so no two puzzles are ever #1', () => {
    expect(sentAt(`${DAILY_LAUNCH_DAY}T05:00:00Z`)).toEqual([DAILY_LAUNCH_DAY]);
    expect(sentAt(`${addDays(DAILY_LAUNCH_DAY, -1)}T23:00:00Z`)).toEqual([DAILY_LAUNCH_DAY]);
    expect(sentAt(`${addDays(DAILY_LAUNCH_DAY, -3)}T12:00:00Z`)).toEqual([]);
    expect(dailyPuzzle(addDays(DAILY_LAUNCH_DAY, -1))).toBeUndefined();
    expect(dailyPuzzle(DAILY_LAUNCH_DAY)?.number).toBe(1);
    expect(dailyPuzzle(addDays(DAILY_LAUNCH_DAY, 1))?.number).toBe(2);
  });

  it('opens in the browser as that day’s puzzle', () => {
    for (const sealed of dailySealedWindow(now)) {
      expect(openSealedDay(sealed)).toEqual(toPuzzle(dailyPuzzle(sealed.day)!));
    }
  });

  it('carries no headline, date, era, link or story name of any day it holds', () => {
    // These are the props the page passes to the client component: what Next writes into the
    // served HTML. (e2e/daily-game.spec.ts checks the HTML a real server sends.)
    const sent = JSON.stringify(dailySealedWindow(now));
    for (const { day } of dailySealedWindow(now)) {
      for (const card of dailyPuzzle(day)!.cards) {
        expect(sent).not.toContain(card.title);
        expect(sent).not.toContain(card.slug);
        expect(sent).not.toContain(card.dateLabel);
        expect(sent).not.toContain(card.eraName);
      }
    }
    expect(Object.keys(dailySealedWindow(now)[0]!).sort()).toEqual(['board', 'day']);
  });
});
