import {
  RELATIONSHIPS,
  SINGLE_PERIODS,
  getEra,
  mergedTimeline,
  monthsBetween,
} from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { BLANK_SPACES_PATH } from './findable-paths';
import { clampOnWord } from './share-target';

// The Blank Spaces page (`/blank-spaces`): the Love Story thread's relationship
// timeline as a server-rendered page a search engine can index. Named after the
// song "Blank Space": who she dated, when, for how long, how long she was single
// between, and which songs sit where. Built from the same RELATIONSHIPS and
// SINGLE_PERIODS the reader's thread draws, so the two cannot disagree.

export interface BlankSpacesEntry {
  id: string;
  kind: 'relationship' | 'single';
  /** The partner's name, or "Single". */
  name: string;
  /** "July 2008 – October 2008", or "Since September 2023" for the ongoing one. */
  span: string;
  /** "3 months", "6 years 4 months"; undefined while ongoing. */
  duration?: string;
  eras: string[];
  songs: string[];
  note: string;
}

export interface BlankSpacesMeta {
  title: string;
  description: string;
  path: string;
  ogImage: { url: string; alt: string };
}

const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Whole months read aloud: "under a month", "3 months", "1 year", "6 years 4 months". */
export function readableDuration(months: number): string {
  if (months < 1) return 'under a month';
  if (months < 12) return plural(months, 'month');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${plural(years, 'year')} ${plural(rest, 'month')}` : plural(years, 'year');
}

const label = (iso: string) => monthYear.format(new Date(iso));

export function blankSpacesEntries(): BlankSpacesEntry[] {
  return mergedTimeline(RELATIONSHIPS, SINGLE_PERIODS)
    .filter((entry) => entry.kind === 'relationship' || entry.end !== null)
    .map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      name: entry.kind === 'relationship' ? entry.name : 'Single',
      span: entry.end ? `${label(entry.start)} – ${label(entry.end)}` : `Since ${label(entry.start)}`,
      duration: entry.end ? readableDuration(monthsBetween(entry.start, entry.end)) : undefined,
      eras: [...new Set(entry.eraIds.map((id) => getEra(id).shortName))],
      songs: (entry.songs ?? []).map((song) => song.title),
      note: entry.note,
    }));
}

/** The relationships, oldest first. */
function relationships() {
  return [...RELATIONSHIPS].sort((a, b) => a.start.localeCompare(b.start));
}

/** The opening paragraph: what the page is, in plain words a search result can quote. */
export function blankSpacesSummary(): string {
  const rels = relationships();
  const first = rels[0]!;
  const last = rels[rels.length - 1]!;
  return (
    `Blank Spaces is Long Live’s timeline of Taylor Swift’s relationships, named after her song “Blank Space”. ` +
    `It follows the ${rels.length} relationships widely reported from ${first.name} in ${first.start.slice(0, 4)} to ${last.name}: ` +
    `when each began and ended, how long it lasted, how long she was single in between, and which songs fans tie to each one. ` +
    `Dates are approximate and the song links are fan readings, not confirmed by Taylor.`
  );
}

/** Every name on the timeline, in order: "Joe Jonas, Taylor Lautner, … and Travis Kelce". */
export function blankSpacesNames(): string {
  return listFormat.format(relationships().map((r) => r.name));
}

const MAX_DESCRIPTION = 160;

export function blankSpacesMeta(): BlankSpacesMeta {
  const rels = relationships();
  const first = rels[0]!;
  const last = rels[rels.length - 1]!;
  return {
    title: 'Taylor Swift Dating Timeline: Who She Dated and When — Long Live',
    description: clampOnWord(
      `Who Taylor Swift has dated, in order: ${rels.length} relationships from ${first.name} (${first.start.slice(0, 4)}) to ${last.name}, how long each lasted, how long she was single, and the songs.`,
      MAX_DESCRIPTION,
    ),
    path: BLANK_SPACES_PATH,
    ogImage: { url: '/api/og?lens=love-story', alt: 'Long Live card: Blank Spaces' },
  };
}

/**
 * schema.org data for the page: what it is, who it is about, and the breadcrumb trail the page
 * itself prints (Long Live › Blank Spaces), in the same shape as an era page's. It names the
 * subject of the page only; the people on the timeline are not listed as data.
 */
export function blankSpacesJsonLd(meta: BlankSpacesMeta = blankSpacesMeta()): Record<string, unknown> {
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
          { '@type': 'ListItem', position: 2, name: 'Blank Spaces', item: url },
        ],
      },
    ],
  };
}
