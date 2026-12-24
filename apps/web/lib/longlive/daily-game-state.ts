import { DAILY_MAX_TRIES, dayNumber, isSolved, type Difficulty, type Mark } from './daily-game';
import { parsePuzzle, parseReveal } from './daily-game-parse';
export { emptyStats, parseSave } from './daily-game-parse';
import {
  answerFromChecks,
  boardKey,
  makeChecks,
  markByChecks,
  revealKey,
  seal,
  unseal,
} from './daily-game-seal';

// What a player's device remembers of Long Story Short (docs/specs/2026-12-23-daily-game.md):
// today's board and tries, and the running record. One localStorage key, never sent anywhere.
// Pure functions over plain data: the component owns the storage and the clock.

export const DAILY_STORAGE_KEY = 'longlive.daily.v1';

/** One moment as the player sees it while playing: a headline and its first tag, no date. */
export interface BoardCard {
  slug: string;
  title: string;
  /** "Music", "Fashion": the moment's first tag. */
  tag: string;
}

/** What is shown of a moment once the day is over. */
export interface RevealCard {
  slug: string;
  dateLabel: string;
  eraName: string;
  /** The story's own page. */
  href: string;
  /** The era's theme as CSS custom properties: the revealed card wears its era's colours. */
  theme: Record<string, string>;
}

/**
 * A day's puzzle as the browser holds it. It does not say the order: `checks` can mark a try
 * and `reveal` opens with the true order as its key (`daily-game-seal.ts`).
 */
export interface DailyPuzzle {
  day: string;
  number: number;
  difficulty: Difficulty;
  /** The five cards in the order the player first sees. */
  cards: BoardCard[];
  seed: string;
  /** For each card, the hash of the card in its true place. */
  checks: Record<string, number>;
  /** The five `RevealCard`s, earliest first, sealed. */
  reveal: string;
}

/** One moment with everything the game ever shows of it. Server side only: see `toPuzzle`. */
export type AnswerCard = BoardCard & RevealCard;

/** A day's puzzle with its answer in the open. It never leaves the server: `toPuzzle` hides it. */
export interface DailyAnswer {
  day: string;
  number: number;
  /** The rule the five were really drawn under (`DailyPick.difficulty`). */
  difficulty: Difficulty;
  /** Earliest first: the answer. */
  cards: AnswerCard[];
  /** The slugs in the order the player first sees. */
  start: string[];
}

/**
 * The puzzle as a browser may hold it: the cards in their shuffled order with no date, a check
 * per card to mark a try with, and the dates, eras and links sealed with the true order as the
 * key (`daily-game-seal.ts`). Nothing in it reads as the answer.
 */
export function toPuzzle(answer: DailyAnswer): DailyPuzzle {
  const order = answer.cards.map((card) => card.slug);
  const bySlug = new Map(answer.cards.map((card) => [card.slug, card]));
  const reveal: RevealCard[] = answer.cards.map(({ slug, dateLabel, eraName, href, theme }) => ({
    slug,
    dateLabel,
    eraName,
    href,
    theme,
  }));
  return {
    day: answer.day,
    number: answer.number,
    difficulty: answer.difficulty,
    cards: answer.start.flatMap((slug) => {
      const card = bySlug.get(slug);
      return card ? [{ slug, title: card.title, tag: card.tag }] : [];
    }),
    ...makeChecks(answer.day, order),
    reveal: seal(reveal, revealKey(answer.day, order)),
  };
}

/** A day's puzzle as the server sends it: sealed whole, so the page source shows no headline. */
export interface SealedDay {
  day: string;
  board: string;
}

export function sealDay(puzzle: DailyPuzzle): SealedDay {
  return { day: puzzle.day, board: seal(puzzle, boardKey(puzzle.day)) };
}

/** Open a day the server sent. Undefined if it is damaged or is not the day it says it is. */
export function openSealedDay(sealed: SealedDay): DailyPuzzle | undefined {
  const puzzle = parsePuzzle(unseal(sealed.board, boardKey(sealed.day)));
  return puzzle?.day === sealed.day ? puzzle : undefined;
}

/** The puzzle for `today`, else the nearest day the server sent (a device whose clock is far off). */
export function puzzleFor(days: SealedDay[], today: string): DailyPuzzle | undefined {
  const distance = (day: SealedDay) => Math.abs(dayNumber(day.day) - dayNumber(today));
  const nearest = [...days].sort((a, b) => distance(a) - distance(b))[0];
  return nearest ? openSealedDay(nearest) : undefined;
}

export interface DayProgress {
  /**
   * The puzzle as this device first saw it. Kept so a deploy that changes the vault in the
   * middle of a day cannot change the board under a player who has already started.
   */
  puzzle: DailyPuzzle;
  /** The board now, top (earliest) to bottom. */
  order: string[];
  /** Every submitted order. */
  guesses: string[][];
}

