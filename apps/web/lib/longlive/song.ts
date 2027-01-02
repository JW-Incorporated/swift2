import {
  ERAS,
  confidenceQualifier,
  formatFullDate,
  resolveConnections,
  trackKey,
  type ConfidenceQualifier,
  type Era,
  type TrackNote,
  type TrackVoice,
} from '@swift2/experience';
import { songPath, storyPath } from './findable-paths';
import { dayRef, type DayRef } from './on-this-day-paths';
import { knownTitles } from './sky';
import { quietTitle, quotedSpans } from './sky-words';
import { songSources, type SongSource } from './song-sources';
import { storiesNaming } from './song-stories';
import { coverOf, storyKey } from './story';
import { tracksForEra } from './tracks';
import './vault-wiring';

// Song pages (docs/specs/2026-12-24-growth.md): one page per song of the track guide, built from
// the guide's own sourced writing. The route, the list at `/songs`, the sitemap, the era pages
// and the tests all read from here. Server only: it reads the whole track guide.

/** One song of the track guide, with the era whose album it is on. */
export interface SongRef {
  /** The track's permanent name: its page is `/song/<slug>`. */
  slug: string;
  era: Era;
  track: TrackNote;
}

// Career order, then album order. A track without a slug cannot be named in a URL and has no page.
const SONGS: SongRef[] = ERAS.flatMap((era) =>
  tracksForEra(era.id).flatMap((track) => (track.slug ? [{ slug: track.slug, era, track }] : [])),
);
// Slugs are authored unique across albums (a test holds that); the first wins if one ever is not.
const BY_SLUG = new Map<string, SongRef>();
for (const song of SONGS) if (!BY_SLUG.has(song.slug)) BY_SLUG.set(song.slug, song);

/** Every song with a page, in career order and then album order. */
export function songs(): SongRef[] {
  return [...BY_SLUG.values()];
}

/** Strict lookup: the slug as the track guide writes it, or nothing. */
export function findSong(slug: string): SongRef | undefined {
  return BY_SLUG.get(slug);
}

let known: ReadonlySet<string> | undefined;

/**
 * The page prints no line of a song. Code cannot tell a lyric from a quoted remark, so a text that
 * quotes three words or more is held back, unless what it quotes is the name of a song or an album
 * (the Sky's rule, `sky-words.ts`). A double quotation mark left open counts as a quotation too.
 */
