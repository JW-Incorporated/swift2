// Long Story Short, the daily game at `/daily` (docs/specs/2026-12-23-daily-game.md): five
// moments from the vault, shuffled; the player puts them in order, earliest first.
//
// This file is the rules, and nothing else: which day it is, which five moments a day gets
// and how a guess is marked. It is dependency-free on purpose. The
// client component imports it, so it must not reach the vault (`daily-game-pool.ts` does that,
// on the server), and no function here reads the clock: the day is always passed in.

export const DAILY_GAME_NAME = 'Long Story Short';
export const DAILY_GAME_PATH = '/daily';
/** Puzzle #1. A constant, never moved: every number already shared counts from it. */
export const DAILY_LAUNCH_DAY = '2026-12-23';
export const DAILY_CARD_COUNT = 5;
export const DAILY_MAX_TRIES = 4;

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** The player's own calendar day, `YYYY-MM-DD`: a new puzzle at their midnight, as a crossword does. */
export function localDayKey(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Whole days since the Unix epoch for a day key. Pure calendar arithmetic, no timezone. */
export function dayNumber(dayKey: string): number {
  const ms = Date.parse(`${dayKey}T00:00:00Z`);
  return Number.isNaN(ms) ? 0 : Math.round(ms / DAY_MS);
}

export function addDays(dayKey: string, days: number): string {
  return new Date((dayNumber(dayKey) + days) * DAY_MS).toISOString().slice(0, 10);
}

export function isDayKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayNumber(value) > 0;
}

/**
 * "#12". Never below 1, for a device whose clock is set before the launch. No day before the
 * launch has a puzzle of its own (`dailyPuzzle` makes none, and the page is never sent one),
 * so #1 is one puzzle only: such a device is given the launch day's.
 */
export function puzzleNumber(dayKey: string): number {
  return Math.max(1, dayNumber(dayKey) - dayNumber(DAILY_LAUNCH_DAY) + 1);
}

