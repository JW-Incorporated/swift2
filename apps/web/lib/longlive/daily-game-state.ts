import {
  DAILY_CARD_COUNT,
  DAILY_MAX_TRIES,
  dayNumber,
  isDayKey,
  isSolved,
  markGuess,
  type Difficulty,
  type Mark,
} from './daily-game';

// What a player's device remembers of Long Story Short (docs/specs/2026-12-23-daily-game.md):
// today's board and tries, and the running record. One localStorage key, never sent anywhere.
// Pure functions over plain data: the component owns the storage and the clock.

export const DAILY_STORAGE_KEY = 'longlive.daily.v1';

/** One moment as a card. The date, era and link are only shown once the day is over. */
export interface DailyCard {
  slug: string;
  title: string;
  /** "Music", "Fashion": the moment's first tag, shown while playing. */
  tag: string;
  dateLabel: string;
  eraName: string;
  /** The story's own page. */
  href: string;
  /** The era's theme as CSS custom properties: the revealed card wears its era's colours. */
  theme: Record<string, string>;
}

export interface DailyPuzzle {
  day: string;
  number: number;
  difficulty: Difficulty;
  /** Earliest first: the answer. */
  cards: DailyCard[];
  /** The slugs in the order the player first sees. */
  start: string[];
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

export function emptyStats(): DailyStats {
  return {
    played: 0,
    wins: 0,
    dist: Array.from({ length: DAILY_MAX_TRIES }, () => 0),
    streak: 0,
    best: 0,
    lastDay: null,
  };
}

const answerOf = (puzzle: DailyPuzzle) => puzzle.cards.map((card) => card.slug);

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
  const answer = answerOf(progress.puzzle);
  const rows = progress.guesses.map((guess) => markGuess(guess, answer));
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

/** Today's progress: what the device already holds for this day, else a fresh board. */
export function openDay(save: DailySave, puzzle: DailyPuzzle): DailySave {
  if (save.progress?.puzzle.day === puzzle.day) return save;
  return { ...save, progress: { puzzle, order: [...puzzle.start], guesses: [] } };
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
 * counts days finished in a row (win or lose), so one hard Sunday does not end it.
 */
export function submitTry(save: DailySave): DailySave {
  const progress = save.progress;
  if (!progress || dayStatus(progress).done || alreadyTried(progress)) return save;
  const next: DayProgress = { ...progress, guesses: [...progress.guesses, [...progress.order]] };
  const status = dayStatus(next);
  if (!status.done) return { ...save, progress: next };
  const day = next.puzzle.day;
  const { stats } = save;
  if (stats.lastDay === day) return { ...save, progress: next };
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

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseCard(value: unknown): DailyCard | undefined {
  if (!isRecord(value) || !isRecord(value.theme)) return undefined;
  const { slug, title, tag, dateLabel, eraName, href, theme } = value;
  if (![slug, title, tag, dateLabel, eraName].every(isText)) return undefined;
  // The link is rendered as an href: only a path on this site is ever restored.
  if (typeof href !== 'string' || !/^\/story\/[a-z0-9-]+$/i.test(href)) return undefined;
  const safeTheme: Record<string, string> = {};
  for (const [name, colour] of Object.entries(theme)) {
    if (
      /^--era-[a-z0-9-]+$/.test(name) &&
      typeof colour === 'string' &&
      !/[;{}<>]|url\(/i.test(colour)
    ) {
      safeTheme[name] = colour;
    }
  }
  return {
    slug: slug as string,
    title: title as string,
    tag: tag as string,
    dateLabel: dateLabel as string,
    eraName: eraName as string,
    href,
    theme: safeTheme,
  };
}

function isOrder(value: unknown, slugs: Set<string>): value is string[] {
  return (
    Array.isArray(value) &&
    value.length === slugs.size &&
    new Set(value).size === slugs.size &&
    value.every((slug) => typeof slug === 'string' && slugs.has(slug))
  );
}

function parseProgress(value: unknown): DayProgress | undefined {
  if (!isRecord(value) || !isRecord(value.puzzle)) return undefined;
  const { day, number, difficulty, cards, start } = value.puzzle;
  if (!isDayKey(day) || !isCount(number) || !Array.isArray(cards)) return undefined;
  if (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard') return undefined;
  const parsed = cards.map(parseCard);
  if (parsed.length !== DAILY_CARD_COUNT || parsed.some((card) => !card)) return undefined;
  const slugs = new Set(parsed.map((card) => (card as DailyCard).slug));
  if (slugs.size !== DAILY_CARD_COUNT) return undefined;
  const { order, guesses } = value;
  if (!isOrder(start, slugs) || !isOrder(order, slugs) || !Array.isArray(guesses)) return undefined;
  if (guesses.length > DAILY_MAX_TRIES || !guesses.every((guess) => isOrder(guess, slugs))) {
    return undefined;
  }
  return {
    puzzle: { day, number, difficulty, cards: parsed as DailyCard[], start },
    order,
    guesses,
  };
}

function parseStats(value: unknown): DailyStats {
  if (!isRecord(value)) return emptyStats();
  const { played, wins, dist, streak, best, lastDay } = value;
  const ok =
    [played, wins, streak, best].every(isCount) &&
    Array.isArray(dist) &&
    dist.length === DAILY_MAX_TRIES &&
    dist.every(isCount) &&
    (lastDay === null || isDayKey(lastDay));
  if (!ok) return emptyStats();
  return { played, wins, dist, streak, best, lastDay } as DailyStats;
}

/** Read what storage holds. Never throws: anything unreadable is an empty record. */
export function parseSave(raw: string | null | undefined): DailySave {
  if (!raw) return { v: 1, stats: emptyStats() };
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.v !== 1) return { v: 1, stats: emptyStats() };
    const progress = parseProgress(value.progress);
    return { v: 1, ...(progress ? { progress } : {}), stats: parseStats(value.stats) };
  } catch {
    return { v: 1, stats: emptyStats() };
  }
}
