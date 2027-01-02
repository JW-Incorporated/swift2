import {
  ERAS,
  confidenceQualifier,
  type ConfidenceQualifier,
  type Era,
  type TrackNote,
} from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { contentForEra } from './content';
import { DAILY_GAME_PATH } from './daily-game';
import { eraPageMoments, type EraPageMoment } from './era-page-moments';
import {
  BLANK_SPACES_PATH,
  SKY_PATH,
  SONGS_PATH,
  eraPath,
  eraPhrase,
  storyPath,
} from './findable-paths';
import { onThisDayIndexablePaths } from './on-this-day';
import { clampOnWord, resolveShareTarget } from './share-target';
import { indexableSongPaths } from './song';
import {
  coverOf,
  isIndexableStory,
  newestPublishedOn,
  stories,
  storiesForEra,
  storyKey,
} from './story';
import { tracksForEra } from './tracks';
import './vault-wiring';

// Findable pages (docs/specs/2026-12-12-findable-pages.md): the one module
// that knows which server-rendered, indexable URLs exist and what each one is
// called. The route, the sitemap and the uniqueness tests all read from here,
// so a page cannot be listed without existing or exist without being listed.

export {
  BLANK_SPACES_PATH,
  SKY_PATH,
  SONGS_PATH,
  eraExperiencePath,
  eraPath,
  eraPhrase,
  storyExperiencePath,
  skyEraPath,
  skyStarPath,
  skyThreadPath,
  songExperiencePath,
  songPath,
  storyPath,
  threadPath,
} from './findable-paths';
export { eraPageMoments, type EraPageMoment } from './era-page-moments';

/** Strict lookup: `getEra` falls back to the current era, which would turn a typo into a page. */
export function findEra(eraId: string): Era | undefined {
  return ERAS.find((era) => era.id === eraId);
}

/** "a" or "an" before a count read aloud: an 8-, 11- or 18-song guide, an 80-moment era. */
export function indefiniteArticle(count: number): 'a' | 'an' {
  return /^(8\d*|1[18](\d{3})*)$/.test(String(count)) ? 'an' : 'a';
}

export interface EraPageMeta {
  title: string;
  description: string;
  /** Site-relative canonical path. */
  path: string;
  ogImage: { url: string; alt: string };
}

const MAX_DESCRIPTION = 155;

export function eraPageMeta(era: Era): EraPageMeta {
  const share = resolveShareTarget({ era: era.id });
  // What the page holds, in the words its own hero uses, before the era's tagline: a result
  // that says what a click gets wins more of them than a mood line (docs/decisions.md 2026-12-18).
  const moments = contentForEra(era.id).length;
  const tracks = tracksForEra(era.id).length;
  const holds = [
    `${moments} sourced ${moments === 1 ? 'moment' : 'moments'}`,
    ...(tracks > 0 ? [`${indefiniteArticle(tracks)} ${tracks}-song track guide`] : []),
  ].join(' and ');
  return {
    title: `Taylor Swift’s ${eraPhrase(era)} (${era.yearLabel}) — Long Live`,
    description: clampOnWord(
      `Taylor Swift’s ${eraPhrase(era)}, ${era.yearLabel}: ${holds}, fan-made. ${era.tagline} ${era.intro}`,
      MAX_DESCRIPTION,
    ),
    path: eraPath(era.id),
    ogImage: {
      url: `/api/og?era=${encodeURIComponent(era.id)}`,
      alt: share?.imageAlt ?? `Long Live card: ${era.name}`,
    },
  };
}

export interface EraPageModel {
  era: Era;
  /** 1-based position in career order. */
  position: number;
  total: number;
  previous?: Era;
  next?: Era;
  momentCount: number;
  tracks: TrackNote[];
  /** Album track numbers below the highest one that have no guide row (an alternate take, say). */
  trackGaps: number[];
  moments: EraPageMoment[];
  /** Every story of the era that has its own page, oldest first. */
  stories: EraPageStory[];
}

export interface EraPageStory {
  /** The story's slug: its page is `/story/<key>`. */
  key: string;
  date: string;
  dateLabel: string;
  title: string;
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story. */
  qualifier?: ConfidenceQualifier;
}

function trackGaps(tracks: TrackNote[]): number[] {
  const numbers = new Set(tracks.map((track) => track.trackNumber));
  const highest = Math.max(0, ...tracks.map((track) => track.trackNumber ?? 0));
  return Array.from({ length: highest }, (_, i) => i + 1).filter((n) => !numbers.has(n));
}

export function eraPageModel(era: Era): EraPageModel {
  const index = ERAS.findIndex((e) => e.id === era.id);
  const items = contentForEra(era.id);
  const tracks = tracksForEra(era.id);
  return {
    era,
    position: index + 1,
    total: ERAS.length,
    previous: ERAS[index - 1],
    next: ERAS[index + 1],
    momentCount: items.length,
    tracks,
    trackGaps: trackGaps(tracks),
    // A moment another story covers has no page of its own, so it is never the one shown (§4.4).
    moments: eraPageMoments(
      items.filter((item) => !coverOf(item)),
      { current: era.isCurrent },
    ),
    stories: storiesForEra(era.id).map((item) => ({
      key: storyKey(item),
      date: item.date,
      dateLabel: item.dateLabel,
      title: item.title,
      qualifier: confidenceQualifier(item.confidence),
    })),
  };
}

export interface FindableEntry {
  path: string;
  /** YYYY-MM-DD, only where it is true: the day a story went live (§6.4). */
  lastModified?: string;
}

/**
 * Every indexable page this module owns, in sitemap order: the eras, the
 * Blank Spaces timeline, the Sky, On This Day (its hub and each date page above its
 * floor, docs/specs/2026-12-23-on-this-day.md §6), the daily game, the song list and each song page above its floor
 * (docs/specs/2026-12-24-growth.md §6), then every story above the §4.1 floor. An era carries
 * the newest day one of its stories went live; a story with no `publishedOn`,
 * the timeline and the song pages carry no date.
 */
export function findableEntries(): FindableEntry[] {
  return [
    ...ERAS.map((era) => ({ path: eraPath(era.id), lastModified: newestPublishedOn(era.id) })),
    { path: BLANK_SPACES_PATH },
    { path: SKY_PATH },
    ...onThisDayIndexablePaths().map((path) => ({ path })),
    { path: DAILY_GAME_PATH },
    { path: SONGS_PATH },
    ...indexableSongPaths().map((path) => ({ path })),
    ...stories()
      .filter(isIndexableStory)
      .map((item) => ({ path: storyPath(storyKey(item)), lastModified: item.publishedOn })),
  ];
}

/** Every indexable path this module owns, in sitemap order. */
export function findablePaths(): string[] {
  return findableEntries().map((entry) => entry.path);
}

/** schema.org data for an era page: the page itself, its breadcrumb trail and the album it is about. */
export function eraPageJsonLd(model: EraPageModel, meta: EraPageMeta): Record<string, unknown> {
  const { era } = model;
  const url = `${CANONICAL_ORIGIN}${meta.path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': url,
        url,
        name: meta.title,
        description: meta.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` },
        about: {
          '@type': 'MusicAlbum',
          name: era.album,
          byArtist: { '@type': 'MusicGroup', name: 'Taylor Swift' },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Long Live', item: `${CANONICAL_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: era.name, item: url },
        ],
      },
    ],
  };
}
