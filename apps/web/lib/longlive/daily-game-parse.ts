import { DAILY_CARD_COUNT, DAILY_MAX_TRIES, isDayKey } from './daily-game';
import type {
  BoardCard,
  DailyPuzzle,
  DailySave,
  DailyStats,
  DayProgress,
  RevealCard,
} from './daily-game-state';

// Reading Long Story Short's data back in (docs/specs/2026-12-23-daily-game.md): what
// localStorage holds, and what comes out of a sealed value. Both are text a player's device
// can have altered, so nothing here throws and nothing is restored that was not checked: a
// link is only ever a story page on this site, a colour only ever a plain CSS value.

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const SLUG = /^[a-z0-9][a-z0-9-]*$/i;
/** A sealed reveal is a few kilobytes. Anything far larger is not ours. */
const MAX_SEALED = 40_000;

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

function parseBoardCard(value: unknown): BoardCard | undefined {
  if (!isRecord(value)) return undefined;
  const { slug, title, tag } = value;
  if (!isText(slug) || !SLUG.test(slug) || !isText(title) || !isText(tag)) return undefined;
  return { slug, title, tag };
}

/** A puzzle from a sealed day or from storage. Undefined unless every part of it is sound. */
export function parsePuzzle(value: unknown): DailyPuzzle | undefined {
  if (!isRecord(value)) return undefined;
  const { day, number, difficulty, cards, seed, checks, reveal } = value;
  if (!isDayKey(day) || !isCount(number) || !Array.isArray(cards)) return undefined;
  if (difficulty !== 'easy' && difficulty !== 'medium' && difficulty !== 'hard') return undefined;
  const parsed = cards.flatMap((card) => parseBoardCard(card) ?? []);
  if (parsed.length !== DAILY_CARD_COUNT || cards.length !== DAILY_CARD_COUNT) return undefined;
  if (new Set(parsed.map((card) => card.slug)).size !== DAILY_CARD_COUNT) return undefined;
  if (!isText(seed) || !isRecord(checks)) return undefined;
  if (!isText(reveal) || reveal.length > MAX_SEALED) return undefined;
  const safeChecks: Record<string, number> = {};
  for (const { slug } of parsed) {
    const check = checks[slug];
    if (!isCount(check) || check > 0xffffffff) return undefined;
    safeChecks[slug] = check;
  }
  return { day, number, difficulty, cards: parsed, seed, checks: safeChecks, reveal };
}

function parseRevealCard(value: unknown, slug: string): RevealCard | undefined {
  if (!isRecord(value) || !isRecord(value.theme)) return undefined;
  const { dateLabel, eraName, href, theme } = value;
  if (value.slug !== slug || !isText(dateLabel) || !isText(eraName)) return undefined;
  // The link is rendered as an href: only this card's own story page is ever restored.
  if (href !== `/story/${slug}`) return undefined;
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
  return { slug, dateLabel, eraName, href, theme: safeTheme };
}

/** The opened reveal: one card per slug of `answer`, in that order, or undefined. */
export function parseReveal(value: unknown, answer: string[]): RevealCard[] | undefined {
  if (!Array.isArray(value) || value.length !== answer.length) return undefined;
  const cards = answer.flatMap((slug, i) => parseRevealCard(value[i], slug) ?? []);
  return cards.length === answer.length ? cards : undefined;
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
  if (!isRecord(value)) return undefined;
  const puzzle = parsePuzzle(value.puzzle);
  if (!puzzle) return undefined;
  const slugs = new Set(puzzle.cards.map((card) => card.slug));
  const { order, guesses } = value;
  if (!isOrder(order, slugs) || !Array.isArray(guesses)) return undefined;
  if (guesses.length > DAILY_MAX_TRIES || !guesses.every((guess) => isOrder(guess, slugs))) {
    return undefined;
  }
  return { puzzle, order, guesses };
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
