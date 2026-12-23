// URL shapes and the calendar for the On This Day pages
// (docs/specs/2026-12-23-on-this-day.md). Dependency-free on purpose: the two
// client islands use these and must not pull the page models in
// `on-this-day.ts` (vault content, the tour ledger) into a bundle.

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/** Days in each month of a leap year: February 29 is a date people are born on. */
export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export const ON_THIS_DAY_PATH = '/on-this-day';

/** One date of the year, with no year. */
export interface DayRef {
  /** 1-12. */
  month: number;
  /** 1-31. */
  day: number;
  /** The page's permanent name: "december-13". */
  slug: string;
  /** "December 13". */
  label: string;
}

export function isRealDay(month: number, day: number): boolean {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= DAYS_IN_MONTH[month - 1]
  );
}

/** The date's `DayRef`, or undefined when no such date exists (February 30, month 13). */
export function dayRef(month: number, day: number): DayRef | undefined {
  if (!isRealDay(month, day)) return undefined;
  const name = MONTH_NAMES[month - 1];
  return { month, day, slug: `${name.toLowerCase()}-${day}`, label: `${name} ${day}` };
}

/** All 366 dates, January 1 first. */
export const ALL_DAYS: DayRef[] = DAYS_IN_MONTH.flatMap((count, m) =>
  Array.from({ length: count }, (_, d) => dayRef(m + 1, d + 1) as DayRef),
);

const BY_SLUG = new Map(ALL_DAYS.map((day) => [day.slug, day]));

/** Strict lookup: "december-13" only. "December-13", "december-013" and "dec-13" are not pages. */
export function findDay(slug: string): DayRef | undefined {
  return BY_SLUG.get(slug);
}

export function onThisDayPath(slug: string): string {
  return `${ON_THIS_DAY_PATH}/${slug}`;
}

/** The date `offset` days along the 366-day year, wrapping at both ends. */
export function shiftDay(day: DayRef, offset: number): DayRef {
  const index = ALL_DAYS.findIndex((other) => other.slug === day.slug);
  return ALL_DAYS[(((index + offset) % ALL_DAYS.length) + ALL_DAYS.length) % ALL_DAYS.length];
}

/** The UTC calendar date of an instant, as a `DayRef`. */
export function dayOfDate(date: Date): DayRef {
  return dayRef(date.getUTCMonth() + 1, date.getUTCDate()) as DayRef;
}


/** The date the birthday form asked for: it submits `?month=&day=` when JavaScript is off. */
export function pickedDay(month: unknown, day: unknown): DayRef | undefined {
  if (typeof month !== 'string' || typeof day !== 'string') return undefined;
  if (!/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day)) return undefined;
  return dayRef(Number(month), Number(day));
}

/**
 * The date a moment happened on, when it is dated to the day. A moment known only to the month
 * sorts on the 1st and is labelled "August 2019"; a period moment carries a label such as
 * "Spring 2007". Neither happened "on" a date, so neither is ever placed on one.
 */
export function momentDay(item: { date: string; dateLabel: string }): DayRef | undefined {
  const [year, month, day] = item.date.split('-').map(Number);
  const exact = item.dateLabel === `${MONTH_NAMES[month - 1]} ${day}, ${year}`;
  return exact ? dayRef(month, day) : undefined;
}
