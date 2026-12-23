import { confidenceLabel, getEra, type ContentItem } from '@swift2/experience';
import { themeStyle } from '@swift2/ui/reader/lib/theme';
import {
  DAILY_CARD_COUNT,
  DAILY_LAUNCH_DAY,
  addDays,
  hash,
  pickDailyMoments,
  puzzleNumber,
  utcDayKey,
  type PoolMoment,
} from './daily-game';
import { DAILY_BASELINE } from './daily-game-baseline';
import { quotesOnlyTitles } from './daily-game-quotes';
import {
  sealDay,
  toPuzzle,
  type AnswerCard,
  type DailyAnswer,
  type SealedDay,
} from './daily-game-state';
import { storyPath } from './findable-paths';
import { isIndexableStory, stories, storyKey } from './story';

export { quotedSpans, quotesOnlyTitles } from './daily-game-quotes';

// The vault side of Long Story Short (docs/specs/2026-12-23-daily-game.md): which stories may
// be a card, and the puzzle for a day. Server only: it imports the whole vault, and the page
// hands the client the sealed days that are "today" somewhere.

/**
 * A story is held back until it has been live this many days, so a day's pool is settled
 * before the day starts anywhere on Earth.
 */
export const DAILY_SETTLE_DAYS = 7;
const MAX_TITLE = 110;
/** A headline that prints a year answers the question. "1989" is an album, not a clue. */
const NAMES_A_YEAR = /\b(?:199\d|20[0-4]\d)\b/;
const MONTH =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
/** "October 30, 2012". */
const DAY_LABEL = new RegExp('^' + MONTH + ' \\d{1,2}, \\d{4}$');
/** "October 2012". A named month only: "Fall 2025" and "Late 2014" cannot be put in order. */
const MONTH_LABEL = new RegExp('^' + MONTH + ' \\d{4}$');

/** How exactly the vault dates a story, from its label. Undefined for a season or a bare year. */
export function datePrecision(dateLabel: string): 'day' | 'month' | undefined {
  if (DAY_LABEL.test(dateLabel)) return 'day';
  return MONTH_LABEL.test(dateLabel) ? 'month' : undefined;
}

const baseline = new Set(DAILY_BASELINE);

/**
 * Whether a story was in the vault at the launch (`DAILY_BASELINE`). The list holds the name
 * each story had then: its slug, or its id if it had no slug. A slug is permanent, but an id
 * follows the headline, so a story is also looked up by its id and by the old names the story
 * ledger kept for it (`aliases`). A story renamed with no alias left behind drops out of the
 * list, and out of the game, until it is given a publish day.
 */
export function wasThereAtLaunch(item: ContentItem): boolean {
  return [storyKey(item), item.id, ...(item.aliases ?? [])].some((name) =>
    baseline.has(hash(name)),
  );
}

/**
 * Whether a story has been on the site for a week on `dayKey`. Its publish day (`publishedOn`)
 * says so. A story with no publish day counts only if it was already in the vault when the
 * game launched (`wasThereAtLaunch`): one added later without the stamp stays out until it has
 * one, so nothing can join the pool on the day it appears.
 */
export function isSettled(item: ContentItem, dayKey: string): boolean {
  const settled = addDays(dayKey, -DAILY_SETTLE_DAYS);
  if (item.date > settled) return false;
  if (item.publishedOn !== undefined) return item.publishedOn <= settled;
  return wasThereAtLaunch(item);
}

/**
 * Whether a story may be a card on `dayKey`. Confirmed facts only: a story with a page of its
 * own, a source, and no "unconfirmed" label. Its date must be one the vault states to the day
 * or to a named month, and it must have been on the site for a week (`isSettled`).
 */
export function isDailyCandidate(item: ContentItem, dayKey: string): boolean {
  return (
    isIndexableStory(item) &&
    confidenceLabel(item.confidence) === undefined &&
    item.title.length <= MAX_TITLE &&
    !NAMES_A_YEAR.test(item.title) &&
    quotesOnlyTitles(item.title) &&
    datePrecision(item.dateLabel) !== undefined &&
    isSettled(item, dayKey)
  );
}

export function dailyPool(dayKey: string, items: ContentItem[] = stories()): PoolMoment[] {
  return items
    .filter((item) => isDailyCandidate(item, dayKey))
    .map((item) => ({
      slug: storyKey(item),
      date: item.date,
      eraId: item.eraId,
      landmark: item.significance !== undefined,
      monthOnly: datePrecision(item.dateLabel) === 'month',
    }));
}

function toCard(item: ContentItem): AnswerCard {
  const era = getEra(item.eraId);
  // The colours, not the typeface: an era's font is a file the page has not loaded, and the
  // reveal must not need the network (the game plays offline once it is open).
  const { '--era-font': _font, ...theme } = themeStyle(era.theme) as Record<string, string>;
  return {
    slug: storyKey(item),
    title: item.title,
    tag: item.tags[0] ?? 'Lore',
    dateLabel: item.dateLabel,
    eraName: era.name,
    href: storyPath(storyKey(item)),
    theme,
  };
}

/**
 * The puzzle for one day, the same for every visitor. Undefined if the vault cannot make one,
 * and for any day before the launch: there is no puzzle before #1.
 */
export function dailyPuzzle(
  dayKey: string,
  items: ContentItem[] = stories(),
): DailyAnswer | undefined {
  if (dayKey < DAILY_LAUNCH_DAY) return undefined;
  const pick = pickDailyMoments(dailyPool(dayKey, items), dayKey);
  if (!pick) return undefined;
  const bySlug = new Map(items.map((item) => [storyKey(item), item]));
  const cards = pick.answer.flatMap((slug) => {
    const item = bySlug.get(slug);
    return item ? [toCard(item)] : [];
  });
  if (cards.length !== DAILY_CARD_COUNT) return undefined;
  return {
    day: dayKey,
    number: puzzleNumber(dayKey),
    difficulty: pick.difficulty,
    cards,
    start: pick.start,
  };
}

const cache = new Map<string, SealedDay | undefined>();

/**
 * The calendar days that are "today" somewhere on Earth at `now`, by UTC date. Timezones run
 * from UTC-12 to UTC+14, so tomorrow's date has begun somewhere from 10:00 UTC, and yesterday's
 * is over everywhere from 12:00 UTC. Never a day before the launch.
 */
export function daysLiveAt(now: Date): string[] {
  const today = utcDayKey(now);
  const hour = now.getUTCHours();
  return [
    ...(hour < 12 ? [addDays(today, -1)] : []),
    today,
    ...(hour >= 10 ? [addDays(today, 1)] : []),
  ].filter((day) => day >= DAILY_LAUNCH_DAY);
}

/**
 * What the page sends: one sealed puzzle for each day that is "today" somewhere at `now`
 * (`daysLiveAt`), two or three of them. The server cannot know the visitor's timezone, so the
 * browser opens the one for its own day. A day is never sent before it has begun somewhere, so
 * its headlines cannot be read early; a tab left open past a midnight it was not sent the day
 * for asks the player to reload.
 */
export function dailySealedWindow(now: Date): SealedDay[] {
  return daysLiveAt(now).flatMap((day) => {
    if (!cache.has(day)) {
      if (cache.size > 16) cache.clear();
      const answer = dailyPuzzle(day);
      cache.set(day, answer ? sealDay(toPuzzle(answer)) : undefined);
    }
    const sealed = cache.get(day);
    return sealed ? [sealed] : [];
  });
}
