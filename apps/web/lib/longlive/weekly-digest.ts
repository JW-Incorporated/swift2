import { confidenceQualifier } from '@swift2/experience';
import {
  MONTH_NAMES,
  QUOTED,
  dayOfDate,
  dayPageModel,
  type DatedRelease,
  type DayMoment,
  type DayRef,
} from './on-this-day';
import { topMoments } from './on-this-day-meta';
import { clampOnWord } from './share-target';
import { stories, storyKey } from './story';

// The weekly email, as data (docs/specs/2026-12-24-audience.md §4). One issue
// covers a Monday-to-Sunday week (UTC): what the vault holds for each of the
// seven dates, in any year, plus what went live on the site in the seven days
// before. A pure function of the baked vault and the date it is given: no
// database, no network, no model call, so the same week always reads the same.
// The page (`/newsletter`), the issue feed (`/newsletter/issue`) and the email
// body (`weekly-digest-email.ts`) all read this one model.

export { NEWSLETTER_NAME, NEWSLETTER_PATH } from './newsletter';

const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Moments listed under one date; the rest are on the date's own page. */
export const PER_DAY = 3;
/** Stories listed under "New in the vault". */
export const MAX_FRESH = 5;
/** An issue with fewer moments than this is not sent: a thin email teaches people to stop opening. */
export const MIN_ISSUE_MOMENTS = 3;
const MAX_SUBJECT = 78;

export interface DigestMoment {
  /** The story's slug: its page is `/story/<key>`. */
  key: string;
  title: string;
  year: number;
  /** Whole years between the moment and this week's date. 0 for a moment from this year. */
  yearsAgo: number;
  eraId: string;
  eraName: string;
  /** Absent when the stored summary quotes anything (`QUOTED`). */
  summary?: string;
  significance?: DayMoment['significance'];
}

export interface DigestDay {
  day: DayRef;
  /** The date in the issue's own year: YYYY-MM-DD. */
  date: string;
  weekday: string;
  moments: DigestMoment[];
  /** Moments on the date page that are not listed here. */
  more: number;
  nights: number;
  releases: Pick<DatedRelease, 'title' | 'kind' | 'date'>[];
}

export interface DigestFresh {
  key: string;
  title: string;
  /** When it happened, as the vault labels it. */
  dateLabel: string;
}

export interface WeeklyDigest {
  /** The issue's name: the ISO date of its Monday. */
  week: string;
  /** "December 28 to January 3". */
  range: string;
  /** Dates of the week that hold something, Monday first. */
  days: DigestDay[];
  /** The one moment the issue opens on. */
  lead?: DigestMoment & { weekday: string; day: DayRef };
  fresh: DigestFresh[];
  /** Fresh stories beyond the ones listed. */
  freshMore: number;
  /** Printable moments across the week. */
  momentCount: number;
  subject: string;
  /** False for a week too thin to send (`MIN_ISSUE_MOMENTS`). */
  sendable: boolean;
}

