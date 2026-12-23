// What `/sky/data` sends and the canvas reads (docs/specs/2026-12-23-the-sky.md), plus the few
// pure helpers both sides use. Dependency-free on purpose: the canvas chunk imports this file, and
// must not pull the vault (`sky.ts`) into the browser.

import { SKY_PATH } from './findable-paths';

export { SKY_PATH };
export const SKY_DATA_PATH = `${SKY_PATH}/data`;

/** One story. Stars are listed oldest first, so a star's index is its place in time. */
export interface SkyStar {
  x: number;
  y: number;
  /** Index into `SkyData.eras`. */
  e: number;
  /** 0 = a milestone or a "defining" story, 1 = "notable", 2 = the rest. */
  m: 0 | 1 | 2;
  /** The story's slug: its page is `/story/<k>`. */
  k: string;
  /** Headline. */
  t: string;
  /** `YYYY-MM-DD`: where the star sits in time. Not for printing: see `l` and `r`. */
  d: string;
  /** The date as the vault words it ("November 15, 2014", "Spring 2007"): the only date printed. */
  l: string;
  /** 1 when the vault knows the month or the season but not the day, so the day in `d` is a placeholder. */
  r?: 1;
  /** What kind of story it is: its tags, as the vault files it ("Music", "Tour"). */
  g: string[];
  /** How many sources its page cites. */
  n: number;
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story: printed wherever `t` is. */
  q?: string;
}

export interface SkyEra {
  id: string;
  name: string;
  short: string;
  years: string;
  /** The era's accent, `#rrggbb`. */
  color: string;
  count: number;
  /** The centre of the era's stretch of the arm: where its name is drawn and where "fly to this era" lands. */
  cx: number;
  cy: number;
  /** The era's glow: circles along its stretch of the arm, as flat `x, y, radius` triples. */
  glow: number[];
}

/** A thread's stories as a constellation. */
export interface SkyThread {
  id: string;
  title: string;
  kicker: string;
  /** Where the thread itself opens. */
  href: string;
  /** Star indices, oldest first. */
  stars: number[];
}

/** One end of a clue pair, or one Clue Web egg. */
export interface SkyPoint {
  x: number;
  y: number;
  e: number;
  /** "March 2018", or the year for an egg. */
  when: string;
  /** The story nearest in time, when one is close: a star index. */
  near?: number;
}

/**
 * A clue and its payoff (The Decode). What happened at each end stays in The Decode: the vault
 * tells it with quotations, and no quotation is sent to the sky (`sky-words.ts`).
 */
export interface SkyClue {
  id: string;
  title: string;
  plant: SkyPoint;
  payoff: SkyPoint;
  connection: string;
  confirmed: boolean;
  /** Days from the plant to the payoff. */
  days: number;
}

export interface SkyEgg extends SkyPoint {
  id: string;
  label: string;
  kind: 'clue' | 'payoff';
  confirmed: boolean;
}

export interface SkyData {
  eras: SkyEra[];
  stars: SkyStar[];
  /** Related stories, as flat pairs of star indices; each pair once. */
  links: number[];
  threads: SkyThread[];
  clues: SkyClue[];
  eggs: SkyEgg[];
  /** Clue Web links between eggs: indices into `eggs`, and what joins them. */
  eggLinks: { a: number; b: number; label: string }[];
}

/** What the canvas is showing over the stars. */
export type SkyLayer =
  | { kind: 'none' }
  | { kind: 'strings' }
  | { kind: 'thread'; id: string }
  | { kind: 'decode' }
  | { kind: 'eggs' }
  | { kind: 'day'; month: number; day: number };

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]; // prettier-ignore
export const MONTH_NAMES: readonly string[] = MONTHS;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const DAY_LABEL = new RegExp(`^(?:${MONTHS.join('|')}) \\d{1,2}, \\d{4}$`);

/** True for "November 15, 2014": a date label that names its day. "Spring 2007" and "August 2016" do not. */
export function isDayLabel(label: string): boolean {
  return DAY_LABEL.test(label);
}

/** "March 14". */
export function dayName(month: number, day: number): string {
  return `${MONTHS[month - 1]} ${day}`;
}

export function isRealDay(month: number, day: number): boolean {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= DAYS_IN_MONTH[month - 1]!
  );
}

