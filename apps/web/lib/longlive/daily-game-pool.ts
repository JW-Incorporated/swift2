import { ERAS, confidenceLabel, getEra, type ContentItem } from '@swift2/experience';
import { themeStyle } from '@swift2/ui/reader/lib/theme';
import {
  DAILY_CARD_COUNT,
  addDays,
  pickDailyMoments,
  puzzleNumber,
  utcDayKey,
  type PoolMoment,
} from './daily-game';
import type { DailyCard, DailyPuzzle } from './daily-game-state';
import { storyPath } from './findable-paths';
import { isIndexableStory, stories, storyKey } from './story';
import { TRACKS_RAW } from './tracks';

// The vault side of Long Story Short (docs/specs/2026-12-23-daily-game.md): which stories may
// be a card, and the puzzle for a day. Server only: it imports the whole vault, and the page
// hands the client the handful of cards it needs.

/** A story newer than this many days is held back, so a day's pool is settled before the day starts anywhere. */
export const DAILY_SETTLE_DAYS = 7;
const MAX_TITLE = 110;
/** A headline that prints a year answers the question. "1989" is an album, not a clue. */
const NAMES_A_YEAR = /\b(?:199\d|20[0-4]\d)\b/;
const DAY_LABEL = /^[A-Z][a-z]+ \d{1,2}, \d{4}$/;
const MONTH_LABEL = /^[A-Z][a-z]+ \d{4}$/;

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

let works: Set<string> | undefined;
/** Every song and album title the vault's track guide knows, plain-spelled. */
function workTitles(): Set<string> {
  works ??= new Set([
    ...ERAS.map((era) => plain(era.album)),
    ...Object.values(TRACKS_RAW).flatMap((tracks) => tracks.map((track) => plain(track.title))),
  ]);
  return works;
}

const DOUBLE_QUOTED = /["\u201c]([^"\u201d]*)["\u201d]/g;
const SINGLE_OPEN = /(?:^|[\s(\u2014:-])['\u2018]/g;
const SINGLE_CLOSE = /['\u2019](?![A-Za-z])/g;

/** The quoted spans of a headline. Undefined when a quote opens and never closes. */
export function quotedSpans(title: string): string[] | undefined {
  const spans = [...title.matchAll(DOUBLE_QUOTED)].map((match) => match[1] ?? '');
  const rest = title.replace(DOUBLE_QUOTED, ' ');
  if (/["\u201c\u201d]/.test(rest)) return undefined;
  for (const open of rest.matchAll(SINGLE_OPEN)) {
    const from = open.index + open[0].length;
    SINGLE_CLOSE.lastIndex = from;
    const close = SINGLE_CLOSE.exec(rest);
    if (!close) return undefined;
    spans.push(rest.slice(from, close.index));
  }
  return spans;
}

/**
 * No lyrics on a card, ever. A headline may quote a song's own words, and nothing here can tell
 * a quoted line from a quoted remark, so a headline is only used when everything it puts in
 * quotation marks is the title of a song or an album the track guide lists.
 */
export function quotesOnlyTitles(title: string): boolean {
  const spans = quotedSpans(title);
  return spans !== undefined && spans.every((span) => workTitles().has(plain(span)));
}

/**
 * Whether a story may be a card on `dayKey`. Confirmed facts only: a story with a page of its
 * own, a source, and no "unconfirmed" label. Its date must be one the vault states to the day
 * or the month, and it must have been on the site for a week.
 */
export function isDailyCandidate(item: ContentItem, dayKey: string): boolean {
  const settled = addDays(dayKey, -DAILY_SETTLE_DAYS);
  return (
    isIndexableStory(item) &&
    confidenceLabel(item.confidence) === undefined &&
    item.title.length <= MAX_TITLE &&
    !NAMES_A_YEAR.test(item.title) &&
    quotesOnlyTitles(item.title) &&
    (DAY_LABEL.test(item.dateLabel) || MONTH_LABEL.test(item.dateLabel)) &&
    item.date <= settled &&
    (item.publishedOn === undefined || item.publishedOn <= settled)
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
    }));
}

function toCard(item: ContentItem): DailyCard {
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

/** The puzzle for one day, the same for every visitor. Undefined if the vault cannot make one. */
export function dailyPuzzle(
  dayKey: string,
  items: ContentItem[] = stories(),
): DailyPuzzle | undefined {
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

const cache = new Map<string, DailyPuzzle | undefined>();

/**
 * The puzzles a visitor arriving at `now` could need: the page is rendered on the server, which
 * cannot know the visitor's timezone, so it sends yesterday, today, tomorrow and the day after
 * (UTC) and the browser picks its own calendar day. The second future day keeps a tab left open
 * past midnight playable anywhere on Earth.
 */
export function dailyPuzzleWindow(now: Date): DailyPuzzle[] {
  const today = utcDayKey(now);
  return [-1, 0, 1, 2].flatMap((offset) => {
    const day = addDays(today, offset);
    if (!cache.has(day)) {
      if (cache.size > 16) cache.clear();
      cache.set(day, dailyPuzzle(day));
    }
    const puzzle = cache.get(day);
    return puzzle ? [puzzle] : [];
  });
}
