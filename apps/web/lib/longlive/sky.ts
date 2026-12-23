import {
  CLUE_PAIRS,
  EGG_LINKS,
  EGG_NODES,
  ERAS,
  THREADS,
  confidenceQualifier,
  tracksForEra,
  type CluePoint,
  type ContentItem,
} from '@swift2/experience';
import { getContentItem } from './content';
import { threadPath } from './findable-paths';
import {
  alongEra,
  armPoint,
  dayNumber,
  eraAnchors,
  eraShares,
  seededAcross,
  type Anchor,
} from './sky-layout';
import {
  isDayLabel,
  type SkyClue,
  type SkyData,
  type SkyEgg,
  type SkyEra,
  type SkyPoint,
  type SkyStar,
  type SkyThread,
} from './sky-data';
import { quietTitle, titleKey, withoutQuotes } from './sky-words';
import { coverOf, stories, storyKey } from './story';
import { allVideoRecordsForEra } from './videos';
import './vault-wiring';

// The Sky's model (docs/specs/2026-12-23-the-sky.md): every story with a page as a star on one
// spiral arm, and what the vault already says joins them. Built once from baked data; nothing
// here is sourced, written or guessed. `sky-layout.ts` holds the geometry.

/**
 * A clue's end names the story nearest it only when one is this close, in days. An egg never
 * does: it has a year, not a date, so "nearest" would be a guess. Nor is a story named whose own
 * day the vault does not know.
 */
const NEAR_DAYS = 45;

const byDate = (a: ContentItem, b: ContentItem) =>
  a.date.localeCompare(b.date) || storyKey(a).localeCompare(storyKey(b));

/** 0 = a timeline milestone or a "defining" story, 1 = "notable", 2 = the rest: the same ranks an era page leads by. */
function magnitude(item: ContentItem): 0 | 1 | 2 {
  if (item.milestone || item.significance === 'defining') return 0;
  return item.significance === 'notable' ? 1 : 2;
}

interface Stretch {
  /** Where the era's stretch of the arm starts and how much of the arm it is. */
  from: number;
  share: number;
  anchors: Anchor[];
  /** The era's stories whose day the vault knows, as star indices with their day numbers, oldest first. */
  days: { star: number; day: number }[];
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A video of one song is named after it. */
const SONG_VIDEOS: ReadonlySet<string> = new Set(['music_video', 'lyric_video', 'visualizer']);

/**
 * The names a quotation mark may stand around on the sky: the albums, the track guide's songs,
 * and the songs the vault's videos are of (which adds the singles and soundtrack songs that are
 * on no album). All of it is data the site already ships; none is a list kept by hand.
 */
export function knownTitles(): ReadonlySet<string> {
  const known = new Set<string>();
  for (const era of ERAS) {
    for (const name of [era.name, era.shortName, era.album]) if (name) known.add(titleKey(name));
    for (const track of tracksForEra(era.id)) known.add(titleKey(track.title));
    for (const video of allVideoRecordsForEra(era.id)) {
      for (const song of video.relatedSongs) known.add(titleKey(song));
      if (video.kind && SONG_VIDEOS.has(video.kind)) known.add(titleKey(video.title));
    }
  }
  known.delete('');
  return known;
}

/** Builds the sky from the vault. Exported for the tests; everything else reads `skyData()`. */
export function buildSky(): SkyData {
  const known = knownTitles();
  const quiet = (text: string) => withoutQuotes(text, known);
  const perEra = ERAS.map((era) =>
    stories()
      .filter((item) => item.eraId === era.id)
      .sort(byDate),
  );
  const spans = ERAS.map((era, i) => {
    const days = perEra[i]!.map((item) => dayNumber(item.date));
    const start = dayNumber(era.start);
    // The current era's end date is a placeholder in the future: its arm ends at its newest story.
    const end = era.isCurrent ? (days[days.length - 1] ?? start) : dayNumber(era.end);
    return { days, start, end };
  });
  const shares = eraShares(
    spans.map((span) => ({ count: span.days.length, days: span.end - span.start })),
  );

  const stars: SkyStar[] = [];
  const index = new Map<string, number>();
  const stretches: Stretch[] = [];
  const eras: SkyEra[] = [];
  let from = 0;

  ERAS.forEach((era, e) => {
    const share = shares[e]!;
    const span = spans[e]!;
    const anchors = eraAnchors(span.days, span.start, span.end);
    const stretch: Stretch = { from, share, anchors, days: [] };
    perEra[e]!.forEach((item, i) => {
      const key = storyKey(item);
      const m = magnitude(item);
      // The brightest stars keep to the middle of the arm, so the arm has a spine.
      const point = armPoint(
        from + anchors[i + 1]![1] * share,
        seededAcross(key) * (m === 0 ? 0.6 : 1),
      );
      const qualifier = confidenceQualifier(item.confidence);
      const dayKnown = isDayLabel(item.dateLabel);
      if (dayKnown) stretch.days.push({ star: stars.length, day: span.days[i]! });
      index.set(key, stars.length);
      stars.push({
        x: round(point.x),
        y: round(point.y),
        e,
        m,
        k: key,
        t: quietTitle(item.title, known, `A story from ${item.dateLabel}`),
        d: item.date,
        l: item.dateLabel,
        ...(dayKnown ? {} : { r: 1 as const }),
        g: item.tags.map(quiet),
        n: item.sources?.length ?? 0,
        ...(qualifier ? { q: qualifier } : {}),
      });
    });
    const glow: number[] = [];
    const blobs = Math.max(3, Math.ceil(share * 70));
    for (let b = 0; b <= blobs; b++) {
      const p = armPoint(from + (share * b) / blobs);
      glow.push(Math.round(p.x), Math.round(p.y), Math.round(p.halfWidth * 1.35));
    }
    const centre = armPoint(from + share / 2);
    eras.push({
      id: era.id,
      name: era.name,
      short: era.shortName,
      years: era.yearLabel,
      color: era.theme.accent,
      count: perEra[e]!.length,
      cx: Math.round(centre.x),
      cy: Math.round(centre.y),
      glow,
    });
    stretches.push(stretch);
    from += share;
  });

  /**
   * A place on the arm for something that is not a story: a clue's end, an egg. The arm is time,
   * so it sits where its date falls, which is not always inside the era it is filed under (the
   * first "Lover" clues paid off months before the album); `e` is still the era it is filed under.
   */
  const place = (
    name: string,
    eraId: string,
    iso: string,
    when: string,
    dated = true,
  ): SkyPoint => {
    const e = Math.max(
      0,
      ERAS.findIndex((era) => era.id === eraId),
    );
    const day = dayNumber(iso);
    let at = 0;
    spans.forEach((span, i) => {
      if (span.start <= day) at = i;
    });
    const stretch = stretches[at]!;
    const point = armPoint(
      stretch.from + alongEra(stretch.anchors, day) * stretch.share,
      seededAcross(name),
    );
    let near: number | undefined;
    let gap = NEAR_DAYS + 1;
    for (const entry of dated ? stretch.days : []) {
      if (Math.abs(entry.day - day) < gap) {
        gap = Math.abs(entry.day - day);
        near = entry.star;
      }
    }
    return {
      x: round(point.x),
      y: round(point.y),
      e,
      when,
      ...(near === undefined ? {} : { near }),
    };
  };

  const links: number[] = [];
  const seen = new Set<string>();
  for (const item of stories()) {
    const a = index.get(storyKey(item))!;
    for (const related of item.relatedIds ?? []) {
      const [kind, id] = [
        related.slice(0, related.indexOf(':')),
        related.slice(related.indexOf(':') + 1),
      ];
      const other = kind === 'moment' ? getContentItem(id) : undefined;
      const b = other ? index.get(storyKey(coverOf(other) ?? other)) : undefined;
      if (b === undefined || b === a) continue;
      const pair = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seen.has(pair)) continue;
      seen.add(pair);
      links.push(Math.min(a, b), Math.max(a, b));
    }
  }