/** The Monday (UTC midnight) of the week an instant falls in. */
export function weekStart(date: Date): Date {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return new Date(midnight - sinceMonday * DAY_MS);
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The Monday a `YYYY-MM-DD` names, or undefined when it is not a real Monday. */
export function parseWeek(week: unknown): Date | undefined {
  if (typeof week !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return undefined;
  const date = new Date(`${week}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || isoDay(date) !== week) return undefined;
  return weekStart(date).getTime() === date.getTime() ? date : undefined;
}

/**
 * What an email may print. The site's date pages show a sub-confirmed moment with its chip and a
 * quoted headline as it stands; an email has no chip and is a new place for the words, so it
 * carries confirmed moments only and never a headline that quotes anything (it may be a lyric).
 */
const printable = (moment: Pick<DayMoment, 'title' | 'qualifier'>) =>
  !moment.qualifier && !QUOTED.test(moment.title);

const WEIGHT = { defining: 2, notable: 1 } as const;
const weight = (m: DigestMoment) => (m.significance ? WEIGHT[m.significance] : 0);
/** A round number of years reads as an anniversary: 5, 10, 15, 20. */
const round = (m: DigestMoment) => (m.yearsAgo > 0 && m.yearsAgo % 5 === 0 ? 1 : 0);

function digestDay(date: Date): DigestDay {
  const day = dayOfDate(date);
  const model = dayPageModel(day);
  const year = date.getUTCFullYear();
  const all = topMoments(model, model.momentCount).filter(printable);
  const moments = all.slice(0, PER_DAY).map<DigestMoment>((moment) => ({
    key: moment.key,
    title: moment.title,
    year: moment.year,
    yearsAgo: year - moment.year,
    eraId: moment.era.id,
    eraName: moment.era.name,
    summary: moment.summary,
    significance: moment.significance,
  }));
  return {
    day,
    date: isoDay(date),
    weekday: WEEKDAYS[date.getUTCDay()],
    moments,
    more: model.momentCount - moments.length,
    nights: model.nightCount,
    releases: model.years.flatMap((row) => row.releases).map(({ title, kind, date: on }) => ({ title, kind, date: on })),
  };
}

function freshStories(monday: Date): DigestFresh[] {
  const from = isoDay(new Date(monday.getTime() - 7 * DAY_MS));
  const until = isoDay(monday);
  return stories()
    .filter((item) => item.publishedOn !== undefined && item.publishedOn >= from && item.publishedOn < until)
    .filter((item) => printable({ title: item.title, qualifier: confidenceQualifier(item.confidence) }))
    .sort((a, b) => (b.publishedOn as string).localeCompare(a.publishedOn as string) || storyKey(a).localeCompare(storyKey(b)))
    .map((item) => ({ key: storyKey(item), title: item.title, dateLabel: item.dateLabel }));
}

const rangeLabel = (monday: Date, sunday: Date) => {
  const from = `${MONTH_NAMES[monday.getUTCMonth()]} ${monday.getUTCDate()}`;
  const sameMonth = monday.getUTCMonth() === sunday.getUTCMonth();
  const to = sameMonth ? `${sunday.getUTCDate()}` : `${MONTH_NAMES[sunday.getUTCMonth()]} ${sunday.getUTCDate()}`;
  return `${from} to ${to}`;
};

/** "10 years ago", "1 year ago", or "This year" for a moment from the issue's own year. */
export function yearsAgoLabel(yearsAgo: number): string {
  if (yearsAgo <= 0) return 'This year';
  return `${yearsAgo} ${yearsAgo === 1 ? 'year' : 'years'} ago`;
}

function subjectFor(range: string, lead: WeeklyDigest['lead']): string {
  const plain = `This week in Taylor Swift history: ${range}`;
  if (!lead || lead.yearsAgo <= 0) return plain;
  const hooked = `${yearsAgoLabel(lead.yearsAgo)} this week: ${lead.title}`;
  // A cut headline is a worse subject than the plain one.
  return clampOnWord(hooked, MAX_SUBJECT) === hooked ? hooked : plain;
}

/** The issue for the week `date` falls in. */
export function weeklyDigest(date: Date): WeeklyDigest {
  const monday = weekStart(date);
  const dates = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * DAY_MS));
  const all = dates.map(digestDay);
  const days = all.filter((day) => day.moments.length + day.nights + day.releases.length > 0);
  const lead = all
    .flatMap((day) => day.moments.map((moment) => ({ ...moment, weekday: day.weekday, day: day.day })))
    .sort(
      (a, b) =>
        weight(b) - weight(a) || round(b) - round(a) || b.year - a.year || a.key.localeCompare(b.key),
    )[0];
  const fresh = freshStories(monday);
  const range = rangeLabel(monday, dates[6]);
  const momentCount = all.reduce((n, day) => n + day.moments.length, 0);
  return {
    week: isoDay(monday),
    range,
    days,
    lead,
    fresh: fresh.slice(0, MAX_FRESH),
    freshMore: Math.max(0, fresh.length - MAX_FRESH),
    momentCount,
    subject: subjectFor(range, lead),
    sendable: momentCount >= MIN_ISSUE_MOMENTS,
  };
}
