import {
  CURRENT_ERA_ID,
  ERAS,
  confidenceQualifier,
  getEra,
  type ConfidenceQualifier,
  type ContentItem,
  type Era,
} from '@swift2/experience';
import {
  DATED_RELEASES,
  TOUR_NIGHTS,
  type DatedRelease,
  type TourNight,
} from './on-this-day-ledger.generated';
import {
  ALL_DAYS,
  MONTH_NAMES,
  ON_THIS_DAY_PATH,
  dayRef,
  momentDay,
  onThisDayPath,
  shiftDay,
  type DayRef,
} from './on-this-day-paths';
import { stories, storyKey } from './story';

// On This Day (docs/specs/2026-12-23-on-this-day.md): the vault filed by
// calendar date. The routes, the sitemap, the preview card and the tests all
// read from here. Baked data only: no database, no network, no model call.

export * from './on-this-day-paths';
export type { DatedRelease, TourNight } from './on-this-day-ledger.generated';

export interface DayMoment {
  /** The story's slug: its page is `/story/<key>`. */
  key: string;
  year: number;
  era: Era;
  title: string;
  /**
   * The story's summary, or undefined when it quotes anything. A date page never prints a quoted
   * line (it may be a lyric, and these pages put no lyric on a new address): the story page has it.
   */
  summary?: string;
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story. */
  qualifier?: ConfidenceQualifier;
  significance?: ContentItem['significance'];
}

/** Everything the vault holds for one date in one year. */
export interface DayYear {
  year: number;
  releases: DatedRelease[];
  moments: DayMoment[];
  nights: TourNight[];
}

export interface DayCount {
  day: DayRef;
  /** Moments, tour nights and releases together. */
  entries: number;
}

export interface DayPageModel {
  day: DayRef;
  /** Oldest year first. Empty when the vault holds nothing for the date. */
  years: DayYear[];
  momentCount: number;
  nightCount: number;
  releaseCount: number;
  entryCount: number;
  firstYear?: number;
  lastYear?: number;
  /** The era the page is themed in: the one with the most moments on this date. */
  theme: Era;
  previous: DayRef;
  next: DayRef;
  /** For a date with nothing: the closest dates on each side that hold something. */
  nearest: { before?: DayCount; after?: DayCount };
  indexable: boolean;
}

interface DayBucket {
  moments: DayMoment[];
  nights: TourNight[];
  releases: DatedRelease[];
}

const slugOfIso = (iso: string): string | undefined => {
  const [, month, day] = iso.split('-').map(Number);
  return dayRef(month, day)?.slug;
};
const yearOfIso = (iso: string): number => Number(iso.slice(0, 4));

function buildIndex(): Map<string, DayBucket> {
  const index = new Map<string, DayBucket>(
    ALL_DAYS.map((day) => [day.slug, { moments: [], nights: [], releases: [] }]),
  );
  const bucket = (iso: string) => {
    const slug = slugOfIso(iso);
    return slug ? index.get(slug) : undefined;
  };
  for (const item of stories()) {
    const day = momentDay(item);
    if (!day) continue;
    index.get(day.slug)?.moments.push({
      key: storyKey(item),
      year: yearOfIso(item.date),
      era: getEra(item.eraId),
      title: item.title,
      summary: QUOTED.test(item.summary) ? undefined : item.summary,
      qualifier: confidenceQualifier(item.confidence),
      significance: item.significance,
    });
  }
  for (const night of TOUR_NIGHTS) bucket(night.date)?.nights.push(night);
  for (const release of DATED_RELEASES) bucket(release.date)?.releases.push(release);
  return index;
}

