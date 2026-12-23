import { ERAS } from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { eraPhrase, storyPath } from './findable-paths';
import { QUOTED, type DayMoment, type DayPageModel, type HubModel } from './on-this-day';
import { ON_THIS_DAY_PATH, onThisDayPath } from './on-this-day-paths';
import { clampOnWord } from './share-target';
import type { EraWindow } from './your-day';

// What each On This Day page is called and how it describes itself
// (docs/specs/2026-12-23-on-this-day.md): titles, descriptions, preview-card
// copy and structured data. Pure functions of the page models in
// `on-this-day.ts`.

const WEIGHT = { defining: 2, notable: 1 } as const;
const weight = (m: DayMoment) => (m.significance ? WEIGHT[m.significance] : 0);

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/** "7 sourced moments, 2 tour nights and 1 release, from 2007 to 2026", or undefined for an empty date. */
export function dayHolds(model: DayPageModel): string | undefined {
  if (model.entryCount === 0) return undefined;
  const parts = [
    model.momentCount > 0 ? plural(model.momentCount, 'sourced moment') : '',
    model.nightCount > 0 ? plural(model.nightCount, 'tour night') : '',
    model.releaseCount > 0 ? plural(model.releaseCount, 'release') : '',
  ].filter(Boolean);
  const span =
    model.firstYear === model.lastYear
      ? `in ${model.firstYear}`
      : `from ${model.firstYear} to ${model.lastYear}`;
  return `${listFormat.format(parts)}, ${span}`;
}

/** The date's moments, the ones that mattered most first, then the newest. */
export function topMoments(model: DayPageModel, limit: number): DayMoment[] {
  return model.years
    .flatMap((row) => row.moments)
    .sort((a, b) => weight(b) - weight(a) || b.year - a.year || a.key.localeCompare(b.key))
    .slice(0, limit);
}

export interface DayPageMeta {
  title: string;
  description: string;
  /** Site-relative canonical path. */
  path: string;
  indexable: boolean;
  ogImage: { url: string; alt: string };
}

const MAX_DESCRIPTION = 155;

export function dayPageMeta(model: DayPageModel): DayPageMeta {
  const { day } = model;
  const holds = dayHolds(model);
  const leads = topMoments(model, 2)
    .filter((moment) => !moment.qualifier && !QUOTED.test(moment.title))
    .map((moment) => `${moment.title} (${moment.year})`);
  const description = holds
    ? `${day.label} in Taylor Swift history: ${holds}.${leads.length > 0 ? ` ${leads.join('; ')}.` : ''} Fan-made.`
    : `Nothing in the Long Live vault happened on ${day.label} yet. See the closest dates, or find your own birthday in Taylor Swift history. Fan-made.`;
  return {
    title: `${day.label} in Taylor Swift history — Long Live`,
    description: clampOnWord(description, MAX_DESCRIPTION),
    path: onThisDayPath(day.slug),
    indexable: model.indexable,
    ogImage: {
      url: `/api/og?day=${day.slug}`,
      alt: `Long Live card: ${day.label} in Taylor Swift history`,
    },
  };
}

/** The preview card for a date: the date itself, large, over what the page holds. */
export function dayOgCopy(model: DayPageModel): { kicker: string; title: string; subtitle: string } {
  return {
    kicker: 'On this day in Taylor Swift history',
    title: model.day.label,
    subtitle: `${dayHolds(model) ?? 'Find your birthday in the vault'} · fan-made`,
  };
}

export const HUB_TITLE = 'On this day in Taylor Swift history — Long Live';

export function hubMeta(model: HubModel): DayPageMeta {
  const { totals } = model;
  return {
    title: HUB_TITLE,
    description: clampOnWord(
      `What Taylor Swift did on today’s date in every year, and on your birthday: ${totals.moments} sourced moments, ${totals.nights} tour nights and ${totals.releases} releases, filed by date. Fan-made.`,
      MAX_DESCRIPTION,
    ),
    path: ON_THIS_DAY_PATH,
    indexable: true,
    ogImage: { url: '/api/og?day=today', alt: 'Long Live card: On this day in Taylor Swift history' },
  };
}

export const HUB_OG_COPY = {
  kicker: 'Long Live · fan-made',
  title: 'On This Day',
  subtitle: 'Every date in Taylor Swift history. Find your birthday.',
};

const website = { '@type': 'WebSite', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` };
const crumb = (position: number, name: string, path: string) => ({
  '@type': 'ListItem',
  position,
  name,
  item: `${CANONICAL_ORIGIN}${path}`,
});

/** schema.org data for a date page: the page, its breadcrumb trail and the stories it lists. */
export function dayPageJsonLd(model: DayPageModel, meta: DayPageMeta): Record<string, unknown> {
  const url = `${CANONICAL_ORIGIN}${meta.path}`;
  // Search data gets the same rule as the description: a headline that quotes anything stays on the page only.
  const moments = model.years.flatMap((row) => row.moments).filter((moment) => !QUOTED.test(moment.title));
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
        isPartOf: website,
        about: { '@type': 'Person', name: 'Taylor Swift' },
        ...(moments.length > 0
          ? {
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: moments.length,
                itemListElement: moments.map((moment, i) => ({
                  '@type': 'ListItem',
                  position: i + 1,
                  name: moment.title,
                  url: `${CANONICAL_ORIGIN}${storyPath(moment.key)}`,
                })),
              },
            }
          : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          crumb(1, 'Long Live', '/'),
          crumb(2, 'On this day', ON_THIS_DAY_PATH),
          crumb(3, model.day.label, meta.path),
        ],
      },
    ],
  };
}

export function hubJsonLd(meta: DayPageMeta): Record<string, unknown> {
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
        isPartOf: website,
        about: { '@type': 'Person', name: 'Taylor Swift' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [crumb(1, 'Long Live', '/'), crumb(2, 'On this day', ON_THIS_DAY_PATH)],
      },
    ],
  };
}

const RELEASE_KIND: Record<string, string> = {
  album: 'studio album',
  rerecording: 're-recording',
  deluxe: 'deluxe edition',
  ep: 'EP',
  live: 'live album',
};

/** "studio album", "re-recording": what a release is, in the words the page prints. */
export function releaseKindLabel(kind: string): string {
  return RELEASE_KIND[kind] ?? 'release';
}

/** The era windows the birthday facts need, in career order. A few hundred bytes of island props. */
export const ERA_WINDOWS: EraWindow[] = ERAS.map((era) => ({
  id: era.id,
  phrase: eraPhrase(era),
  start: era.start,
}));