export function quotesALine(text: string): boolean {
  known ??= knownTitles();
  if (quotedSpans(text, known).length > 0) return true;
  return (text.match(/["“”„«»]/g)?.length ?? 0) % 2 === 1;
}

/**
 * A story's headline as a song page prints it: a line it quotes is taken out, as the Sky does
 * (`quietTitle`). The whole headline is on the story's own page.
 */
export function quietHeadline(title: string, dateLabel: string): string {
  known ??= knownTitles();
  return quietTitle(title, known, `A story from ${dateLabel}`);
}

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

export interface SongLink {
  href: string;
  label: string;
  /** Why the two belong together, in the guide's words. Absent when that sentence quotes a line. */
  why?: string;
  kind: 'song' | 'story';
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story. */
  qualifier?: ConfidenceQualifier;
}

export interface SongStory {
  /** The story's slug: its page is `/story/<key>`. */
  key: string;
  title: string;
  date: string;
  dateLabel: string;
  eraName: string;
  qualifier?: ConfidenceQualifier;
}

export interface SongLiveMoment {
  /** As the guide dates it: a day, or a month when only the month is on record. */
  dateLabel?: string;
  event: string;
  note: string;
}

export interface SongPageModel {
  song: SongRef;
  /** The reader's own key for this song, for the link into the experience. */
  trackKey: string;
  /** The release the track is on: the guide's `release`, else the era's album. */
  album: string;
  released?: { iso: string; label: string; day?: DayRef };
  /** Present when the song was a single; `label` when the day it went out is on record. */
  single?: { iso?: string; label?: string };
  writers: string[];
  producers: string[];
  themes: string[];
  /** The guide's one-line note. */
  lead?: string;
  /** What the song is and how it came about. */
  about: string[];
  why: string[];
  meaning: { confirmed: string[]; supported: string[]; fanTheories: string[] };
  live: SongLiveMoment[];
  voices: TrackVoice[];
  /** The songs and stories the guide connects this one to. */
  connections: SongLink[];
  /** Vault stories whose headline or summary names the song, newest first, less the ones already in `connections`. */
  stories: SongStory[];
  previous?: SongRef;
  next?: SongRef;
  sources: SongSource[];
  /** Paragraphs left off this page because they quote a line (`quotesALine`). */
  heldBack: number;
  /** Words of the guide's writing printed on the page: what the indexing floor counts. */
  words: number;
}

/** The least a song page may hold to be indexed at all (spec §6): this many words of the guide's writing. */
export const MIN_PAGE_WORDS = 120;

/**
 * The floor at launch (spec §6): only the fullest pages are offered to a search engine first.
 * Thinner ones are `noindex, follow`. Widening the rollout is lowering this toward
 * `MIN_PAGE_WORDS`; `songsHeldForLater()` is what that would add.
 */
export const MIN_INDEXABLE_WORDS = 300;

function dayOfIso(iso: string): DayRef | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? dayRef(Number(match[2]), Number(match[3])) : undefined;
}

export function songPageModel(song: SongRef): SongPageModel {
  const { track, era } = song;
  const dossier = track.dossier;
  const facts = track.facts ?? {};
  let heldBack = 0;
  const kept = (paragraphs: readonly string[] | undefined): string[] =>
    (paragraphs ?? []).filter((paragraph) => {
      const held = quotesALine(paragraph);
      if (held) heldBack += 1;
      return !held;
    });

  const lead = kept([track.note])[0];
  const about = kept(track.discussion);
  const why = kept(dossier?.whyItMatters);
  const meaning = {
    confirmed: kept(dossier?.meaning?.confirmed),
    supported: kept(dossier?.meaning?.supported),
    fanTheories: kept(dossier?.meaning?.fanTheories),
  };
  const live = (dossier?.live ?? []).flatMap((moment): SongLiveMoment[] => {
    if (kept([`${moment.event} ${moment.note}`]).length === 0) return [];
    const dateLabel = moment.date ? formatFullDate(moment.date) : undefined;
    return [{ dateLabel, event: moment.event, note: moment.note }];
  });
  const voices = (dossier?.voices ?? []).filter(
    (voice) => kept([`${voice.context ?? ''} ${voice.note}`]).length > 0,
  );

  const connections = resolveConnections(dossier?.connections, track.slug).flatMap(
    (resolved): SongLink[] => {
      // A connection whose reason quotes a line keeps its link and loses the sentence.
      const why = quotesALine(resolved.connection.why) ? undefined : resolved.connection.why;
      if (resolved.kind === 'song') {
        if (!resolved.track.slug) return [];
        return [
          { kind: 'song', href: songPath(resolved.track.slug), label: resolved.track.title, why },
        ];
      }
      const page = coverOf(resolved.item) ?? resolved.item;
      return [
        {
          kind: 'story',
          href: storyPath(storyKey(page)),
          label: quietHeadline(page.title, page.dateLabel),
          why,
          qualifier: confidenceQualifier(page.confidence),
        },
      ];
    },
  );

  const connected = new Set(connections.map((link) => link.href));

  const album = tracksForEra(era.id).filter((other) => other.slug);
  const index = album.findIndex((other) => other.slug === track.slug);
  const neighbour = (other?: TrackNote): SongRef | undefined =>
    other?.slug ? { slug: other.slug, era, track: other } : undefined;

  const words = [
    lead ?? '',
    ...about,
    ...why,
    ...meaning.confirmed,
    ...meaning.supported,
    ...meaning.fanTheories,
    ...live.map((moment) => moment.note),
    ...voices.map((voice) => voice.note),
  ].reduce((count, text) => count + wordsIn(text), 0);

  return {
    song,
    trackKey: trackKey(era.id, track),
    album: facts.release ?? era.album,
    released: facts.releaseDate
      ? {
          iso: facts.releaseDate,
          label: formatFullDate(facts.releaseDate),
          day: dayOfIso(facts.releaseDate),
        }
      : undefined,
    single: facts.isSingle
      ? {
          iso: facts.singleReleaseDate,
          label: facts.singleReleaseDate ? formatFullDate(facts.singleReleaseDate) : undefined,
        }
      : undefined,
    writers: facts.writers ?? [],
    producers: facts.producers ?? [],
    themes: (facts.themes ?? []).filter((theme) => !quotesALine(theme)),
    lead,
    about,
    why,
    meaning,
    live,
    voices,
    connections,
    stories: storiesNaming(track.title)
      .filter((story) => !connected.has(storyPath(story.key)))
      .map((story) => ({ ...story, title: quietHeadline(story.title, story.dateLabel) })),
    previous: neighbour(album[index - 1]),
    next: neighbour(album[index + 1]),
    sources: songSources(track),
    heldBack,
    words,
  };
}

export function isIndexableSong(model: SongPageModel): boolean {
  return model.sources.length > 0 && model.words >= MIN_INDEXABLE_WORDS;
}

/** Pages full enough to index one day, kept out of the launch. `song-held-for-later.json` is the list on 2026-12-24. */
export function songsHeldForLater(): SongRef[] {
  return songs().filter((song) => {
    const model = songPageModel(song);
    return model.sources.length > 0 && model.words >= MIN_PAGE_WORDS && !isIndexableSong(model);
  });
}

let indexablePaths: string[] | undefined;

/** The song pages over the floor, in `songs()` order. Worked out once: the guide is baked into the build. */
export function indexableSongPaths(): string[] {
  indexablePaths ??= songs()
    .filter((song) => isIndexableSong(songPageModel(song)))
    .map((song) => songPath(song.slug));
  return indexablePaths;
}