/** Any quotation mark, straight or curly, double or a single one that opens a quote. */
export const QUOTED = /["“”«»]|(^|[\s(—–-])['‘]\S/;

const INDEX = buildIndex();
const entriesOf = (b: DayBucket) => b.moments.length + b.nights.length + b.releases.length;
const WEIGHT = { defining: 2, notable: 1 } as const;
const weight = (m: DayMoment) => (m.significance ? WEIGHT[m.significance] : 0);

/**
 * A date page is indexed from this many vault stories up. Tour nights and
 * releases are on the page but do not count: a page that is one ledger row
 * and nothing to read is thin, however many rows it has.
 */
export const MIN_INDEXABLE_STORIES = 2;

export function dayCount(day: DayRef): DayCount {
  return { day, entries: entriesOf(INDEX.get(day.slug) as DayBucket) };
}

function nearestWith(day: DayRef, step: 1 | -1): DayCount | undefined {
  for (let offset = 1; offset < ALL_DAYS.length; offset += 1) {
    const found = dayCount(shiftDay(day, step * offset));
    if (found.entries > 0) return found;
  }
  return undefined;
}

function themeEra(bucket: DayBucket): Era {
  const tally = new Map<string, number>();
  for (const moment of bucket.moments) tally.set(moment.era.id, (tally.get(moment.era.id) ?? 0) + 1);
  // Most moments wins; a tie goes to the later era (ERAS is in career order).
  let best: Era | undefined;
  for (const era of ERAS) {
    if ((tally.get(era.id) ?? 0) >= (best ? (tally.get(best.id) ?? 0) : 1)) best = era;
  }
  if (best) return best;
  const fallback = bucket.releases[0]?.eraId ?? bucket.nights[0]?.eraId ?? CURRENT_ERA_ID;
  return getEra(fallback);
}

export function dayPageModel(day: DayRef): DayPageModel {
  const bucket = INDEX.get(day.slug) as DayBucket;
  const byYear = new Map<number, DayYear>();
  const yearOf = (year: number): DayYear => {
    let row = byYear.get(year);
    if (!row) byYear.set(year, (row = { year, releases: [], moments: [], nights: [] }));
    return row;
  };
  for (const moment of bucket.moments) yearOf(moment.year).moments.push(moment);
  for (const night of bucket.nights) yearOf(yearOfIso(night.date)).nights.push(night);
  for (const release of bucket.releases) yearOf(yearOfIso(release.date)).releases.push(release);
  const years = [...byYear.values()].sort((a, b) => a.year - b.year);
  for (const row of years) {
    row.moments.sort((a, b) => weight(b) - weight(a) || a.key.localeCompare(b.key));
  }
  const entryCount = entriesOf(bucket);
  return {
    day,
    years,
    momentCount: bucket.moments.length,
    nightCount: bucket.nights.length,
    releaseCount: bucket.releases.length,
    entryCount,
    firstYear: years[0]?.year,
    lastYear: years[years.length - 1]?.year,
    theme: themeEra(bucket),
    previous: shiftDay(day, -1),
    next: shiftDay(day, 1),
    nearest: entryCount > 0 ? {} : { before: nearestWith(day, -1), after: nearestWith(day, 1) },
    indexable: bucket.moments.length >= MIN_INDEXABLE_STORIES,
  };
}

export interface HubMonth {
  name: string;
  days: DayCount[];
}

export interface HubModel {
  today: DayPageModel;
  months: HubMonth[];
  totals: { moments: number; nights: number; releases: number; daysWithEntries: number };
}

export function hubModel(today: DayRef): HubModel {
  const counts = ALL_DAYS.map(dayCount);
  const buckets = [...INDEX.values()];
  return {
    today: dayPageModel(today),
    months: MONTH_NAMES.map((name, m) => ({
      name,
      days: counts.filter((count) => count.day.month === m + 1),
    })),
    totals: {
      moments: buckets.reduce((n, b) => n + b.moments.length, 0),
      nights: buckets.reduce((n, b) => n + b.nights.length, 0),
      releases: buckets.reduce((n, b) => n + b.releases.length, 0),
      daysWithEntries: counts.filter((count) => count.entries > 0).length,
    },
  };
}

/** Every indexable On This Day path: the hub, then each date page above the floor, in calendar order. */
export function onThisDayIndexablePaths(): string[] {
  return [
    ON_THIS_DAY_PATH,
    ...ALL_DAYS.filter((day) => dayPageModel(day).indexable).map((day) => onThisDayPath(day.slug)),
  ];
}