  const threads: SkyThread[] = THREADS.map((thread) => ({
    id: thread.id,
    title: quiet(thread.title),
    kicker: quiet(thread.kicker),
    href: threadPath(thread.id),
    stars: stories()
      .filter((item) => item.threadIds?.includes(thread.id))
      .map((item) => index.get(storyKey(item))!)
      .sort((a, b) => a - b),
  })).filter((thread) => thread.stars.length >= 2);

  // What happened at each end (`what`) and her own words there (`line`) are left behind: the
  // vault tells both with quotations, and The Decode is where they are read.
  const end = (id: string, p: CluePoint) => place(id, p.eraId, p.date, p.dateLabel);
  const clues: SkyClue[] = CLUE_PAIRS.map((pair) => ({
    id: pair.id,
    title: quietTitle(pair.title, known, `A clue from ${pair.plant.dateLabel}`),
    plant: end(`${pair.id}:plant`, pair.plant),
    payoff: end(`${pair.id}:payoff`, pair.payoff),
    connection: quiet(pair.connection),
    confirmed: pair.confirmed,
    days: dayNumber(pair.payoff.date) - dayNumber(pair.plant.date),
  }));

  // An egg is dated by its year and its era alone, so it sits in the middle of the part of that
  // year its era covers (mid-year when the era does not reach into that year at all).
  const eggDay = (eraId: string, year: number): string => {
    const era = ERAS.find((candidate) => candidate.id === eraId);
    const from = Math.max(dayNumber(`${year}-01-01`), era ? dayNumber(era.start) : -Infinity);
    const to = Math.min(dayNumber(`${year}-12-31`), era ? dayNumber(era.end) : Infinity);
    const day = from <= to ? Math.round((from + to) / 2) : dayNumber(`${year}-07-01`);
    return new Date(day * 86_400_000).toISOString().slice(0, 10);
  };
  // An egg's `detail` is left behind for the same reason as a clue's `what`.
  const eggs: SkyEgg[] = EGG_NODES.map((node) => ({
    ...place(node.id, node.eraId, eggDay(node.eraId, node.year), String(node.year), false),
    id: node.id,
    label: quietTitle(node.label, known, `An Easter egg from ${node.year}`),
    kind: node.kind,
    confirmed: node.confirmed === true,
  }));
  const eggIndex = new Map(EGG_NODES.map((node, i) => [node.id, i]));
  const eggLinks = EGG_LINKS.flatMap((link) => {
    const a = eggIndex.get(link.from);
    const b = eggIndex.get(link.to);
    return a === undefined || b === undefined ? [] : [{ a, b, label: quiet(link.label) }];
  });

  return { eras, stars, links, threads, clues, eggs, eggLinks };
}

let built: SkyData | undefined;

/** The whole sky. Built on first use and kept: the vault does not change inside a build. */
export function skyData(): SkyData {
  built ??= buildSky();
  return built;
}
