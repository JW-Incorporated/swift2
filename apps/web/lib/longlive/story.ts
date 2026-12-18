import {
  THREADS,
  confidenceLabel,
  confidenceQualifier,
  getEra,
  hasRealPrimaryImage,
  primaryImageRef,
  qualifiedHeadline,
  type ContentItem,
  type Era,
} from '@swift2/experience';
import { resolveRelatedMoments } from '@swift2/ui/reader/moment/lib/related';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { CONTENT, getContentItemByIdOrSlug } from './content';
import { eraPath, storyPath } from './findable-paths';
import { clampOnWord } from './share-target';
import './vault-wiring';

// Story pages (docs/specs/2026-12-12-findable-pages.md §3-§6): which curated
// moments have a page at `/story/<slug>`, what every other name a moment has
// gone by answers with, and what each page is called. The route, the sitemap,
// the era pages and the tests all read from here.

/** A moment's permanent name. Every vault moment has a slug; the id stands in if one ever lacks it. */
export const storyKey = (item: ContentItem): string => item.slug ?? item.id;

const BY_KEY = new Map(CONTENT.map((item) => [storyKey(item), item]));
const byDate = (a: ContentItem, b: ContentItem) =>
  a.date.localeCompare(b.date) || storyKey(a).localeCompare(storyKey(b));

/** The story whose page carries this moment (`coveredBy`, spec §4.4), if any. */
export function coverOf(item: ContentItem): ContentItem | undefined {
  const cover = item.coveredBy ? BY_KEY.get(item.coveredBy) : undefined;
  return cover && cover !== item && !cover.coveredBy ? cover : undefined;
}

const STORIES = CONTENT.filter((item) => !coverOf(item));

/** Every moment with a page of its own: all of them but the ones another story covers. */
export function stories(): ContentItem[] {
  return STORIES;
}

/** The stories of one era, oldest first. */
export function storiesForEra(eraId: string): ContentItem[] {
  return STORIES.filter((item) => item.eraId === eraId).sort(byDate);
}

/** The moments a story's page prints under "More from this story", oldest first. */
export function coveredBy(item: ContentItem): ContentItem[] {
  return CONTENT.filter((other) => coverOf(other) === item).sort(byDate);
}

/** Summary plus body under this many characters is too thin to ask a search engine to index (§4.1). */
export const MIN_INDEXABLE_TEXT = 250;

export function isIndexableStory(item: ContentItem): boolean {
  const text = item.summary.length + item.body.reduce((n, para) => n + para.length, 0);
  return !coverOf(item) && (item.sources?.length ?? 0) > 0 && text >= MIN_INDEXABLE_TEXT;
}

export type StoryLookup =
  | { kind: 'story'; item: ContentItem }
  /** An old id, an alias or a covered moment: answers 308 to `to`. */
  | { kind: 'moved'; to: string };

/**
 * What `/story/<name>` is. Undefined for a name no story has: a 404. A name the ledger withdrew
 * for good never gets here: the request proxy answers it with a 410 before the router sees it.
 */
export function findStory(name: string): StoryLookup | undefined {
  const item = BY_KEY.get(name) ?? getContentItemByIdOrSlug(name);
  if (!item) return undefined;
  const cover = coverOf(item);
  if (cover) return { kind: 'moved', to: `${storyPath(storyKey(cover))}#${storyKey(item)}` };
  if (storyKey(item) !== name) return { kind: 'moved', to: storyPath(storyKey(item)) };
  return { kind: 'story', item };
}

/** Every name the `/story/` route answers for: slugs, and the ids and aliases that redirect to them. */
export function storyNames(): string[] {
  const names = new Set<string>();
  for (const item of CONTENT) {
    names.add(storyKey(item));
    names.add(item.id);
    for (const alias of item.aliases ?? []) names.add(alias);
  }
  return [...names];
}

export interface StoryPageMeta {
  title: string;
  /** The headline as a preview or structured data prints it: "Unconfirmed: …" for a sub-confirmed story. */
  headline: string;
  description: string;
  /** Site-relative canonical path. */
  path: string;
  /** False below the §4.1 floor: the page renders `noindex, follow` and stays out of the sitemap. */
  indexable: boolean;
  ogImage: { url: string; alt: string; card: boolean };
}

const MAX_DESCRIPTION = 160;
/** A result list cuts a longer title; the headline part is clamped on a word to fit. */
export const MAX_TITLE = 70;

/**
 * The headline as a search result reads it: one that opens on her pronoun names her instead
 * ("Her masters get sold again" → "Taylor Swift’s masters get sold again"), because a result
 * list is read without the page that says whose story it is. "She'd"/"She'll"/"She've" and a
 * "Her" that is not possessive ("Her and Travis…") are left alone and take the "Taylor Swift — "
 * prefix instead. Every other headline is unchanged.
 */
