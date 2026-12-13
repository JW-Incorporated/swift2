import {
  ERAS,
  isSubConfirmed,
  type ContentItem,
  type Era,
  type TrackNote,
} from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { contentForEra } from './content';
import { eraPath } from './findable-paths';
import { clampOnWord, resolveShareTarget } from './share-target';
import { tracksForEra } from './tracks';
import './vault-wiring';

// Findable pages (docs/specs/2026-12-12-findable-pages.md): the one module
// that knows which server-rendered, indexable URLs exist and what each one is
// called. The route, the sitemap and the uniqueness tests all read from here,
// so a page cannot be listed without existing or exist without being listed.

export { eraExperiencePath, eraPath } from './findable-paths';

/** Strict lookup: `getEra` falls back to the current era, which would turn a typo into a page. */
export function findEra(eraId: string): Era | undefined {
  return ERAS.find((era) => era.id === eraId);
}

/** "Fearless era", "Tortured Poets Department era", "debut era" — reads after "Taylor Swift’s" or "The". */
export function eraPhrase(era: Era): string {
  if (era.id === 'debut') return 'debut era';
  return `${era.name.replace(/^The\s+/, '')} era`;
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
  return {
    title: `Taylor Swift’s ${eraPhrase(era)} (${era.yearLabel}) — Long Live`,
    description: clampOnWord(`${era.yearLabel}: ${era.tagline} ${era.intro}`, MAX_DESCRIPTION),
    path: eraPath(era.id),
    ogImage: {
      url: `/api/og?era=${encodeURIComponent(era.id)}`,
      alt: share?.imageAlt ?? `Long Live card: ${era.name}`,
    },
  };
}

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

export interface EraPageModel {
  era: Era;
  /** 1-based position in career order. */
  position: number;
  total: number;
  previous?: Era;
  next?: Era;
  momentCount: number;
  tracks: TrackNote[];
  moments: EraPageMoment[];
}

const MAX_MOMENTS = 12;

function momentRank(item: ContentItem): number {
  if (item.milestone || item.significance === 'defining') return 0;
  return item.significance === 'notable' ? 1 : 2;
}

/**
 * The moments an era page leads with: timeline milestones and "defining"
 * moments first, then "notable" ones, capped, and read oldest to newest so the
 * page tells the era in order. Routine moments stay in the experience.
 */
export function eraPageMoments(items: ContentItem[]): EraPageMoment[] {
  return items
    .filter((item) => momentRank(item) < 2)
    .sort(
      (a, b) =>
        momentRank(a) - momentRank(b) || a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    )
    .slice(0, MAX_MOMENTS)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((item) => {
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

export function eraPageModel(era: Era): EraPageModel {
  const index = ERAS.findIndex((e) => e.id === era.id);
  const items = contentForEra(era.id);
  return {
    era,
    position: index + 1,
    total: ERAS.length,
    previous: ERAS[index - 1],
    next: ERAS[index + 1],
    momentCount: items.length,
    tracks: tracksForEra(era.id),
    moments: eraPageMoments(items),
  };
}

/** Every indexable path this module owns, in sitemap order. */
export function findablePaths(): string[] {
  return ERAS.map((era) => eraPath(era.id));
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