/** Day of a leap year, 0 to 365, so the 29th of February has a place and every year lines up. */
function dayOfYear(month: number, day: number): number {
  let n = day - 1;
  for (let m = 0; m < month - 1; m++) n += DAYS_IN_MONTH[m]!;
  return n;
}

export interface DayStars {
  /** Star indices, oldest first. */
  stars: number[];
  /** How many days either side of the day were taken in: 0 when the day itself had enough. */
  window: number;
}

/** A day's constellation needs this many stars before it stops widening. */
export const DAY_MIN_STARS = 3;
/** And never looks further than this many days either side. */
export const DAY_MAX_WINDOW = 3;

/**
 * The stories that happened on a day of the year, in any year. With fewer than DAY_MIN_STARS on
 * the day itself, the days either side are taken in, one at a time, up to DAY_MAX_WINDOW. A story
 * the vault dates to a month or a season (`r`) happened on no known day, so it is never found.
 */
export function starsOnDay(
  stars: readonly Pick<SkyStar, 'd' | 'r'>[],
  month: number,
  day: number,
): DayStars {
  if (!isRealDay(month, day)) return { stars: [], window: 0 };
  const target = dayOfYear(month, day);
  const gaps = stars.map((star) => {
    if (star.r) return Infinity;
    const gap = Math.abs(
      dayOfYear(Number(star.d.slice(5, 7)), Number(star.d.slice(8, 10))) - target,
    );
    return Math.min(gap, 366 - gap);
  });
  for (let window = 0; ; window++) {
    const found = gaps.flatMap((gap, i) => (gap <= window ? [i] : []));
    if (found.length >= DAY_MIN_STARS || window === DAY_MAX_WINDOW) return { stars: found, window };
  }
}

/**
 * The line under a star's headline: "Music · Tour · 3 sources". The story's own summary is not
 * carried to the sky, because a summary may quote a lyric and this page prints none.
 */
export function starFacts(star: Pick<SkyStar, 'g' | 'n'>): string {
  return [
    ...star.g,
    ...(star.n > 0 ? [`${star.n} ${star.n === 1 ? 'source' : 'sources'}`] : []),
  ].join(' · ');
}

/** "1 year 1 month", "5 months", "12 days": how long a clue waited for its payoff. */
export function waitLabel(days: number): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (days < 60) return plural(Math.max(0, days), 'day');
  const months = Math.round(days / 30.44);
  if (months < 12) return plural(months, 'month');
  const years = Math.floor(months / 12);
  return months % 12
    ? `${plural(years, 'year')} ${plural(months % 12, 'month')}`
    : plural(years, 'year');
}

/** "within 2 days of", or "on" when the day itself had enough stories. */
export function dayReach(window: number): string {
  return window === 0 ? 'on' : `within ${window} ${window === 1 ? 'day' : 'days'} of`;
}

/** The view a link carries after `#`: `star=<slug>`, `era=<id>`, `thread=<id>`, `day=MM-DD`, `layer=decode`. */
export interface SkyHash {
  star?: string;
  era?: string;
  layer?: SkyLayer;
}

export function parseSkyHash(hash: string): SkyHash {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const out: SkyHash = {};
  const star = params.get('star');
  if (star) out.star = star;
  const era = params.get('era');
  if (era) out.era = era;
  const thread = params.get('thread');
  const day = /^(\d{2})-(\d{2})$/.exec(params.get('day') ?? '');
  const layer = params.get('layer');
  if (thread) out.layer = { kind: 'thread', id: thread };
  else if (day && isRealDay(Number(day[1]), Number(day[2])))
    out.layer = { kind: 'day', month: Number(day[1]), day: Number(day[2]) };
  else if (layer === 'decode' || layer === 'eggs' || layer === 'strings')
    out.layer = { kind: layer };
  return out;
}

/** A star is a closer view than an era, so with both only the star is written. */
export function skyHash(layer: SkyLayer, star?: string, era?: string): string {
  const params = new URLSearchParams();
  if (layer.kind === 'thread') params.set('thread', layer.id);
  else if (layer.kind === 'day')
    params.set(
      'day',
      `${String(layer.month).padStart(2, '0')}-${String(layer.day).padStart(2, '0')}`,
    );
  else if (layer.kind !== 'none') params.set('layer', layer.kind);
  if (star) params.set('star', star);
  else if (era) params.set('era', era);
  const text = params.toString();
  return text ? `#${text}` : '';
}