export function searchHeadline(title: string): string {
  return title
    .replace(/^She['’]s(?=\s)/, 'Taylor Swift is')
    .replace(/^She(?=\s)/, 'Taylor Swift')
    .replace(/^Her(?=\s)(?!\s+(?:and|or|to|with|for|at)\b)/, 'Taylor Swift’s');
}

/**
 * Whether a line names her: "Taylor Swift", or a lone "Taylor" ("credits Taylor", "Taylor’s song"),
 * never another Taylor ("Elizabeth Taylor", "Taylor Lautner").
 */
export function namesHer(text: string): boolean {
  return /\bTaylor Swift\b|(?<![A-Z][a-z]+ )\bTaylor\b(?! [A-Z])/.test(text);
}

export function storyPageMeta(item: ContentItem): StoryPageMeta {
  const year = item.date.slice(0, 4);
  // The title leads with what was searched: the named headline, and her name first when the
  // headline never says it (docs/decisions.md 2026-12-18). A sub-confirmed story says so before
  // anything else, in every line a result list or a shared link shows: these are read without
  // the page, so its chip cannot speak for them (docs/decisions.md 2026-07-19).
  const headline = qualifiedHeadline(item);
  const label = confidenceLabel(item.confidence);
  const qualifier = confidenceQualifier(item.confidence);
  const named = searchHeadline(item.title);
  const opening = qualifier ? `${qualifier}: ` : '';
  const ending = ` (${year}) — Long Live`;
  // clampOnWord can add one character (the ellipsis), so each budget leaves room for it.
  const fit = (prefix: string) =>
    clampOnWord(named, MAX_TITLE - opening.length - prefix.length - ending.length - 1);
  // Her name must survive the clamp: a headline that only names her past the cut takes the prefix.
  const bare = fit('');
  const title = namesHer(bare)
    ? `${opening}${bare}${ending}`
    : `${opening}Taylor Swift — ${fit('Taylor Swift — ')}${ending}`;
  // The description is the stored summary, opened by her name when its opening never says it and by the
  // date when it does not already carry the year.
  const lead = [
    namesHer(item.summary.slice(0, 100)) ? '' : 'Taylor Swift',
    item.summary.slice(0, 100).includes(year) ? '' : item.dateLabel,
  ]
    .filter(Boolean)
    .join(', ');
  // Its photo would pass for proof on its own, so it is shared as the card, which carries the label.
  const photo = !label && hasRealPrimaryImage(item) ? primaryImageRef(item) : undefined;
  return {
    title,
    headline,
    description: clampOnWord(
      `${label ? `${label}. ` : ''}${lead ? `${lead}: ` : ''}${item.summary}`,
      MAX_DESCRIPTION,
    ),
    path: storyPath(storyKey(item)),
    indexable: isIndexableStory(item),
    // The moment's own photo when it has a real one, else the same card the `?item=` unfurl shows (§6.3).
    ogImage: photo
      ? { url: photo.url, alt: photo.caption ?? item.title, card: false }
      : {
          url: `/api/og?item=${encodeURIComponent(storyKey(item))}`,
          alt: `Long Live card: ${label ? `${label}. ` : ''}${item.title} (${getEra(item.eraId).name} · ${item.dateLabel})`,
          card: true,
        },
  };
}

export interface StoryPageModel {
  item: ContentItem;
  era: Era;
  /** Other write-ups of the same story, printed in full on this page. */
  covered: ContentItem[];
  /** Stories the moment names in `relatedIds`, each as the page that carries it. */
  related: ContentItem[];
  threads: { id: string; title: string }[];
  /** Neighbours in the era by date. */
  previous?: ContentItem;
  next?: ContentItem;
}

export function storyPageModel(item: ContentItem): StoryPageModel {
  const inEra = storiesForEra(item.eraId);
  const at = inEra.indexOf(item);
  const covered = coveredBy(item);
  const own = new Set([item, ...covered]);
  const related: ContentItem[] = [];
  for (const source of own) {
    // By id, slug or alias: a `relatedIds` entry written before a headline changed still resolves.
    for (const { item: other } of resolveRelatedMoments(
      getContentItemByIdOrSlug,
      source.relatedIds,
      source.id,
    )) {
      const page = coverOf(other) ?? other;
      if (!own.has(page) && !related.includes(page)) related.push(page);
    }
  }
  return {
    item,
    era: getEra(item.eraId),
    covered,
    related,
    threads: THREADS.filter((thread) => item.threadIds?.includes(thread.id)).map((thread) => ({
      id: thread.id,
      title: thread.title,
    })),
    previous: at > 0 ? inEra[at - 1] : undefined,
    next: at >= 0 ? inEra[at + 1] : undefined,
  };
}

/** The newest day a story of this era went live, for the era page's sitemap `lastmod` (§6.4). */
export function newestPublishedOn(eraId: string): string | undefined {
  return storiesForEra(eraId)
    .map((item) => item.publishedOn)
    .filter((day): day is string => Boolean(day))
    .sort()
    .at(-1);
}

/** schema.org data for a story page: the article and its breadcrumb trail (§6.2). */
export function storyPageJsonLd(
  model: StoryPageModel,
  meta: StoryPageMeta,
): Record<string, unknown> {
  const { item, era } = model;
  const label = confidenceLabel(item.confidence);
  const url = `${CANONICAL_ORIGIN}${meta.path}`;
  const site = { '@type': 'WebSite', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` };
  const desk = { '@type': 'Organization', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': url,
        url,
        mainEntityOfPage: url,
        headline: meta.headline,
        description: label ? `${label}. ${item.summary}` : item.summary,
        inLanguage: 'en',
        // The event's date is not a publication date: stated only when the day it went live is on record.
        ...(item.publishedOn
          ? { datePublished: item.publishedOn, dateModified: item.publishedOn }
          : {}),
        ...(meta.ogImage.card ? {} : { image: [meta.ogImage.url] }),
        author: desk,
        publisher: desk,
        isPartOf: site,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Long Live', item: `${CANONICAL_ORIGIN}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: era.name,
            item: `${CANONICAL_ORIGIN}${eraPath(era.id)}`,
          },
          { '@type': 'ListItem', position: 3, name: meta.headline, item: url },
        ],
      },
    ],
  };
}