export interface DailyStats {
  played: number;
  wins: number;
  /** Wins by number of tries: `dist[0]` is first-try solves. */
  dist: number[];
  /** Days finished in a row, win or lose, as of `lastDay`. */
  streak: number;
  best: number;
  lastDay: string | null;
}

export interface DailySave {
  v: 1;
  progress?: DayProgress;
  stats: DailyStats;
}

export interface DayStatus {
  rows: Mark[][];
  solved: boolean;
  /** Solved, or out of tries. */
  done: boolean;
  /** Tries used when solved, else null. */
  tries: number | null;
  triesLeft: number;
  /** Board positions the last try put right. They stay where they are. */
  locked: boolean[];
}

export function dayStatus(progress: DayProgress): DayStatus {
  const { checks, seed } = progress.puzzle;
  const rows = progress.guesses.map((guess) => markByChecks(guess, checks, seed));
  const solved = isSolved(rows.at(-1));
  const last = rows.at(-1);
  return {
    rows,
    solved,
    done: solved || rows.length >= DAILY_MAX_TRIES,
    tries: solved ? rows.length : null,
    triesLeft: Math.max(0, DAILY_MAX_TRIES - rows.length),
    locked: progress.order.map((_, i) => last?.[i] === 'hit'),
  };
}

/**
 * Open a day: what the device already holds for it, else a fresh board. Days only go forward.
 * A day at or before the one the device holds, or at or before the last one it finished, is
 * not opened (a traveller who crosses the date line westward keeps the later day's board).
 */
export function openDay(save: DailySave, puzzle: DailyPuzzle): DailySave {
  const held = save.progress?.puzzle.day;
  if (held !== undefined && puzzle.day <= held) return save;
  if (save.stats.lastDay !== null && puzzle.day <= save.stats.lastDay) return save;
  const order = puzzle.cards.map((card) => card.slug);
  return { ...save, progress: { puzzle, order, guesses: [] } };
}

/**
 * The true order with dates, eras and links, once the day is over; undefined before then. The
 * key is the order itself: the player's last try if they solved it, else worked out from the
 * checks.
 */
export function revealOf(progress: DayProgress): RevealCard[] | undefined {
  const status = dayStatus(progress);
  if (!status.done) return undefined;
  const { puzzle } = progress;
  const slugs = puzzle.cards.map((card) => card.slug);
  const answer = status.solved
    ? progress.guesses.at(-1)
    : answerFromChecks(slugs, puzzle.checks, puzzle.seed);
  if (!answer) return undefined;
  return parseReveal(unseal(puzzle.reveal, revealKey(puzzle.day, answer)), answer);
}

/** Swap two board positions. A locked position, a finished day and a bad index change nothing. */
export function swapCards(progress: DayProgress, a: number, b: number): DayProgress {
  const status = dayStatus(progress);
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < progress.order.length;
  if (status.done || a === b || !inRange(a) || !inRange(b)) return progress;
  if (status.locked[a] || status.locked[b]) return progress;
  const order = [...progress.order];
  [order[a], order[b]] = [order[b] as string, order[a] as string];
  return { ...progress, order };
}

/** True when the board is an order the player has already tried: submitting it would waste a try. */
export function alreadyTried(progress: DayProgress): boolean {
  const board = progress.order.join('|');
  return progress.guesses.some((guess) => guess.join('|') === board);
}

/**
 * Submit the board as a try. When that ends the day, the record is updated once: the streak
 * counts days finished in a row (win or lose), so one hard Sunday does not end it. The record
 * only moves forward: a day at or before the last finished one never changes it.
 */
export function submitTry(save: DailySave): DailySave {
  const progress = save.progress;
  if (!progress || dayStatus(progress).done || alreadyTried(progress)) return save;
  const next: DayProgress = { ...progress, guesses: [...progress.guesses, [...progress.order]] };
  const status = dayStatus(next);
  if (!status.done) return { ...save, progress: next };
  const day = next.puzzle.day;
  const { stats } = save;
  if (stats.lastDay !== null && day <= stats.lastDay) return { ...save, progress: next };
  const consecutive = stats.lastDay !== null && dayNumber(day) - dayNumber(stats.lastDay) === 1;
  const streak = consecutive ? stats.streak + 1 : 1;
  const dist = [...stats.dist];
  if (status.tries !== null) dist[status.tries - 1] = (dist[status.tries - 1] ?? 0) + 1;
  return {
    ...save,
    progress: next,
    stats: {
      played: stats.played + 1,
      wins: stats.wins + (status.solved ? 1 : 0),
      dist,
      streak,
      best: Math.max(stats.best, streak),
      lastDay: day,
    },
  };
}

/** The streak as of `today`: alive if the last finished day is today or yesterday, else 0. */
export function currentStreak(stats: DailyStats, today: string): number {
  if (stats.lastDay === null) return 0;
  const gap = dayNumber(today) - dayNumber(stats.lastDay);
  return gap === 0 || gap === 1 ? stats.streak : 0;
}