/** Milliseconds until the player's next midnight, for the "next puzzle in" line. */
export function msUntilNextLocalDay(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

/** "5h 12m", "12m", "under a minute". */
export function formatCountdown(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${pad(minutes % 60)}m` : `${minutes}m`;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function weekdayName(dayKey: string): string {
  // 1970-01-01 was a Thursday.
  return WEEKDAYS[(((dayNumber(dayKey) + 4) % 7) + 7) % 7] ?? 'Sunday';
}

/**
 * The week ramps like a crossword's: Monday and Tuesday are career landmarks years apart,
 * midweek is anything in the vault, the weekend is five moments from one stretch of her life.
 */
export function difficultyFor(dayKey: string): Difficulty {
  const day = weekdayName(dayKey);
  if (day === 'Monday' || day === 'Tuesday') return 'easy';
  if (day === 'Saturday' || day === 'Sunday') return 'hard';
  return 'medium';
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Landmarks',
  medium: 'Across the eras',
  hard: 'Deep cuts',
};

/** What the picker needs to know about a moment. Built from the vault by `daily-game-pool.ts`. */
export interface PoolMoment {
  slug: string;
  /** `YYYY-MM-DD`. A date the vault only states to the month is that month's first day. */
  date: string;
  /** The vault states the month, not the day. */
  monthOnly?: boolean;
  eraId: string;
  /** A landmark: the vault marks it `defining` or `notable`. */
  landmark: boolean;
}

/** 32-bit FNV-1a. Stable across engines, which `Math.random` and string hashing shortcuts are not. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

interface Rule {
  /** Any two picked moments are at least this far apart, so the order is never a coin toss. */
  minGapDays: number;
  /** At most this many moments from one era. */
  perEra?: number;
  /** Only moments within this many days of the day's first pick, before or after it. */
  withinDaysOfFirst?: number;
  landmarksOnly?: boolean;
}

export const DAILY_RULES: Record<Difficulty, Rule> = {
  easy: { minGapDays: 365, perEra: 1, landmarksOnly: true },
  medium: { minGapDays: 120, perEra: 2 },
  // 540 days is 18 months: every card is within 18 months of the first, so the five can span
  // three years at the very most.
  hard: { minGapDays: 45, withinDaysOfFirst: 540 },
};

/** The rule every day can fall back to if its own cannot find five. */
const LAST_RESORT: Rule = { minGapDays: 45 };

/**
 * Whether the vault's dates say which of two moments came first. They do not when both are on
 * the same day, or when one is only dated to a month and the other falls in that month. Every
 * rule's gap is wider than a month, so this never decides a pick today; it is here so that no
 * later rule can deal a pair nobody could order.
 */
export function orderIsKnown(a: PoolMoment, b: PoolMoment): boolean {
  if (a.date === b.date) return false;
  const sameMonth = a.date.slice(0, 7) === b.date.slice(0, 7);
  return !(sameMonth && (a.monthOnly === true || b.monthOnly === true));
}

function pickWith(ranked: PoolMoment[], rule: Rule): PoolMoment[] {
  const candidates = rule.landmarksOnly ? ranked.filter((m) => m.landmark) : ranked;
  const anchor = candidates[0];
  if (!anchor) return [];
  const anchorDay = dayNumber(anchor.date);
  const picked: PoolMoment[] = [];
  for (const moment of candidates) {
    const day = dayNumber(moment.date);
    if (
      rule.withinDaysOfFirst !== undefined &&
      Math.abs(day - anchorDay) > rule.withinDaysOfFirst
    ) {
      continue;
    }
    if (picked.some((p) => Math.abs(dayNumber(p.date) - day) < rule.minGapDays)) continue;
    if (picked.some((p) => !orderIsKnown(p, moment))) continue;
    if (
      rule.perEra !== undefined &&
      picked.filter((p) => p.eraId === moment.eraId).length >= rule.perEra
    ) {
      continue;
    }
    picked.push(moment);
    if (picked.length === DAILY_CARD_COUNT) break;
  }
  return picked;
}

export interface DailyPick {
  /** The rule the five were really drawn under: the weekday's own, or the one it fell back to. */
  difficulty: Difficulty;
  /** The five slugs, earliest first: the answer. */
  answer: string[];
  /** The order the player first sees. No moment starts where it belongs. */
  start: string[];
}

/** Days are grouped in fortnights, Monday to the second Sunday. No moment is a card twice in one. */
export const DAILY_BLOCK_DAYS = 14;

// Plain code-unit order: the same on every engine, which a locale comparison is not.
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

interface Drawn {
  picked: PoolMoment[];
  difficulty: Difficulty;
}

function pickFor(pool: PoolMoment[], dayKey: string, resting: Set<string>): Drawn | undefined {
  const rank = new Map(pool.map((m) => [m.slug, hash(`${dayKey}|${m.slug}`)]));
  const ranked = pool
    .filter((m) => !resting.has(m.slug))
    .sort((a, b) => (rank.get(a.slug) ?? 0) - (rank.get(b.slug) ?? 0) || byText(a.slug, b.slug));
  const own = difficultyFor(dayKey);
  // The last resort has no theme of its own: it is labelled as the midweek mix it resembles.
  const tries: [Rule, Difficulty][] = [
    [DAILY_RULES[own], own],
    [DAILY_RULES.medium, 'medium'],
    [LAST_RESORT, 'medium'],
  ];
  for (const [rule, difficulty] of tries) {
    const picked = pickWith(ranked, rule);
    if (picked.length === DAILY_CARD_COUNT) return { picked, difficulty };
  }
  return undefined;
}

/** The picks for each day from `from` to `to`, in turn: a moment already drawn sits the rest out. */
function drawRun(
  pool: PoolMoment[],
  from: number,
  to: number,
  resting: Set<string>,
): Drawn | undefined {
  let drawn: Drawn | undefined;
  for (let day = from; day <= to; day += 1) {
    const dayKey = new Date(day * DAY_MS).toISOString().slice(0, 10);
    drawn = pickFor(pool, dayKey, resting) ?? pickFor(pool, dayKey, new Set());
    for (const m of drawn?.picked ?? []) resting.add(m.slug);
  }
  return drawn;
}

/**
 * The day's five moments. Each moment gets a rank from the day and its own slug, and the rule
 * walks the pool in rank order, so a story added to the vault changes a day's puzzle only if it
 * happens to out-rank one of the five: a shuffle of the whole pool would redraw every puzzle
 * with every new story.
 *
 * No moment comes back within a fortnight. Each fortnight is drawn in order, a day skipping
 * what the days before it drew, and odd and even fortnights draw from two fixed halves of the
 * pool, so the one before and the one after cannot share a card. A day therefore depends on at
 * most the thirteen days before it, never on every day since the launch. Undefined when the
 * pool cannot yield five moments under any rule.
 *
 * The no-repeat promise holds for a pool that stays as it is through the fortnight. Each day is
 * drawn from the pool of that day, so a story that joins or leaves mid-fortnight can change
 * what an earlier day is taken to have drawn, and a card can then come back early. The pool
 * rules (`daily-game-pool.ts`) keep that rare: a story joins only a week after it went live.
 */
export function pickDailyMoments(pool: PoolMoment[], dayKey: string): DailyPick | undefined {
  const day = dayNumber(dayKey);
  // 1970-01-05 (day 4) was a Monday.
  const block = Math.floor((day - 4) / DAILY_BLOCK_DAYS);
  const half = pool.filter((m) => hash(m.slug) % 2 === ((block % 2) + 2) % 2);
  const drawn =
    drawRun(half, block * DAILY_BLOCK_DAYS + 4, day, new Set()) ?? pickFor(pool, dayKey, new Set());
  if (!drawn) return undefined;
  const answer = [...drawn.picked]
    .sort((a, b) => byText(a.date, b.date) || byText(a.slug, b.slug))
    .map((m) => m.slug);
  return { difficulty: drawn.difficulty, answer, start: startOrder(answer, dayKey) };
}

/** A seeded shuffle of the answer in which no card sits in its own place. */
export function startOrder(answer: string[], dayKey: string): string[] {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const order = [...answer].sort(
      (a, b) => hash(`${dayKey}|start|${attempt}|${a}`) - hash(`${dayKey}|start|${attempt}|${b}`),
    );
    if (order.every((slug, i) => slug !== answer[i])) return order;
  }
  return [...answer.slice(1), ...answer.slice(0, 1)];
}

/** `hit`: in its place. `near`: one place away. `miss`: further. */
export type Mark = 'hit' | 'near' | 'miss';

/**
 * Marking with the answer in the open: the rule itself. The browser is never given the answer;
 * it marks from per-card checks (`markByChecks` in daily-game-seal.ts), which the tests hold to
 * this function for every order.
 */
export function markGuess(guess: string[], answer: string[]): Mark[] {
  return guess.map((slug, i) => {
    const at = answer.indexOf(slug);
    if (at === i) return 'hit';
    return at >= 0 && Math.abs(at - i) === 1 ? 'near' : 'miss';
  });
}

export function isSolved(marks: Mark[] | undefined): boolean {
  return marks !== undefined && marks.length > 0 && marks.every((mark) => mark === 'hit');
}
