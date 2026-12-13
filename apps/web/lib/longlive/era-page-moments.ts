import { isSubConfirmed, type ContentItem } from '@swift2/experience';

// Which moments an era page leads with (docs/specs/2026-12-12-findable-pages.md
// §5.1). Pure: it takes the era's moments and returns the handful to show.

export interface EraPageMoment {
  /** What `?item=` is given: the seed slug when there is one (it survives a headline edit), else the id. */
  key: string;
  date: string;
  dateLabel: string;
  title: string;
  summary: string;
  /** "Unconfirmed" / "Debunked" for a sub-confirmed moment; a rumour never reads as fact. */
  qualifier?: 'Unconfirmed' | 'Debunked';
}

/** How many moments a page aims for: spare places up to this go to "notable" days. */
export const ERA_PAGE_MOMENTS = 12;
/** The ceiling. Milestone and "defining" days are only thinned above this. */
export const MAX_ERA_PAGE_MOMENTS = 16;
/** On the current era, this many of its newest notable-or-better days always show. */
export const RECENT_ON_CURRENT_ERA = 4;

/**
 * Hand-picked: the story that stands for its day where the rule below would
 * lead with a smaller one. Seed slugs, so a headline edit does not undo a pick.
 */
export const LEADS_ITS_DAY: ReadonlySet<string> = new Set([
  'showgirl-four-million-week', // the biggest album debut ever, over the Hot 100 sweep
  'showgirl-vmas-2026-ceremony', // the most decorated artist in VMAs history, over a video premiere
  '1989-bad-blood-video-vevo-record', // over a red-carpet debut with a boyfriend
]);

/** 0 = timeline milestone or "defining", 1 = "notable", 2 = routine (stays in the experience). */
function momentRank(item: ContentItem): number {
  if (item.milestone || item.significance === 'defining') return 0;
  return item.significance === 'notable' ? 1 : 2;
}

/** Which of two same-day moments stands for the day: a hand-picked one, the timeline milestone, then "defining", then the better-sourced, then the longer. */
function standsForDay(a: ContentItem, b: ContentItem): boolean {
  const weight = (item: ContentItem) =>
    LEADS_ITS_DAY.has(item.slug ?? '') ? -1 : item.milestone ? 0 : momentRank(item) + 1;
  const sources = (item: ContentItem) => item.sources?.length ?? 0;
  const length = (item: ContentItem) => item.body.join('').length;
  return (
    (weight(a) - weight(b) ||
      sources(b) - sources(a) ||
      length(b) - length(a) ||
      a.id.localeCompare(b.id)) < 0
  );
}

const day = (item: ContentItem) => Date.parse(`${item.date}T00:00:00Z`) / 86_400_000;
const byDate = (a: ContentItem, b: ContentItem) => a.date.localeCompare(b.date);

/** Drops the most crowded moment (nearest neighbours closest together) until `max` remain; the ends and `pinned` stay. */
function thin(sorted: ContentItem[], max: number, pinned: Set<ContentItem>): ContentItem[] {
  const kept = [...sorted];
  while (kept.length > max) {
    let drop = -1;
    let tightest = Infinity;
    for (let i = 1; i < kept.length - 1; i++) {
      if (pinned.has(kept[i]!)) continue;
      const span = day(kept[i + 1]!) - day(kept[i - 1]!);
      if (span < tightest) {
        tightest = span;
        drop = i;
      }
    }
    if (drop < 0) break;
    kept.splice(drop, 1);
  }
  return kept.slice(0, max);
}

/** Adds, one at a time, the pool moment farthest in time from everything chosen so far: it fills the widest gap. */
function fill(chosen: ContentItem[], pool: ContentItem[], max: number): ContentItem[] {
  const out = [...chosen];
  const rest = [...pool].sort(byDate);
  while (out.length < max && rest.length > 0) {
    let pick = 0;
    let farthest = -1;
    rest.forEach((candidate, i) => {
      const gap = Math.min(...out.map((c) => Math.abs(day(candidate) - day(c))), Infinity);
      if (gap > farthest) {
        farthest = gap;
        pick = i;
      }
    });
    out.push(...rest.splice(pick, 1));
  }
  return out;
}

/**
 * The moments an era page leads with, oldest first so the page tells the era
 * in order.
 *
 * 1. Only timeline milestones, "defining" and "notable" moments qualify.
 * 2. One moment per calendar day. The vault often holds two or three write-ups
 *    of one day (an album's release and its first-day record); the page shows
 *    the milestone, or the one picked by hand in LEADS_ITS_DAY, and the others
 *    stay one tap away in the experience.
 * 3. Every milestone/"defining" day is shown, so an era's biggest nights are
 *    never cut. When that leaves fewer than twelve, spare places go to the
 *    "notable" days that fill the widest gaps, so the list covers the whole
 *    era. Past sixteen the most crowded days go first; the first and last stay.
 * 4. On the current era the newest few qualifying days are always in, so a
 *    story published this week shows without anyone editing this page.
 */
export function eraPageMoments(
  items: ContentItem[],
  { current = false }: { current?: boolean } = {},
): EraPageMoment[] {
  const days = new Map<string, ContentItem>();
  for (const item of items) {
    if (momentRank(item) > 1) continue;
    const held = days.get(item.date);
    if (!held || standsForDay(item, held)) days.set(item.date, item);
  }
  const timeline = [...days.values()].sort(byDate);

  const pinned = new Set(current ? timeline.slice(-RECENT_ON_CURRENT_ERA) : []);
  // A hand-picked moment may be only "notable", but its day is still one of the biggest.
  const leads = (item: ContentItem) => momentRank(item) === 0 || LEADS_ITS_DAY.has(item.slug ?? '');
  const core = timeline.filter((item) => leads(item) || pinned.has(item));
  const kept = thin(core, MAX_ERA_PAGE_MOMENTS, pinned);
  const chosen = fill(
    kept,
    timeline.filter((item) => !leads(item) && !pinned.has(item)),
    ERA_PAGE_MOMENTS,
  );

  return chosen.sort(byDate).map((item) => {
    const moment: EraPageMoment = {
      key: item.slug ?? item.id,
      date: item.date,
      dateLabel: item.dateLabel,
      title: item.title,
      summary: item.summary,
    };
    if (item.confidence && isSubConfirmed(item.confidence)) {
      moment.qualifier = item.confidence === 'disproven' ? 'Debunked' : 'Unconfirmed';
    }
    return moment;
  });
}
