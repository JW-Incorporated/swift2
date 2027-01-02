import { ERAS, type Era } from '@swift2/experience';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { SONGS_PATH, eraPath, songPath } from './findable-paths';
import { clampOnWord } from './share-target';
import { isIndexableSong, songs, type SongPageModel } from './song';
import { MAX_TITLE } from './story';

// What each song page is called and how it describes itself (docs/specs/2026-12-24-growth.md §4):
// titles, descriptions, the preview card and structured data. Pure functions of the page model
// in `song.ts`.

export interface SongPageMeta {
  title: string;
  description: string;
  /** Site-relative canonical path. */
  path: string;
  /** False below the floor: the page renders `noindex, follow` and stays out of the sitemap. */
  indexable: boolean;
  ogImage: { url: string; alt: string };
}

const MAX_DESCRIPTION = 155;
const SITE = ' — Long Live';

/** True when the page says what the song is about: its title may then say "Meaning". */
export function saysWhatItIsAbout(model: SongPageModel): boolean {
  const { about, why, meaning } = model;
  const tiers = meaning.confirmed.length + meaning.supported.length + meaning.fanTheories.length;
  return about.length + why.length + tiers > 0;
}

/**
 * The title leads with what is searched, the song's name and whose it is, then what the page
 * answers (docs/decisions.md 2026-12-18). The longest form that fits a result line wins, with the
 * site's name where there is room for it; a page with nothing on the meaning never promises one.
 */
export function songTitle(model: SongPageModel): string {
  const name = `${model.song.track.title} by Taylor Swift`;
  const forms = saysWhatItIsAbout(model)
    ? [
        `${name}: Meaning, Writers and Release Date`,
        `${name}: Meaning and Writers`,
        `${name}: Meaning`,
      ]
    : [`${name}: Writers and Release Date`, name];
  for (const form of forms) {
    if (form.length + SITE.length <= MAX_TITLE) return `${form}${SITE}`;
    if (form.length <= MAX_TITLE) return form;
  }
  return clampOnWord(name, MAX_TITLE);
}

const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/** "Track 5 on Red (2012), written by Taylor Swift and Liz Rose." Built from the facts alone. */
export function factLine(model: SongPageModel): string {
  const { song, album, released, writers } = model;
  const year = released ? ` (${released.iso.slice(0, 4)})` : '';
  const place = song.track.trackNumber ? `Track ${song.track.trackNumber} on` : 'On';
  const by = writers.length > 0 ? `, written by ${listFormat.format(writers)}` : '';
  return `${place} ${album}${year}${by}.`;
}

/**
 * The clamp can cut a description inside a quoted title. A description never ends on a quotation
 * it does not close: it is cut back to before the opening mark.
 */
export function withoutOpenQuote(text: string): string {
  const straight = text.split('"').length % 2 === 0 ? text.lastIndexOf('"') : -1;
  const curly = text.lastIndexOf('“') > text.lastIndexOf('”') ? text.lastIndexOf('“') : -1;
  const single =
    [
      ...text.matchAll(
        /(?<=^|[\s(—–-])['‘](?!(?:tis|til|cause|em|bout|round|n)\b)(?=\p{L}|\p{N})/gu,
      ),
    ].at(-1)?.index ?? -1;
  const closed = single >= 0 && /['’](?=$|[\s,.;:!?)…—–-])/u.test(text.slice(single + 1));
  const open = Math.max(straight, curly, closed ? -1 : single);
  return open < 0 ? text : `${text.slice(0, open).replace(/[\s,;:.(\-–—]+$/, '')}…`;
}

export function songPageMeta(model: SongPageModel): SongPageMeta {
  const { song, album, lead } = model;
  const title = song.track.title;
  return {
    title: songTitle(model),
    description: withoutOpenQuote(
      clampOnWord(
        `${title} by Taylor Swift. ${factLine(model)}${lead ? ` ${lead}` : ''} Fan-made, with sources.`,
        MAX_DESCRIPTION,
      ),
    ),
    path: songPath(song.slug),
    indexable: isIndexableSong(model),
    ogImage: {
      url: `/api/og?song=${encodeURIComponent(model.trackKey)}`,
      alt: `Long Live card: ${title} (${album})`,
    },
  };
}

const artist = { '@type': 'MusicGroup', name: 'Taylor Swift' };
/** The guide names two releases for some songs ("Charity single / Red (Taylor's Version)"): that is not an album's name. */
const isOneRelease = (album: string) => !/[/—]/.test(album);
const person = (name: string) => ({ '@type': 'Person', name });

/** schema.org data for a song page: the page, the recording it is about and its breadcrumb trail. */
export function songPageJsonLd(model: SongPageModel, meta: SongPageMeta): Record<string, unknown> {
  const { song, album, released, writers, producers } = model;
  const url = `${CANONICAL_ORIGIN}${meta.path}`;
  const crumbs = [
    { name: 'Long Live', item: `${CANONICAL_ORIGIN}/` },
    { name: 'Songs', item: `${CANONICAL_ORIGIN}${SONGS_PATH}` },
    { name: song.era.name, item: `${CANONICAL_ORIGIN}${eraPath(song.era.id)}` },
    { name: song.track.title, item: url },
  ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: meta.title,
        description: meta.description,
        inLanguage: 'en',
        isPartOf: { '@type': 'WebSite', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` },
        mainEntity: { '@id': `${url}#song` },
      },
      {
        '@type': 'MusicRecording',
        '@id': `${url}#song`,
        name: song.track.title,
        byArtist: artist,
        ...(isOneRelease(album)
          ? { inAlbum: { '@type': 'MusicAlbum', name: album, byArtist: artist } }
          : {}),
        ...(released ? { datePublished: released.iso } : {}),
        ...(writers.length > 0
          ? {
              recordingOf: {
                '@type': 'MusicComposition',
                name: song.track.title,
                composer: writers.map(person),
              },
            }
          : {}),
        ...(producers.length > 0 ? { producer: producers.map(person) } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((crumb, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          ...crumb,
        })),
      },
    ],
  };
}

export interface SongsAlbum {
  era: Era;
  songs: { slug: string; title: string; trackNumber: number | null }[];
}

/** The list at `/songs`: every album in career order, each with its songs in album order. */
export function songsByAlbum(): SongsAlbum[] {
  return ERAS.flatMap((era) => {
    const list = songs().filter((song) => song.era.id === era.id);
    return list.length === 0
      ? []
      : [
          {
            era,
            songs: list.map(({ slug, track }) => ({
              slug,
              title: track.title,
              trackNumber: track.trackNumber,
            })),
          },
        ];
  });
}

export interface SongsHubMeta {
  title: string;
  description: string;
  path: string;
  ogImage: { url: string; alt: string };
}

export function songsHubMeta(): SongsHubMeta {
  const count = songs().length;
  return {
    title: 'Every Taylor Swift Song, Album by Album — Long Live',
    description: `${count} Taylor Swift songs in album order, each with its writers, release date and a sourced note on what it is about. Fan-made.`,
    path: SONGS_PATH,
    ogImage: { url: '/api/og', alt: 'Long Live card: every Taylor Swift song, album by album' },
  };
}

/** schema.org data for `/songs`: the list page and its breadcrumb trail. */
export function songsHubJsonLd(meta: SongsHubMeta): Record<string, unknown> {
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
        about: artist,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Long Live', item: `${CANONICAL_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Songs', item: url },
        ],
      },
    ],
  };
}
