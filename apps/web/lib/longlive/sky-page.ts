import { ERAS, type Era } from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { clampOnWord } from './share-target';
import { skyData } from './sky';
import { SKY_PATH } from './sky-data';

// The `/sky` page's words (docs/specs/2026-12-23-the-sky.md): what it is called, what a search
// result and a link preview say, and the same stars as a list for a visitor without scripts.

export interface SkyMeta {
  title: string;
  description: string;
  path: string;
  ogImage: { url: string; width: number; height: number; alt: string };
}

/** The link preview's own address and size: `app/sky/opengraph-image.tsx` draws it. */
export const SKY_CARD = {
  url: `${SKY_PATH}/opengraph-image`,
  width: 1200,
  height: 630,
  alt: 'The Long Live sky: a fan-made galaxy map of Taylor Swift’s career, one star per story',
};

export interface SkyCounts {
  stories: number;
  eras: number;
  clues: number;
  strings: number;
}

export function skyCounts(): SkyCounts {
  const data = skyData();
  return {
    stories: data.stars.length,
    eras: data.eras.length,
    clues: data.clues.length,
    strings: data.links.length / 2,
  };
}

const MAX_DESCRIPTION = 160;

export function skyMeta(): SkyMeta {
  const counts = skyCounts();
  return {
    // Leads with what is searched (docs/decisions.md 2026-12-18).
    title: 'Taylor Swift Timeline Map: Every Era and Story as a Star — Long Live',
    description: clampOnWord(
      `Taylor Swift’s whole career as one galaxy: ${counts.stories} sourced stories across ${counts.eras} eras, each a star that opens its story, and ${counts.clues} clues joined to their payoffs. Fan-made.`,
      MAX_DESCRIPTION,
    ),
    path: SKY_PATH,
    ogImage: SKY_CARD,
  };
}

/** The paragraph under the heading: what the page is, in words a search result can quote. */
export function skySummary(): string {
  const counts = skyCounts();
  return (
    `Taylor Swift’s whole career as one galaxy. The spiral is time: it starts at the centre in ${ERAS[0]!.start.slice(0, 4)} ` +
    `and winds outward to today, through all ${counts.eras} eras. Each of the ${counts.stories} stars is a story in the Long Live vault, ` +
    `with its sources, listed here from the centre of the spiral outward.`
  );
}

export interface SkyListStory {
  key: string;
  /** `YYYY-MM-DD`, or nothing when the vault knows the month or the season but not the day. */
  date?: string;
  dateLabel: string;
  /** The headline as the sky prints it: without its quotations (`sky-words.ts`). */
  title: string;
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story. */
  qualifier?: string;
}

export interface SkyListEra {
  era: Era;
  stories: SkyListStory[];
}

/**
 * Every star as a row, era by era, oldest first: the sky for a reader the canvas cannot reach.
 * Read off the sky itself, so the list and the canvas print the same words.
 */
export function skyList(): SkyListEra[] {
  const { stars } = skyData();
  return ERAS.map((era, e) => ({
    era,
    stories: stars
      .filter((star) => star.e === e)
      .map((star) => ({
        key: star.k,
        ...(star.r ? {} : { date: star.d }),
        dateLabel: star.l,
        title: star.t,
        ...(star.q ? { qualifier: star.q } : {}),
      })),
  }));
}

/** schema.org data: the page, its breadcrumb trail, and who it is about. */
export function skyJsonLd(meta: SkyMeta = skyMeta()): Record<string, unknown> {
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
        about: { '@type': 'Person', name: 'Taylor Swift' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Long Live', item: `${CANONICAL_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'The Sky', item: url },
        ],
      },
    ],
  };
}
