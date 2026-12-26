import { describe, expect, it } from 'vitest';
import { ERAS } from '@swift2/experience';

import { knownTitles } from './sky';
import { everyString, quotedSpans } from './sky-words';
import {
  findSong,
  isIndexableSong,
  quietHeadline,
  quotesALine,
  songPageModel,
  songs,
  type SongPageModel,
} from './song';
import { songPageJsonLd, songPageMeta, songTitle, songsByAlbum, songsHubMeta } from './song-meta';
import FROZEN from './song-names.json';
import { MAX_TITLE, findStory } from './story';
import { TRACKS_RAW } from './tracks';

const models = songs().map(songPageModel);
const model = (slug: string): SongPageModel => songPageModel(findSong(slug)!);
/** Every sentence a song page prints: the model minus the raw track it was built from. */
const printed = (m: SongPageModel) =>
  everyString({
    ...m,
    song: m.song.track.title,
    previous: m.previous?.track.title,
    next: m.next?.track.title,
  });

describe('songs()', () => {
  it('has one page for every song of the track guide, under a name no other song has', () => {
    const tracks = Object.values(TRACKS_RAW).flatMap((list) => list ?? []);
    expect(songs()).toHaveLength(tracks.length);
    expect(new Set(songs().map((song) => song.slug)).size).toBe(tracks.length);
    for (const song of songs()) expect(song.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('walks the albums in career order and each album in track order', () => {
    const eraOrder = songs().map((song) => ERAS.findIndex((era) => era.id === song.era.id));
    expect(eraOrder).toEqual([...eraOrder].sort((a, b) => a - b));
    expect(songs()[0].era.id).toBe(ERAS[0].id);
    expect(findSong('all-too-well')?.track.title).toBe('All Too Well');
    expect(findSong('All-Too-Well')).toBeUndefined();
    expect(findSong('nope')).toBeUndefined();
  });

  // A song page's address is permanent once a search engine holds it. These are the names that
  // were live on 2026-12-24: a rename or a removal fails here, before it is a dead link. Give the
  // old name a redirect to the new page and leave this list alone.
  it('still answers every name that was live at launch', () => {
    expect(FROZEN).toHaveLength(244);
    const missing = FROZEN.filter((slug) => !findSong(slug));
    expect(missing).toEqual([]);
  });
});

describe('the no-lines rule', () => {
  it('holds back a text that quotes three words or more, and keeps titles and short names', () => {
    expect(quotesALine('She called it "a song about a girl" in the liner notes.')).toBe(true);
    expect(quotesALine('It followed "We Are Never Ever Getting Back Together" to radio.')).toBe(
      false,
    );
    expect(quotesALine('Critics called it "sick beat" pop.')).toBe(false);
    expect(quotesALine('Written alone, produced with Nathan Chapman.')).toBe(false);
    expect(quotesALine('An open quote: "never closed at all')).toBe(true);
  });

  it('prints no quotation of three words or more on any song page, unless it is a title', () => {
    const known = knownTitles();
    const offenders = models.flatMap((m) =>
      printed(m)
        .filter((text) => quotedSpans(text, known).length > 0)
        .map((text) => `${m.song.slug}: ${text.slice(0, 80)}`),
    );
    expect(offenders).toEqual([]);
  });

  it('counts what it held back, and prints every other paragraph of the guide', () => {
    const mean = model('mean');
    const guide = findSong('mean')!.track;
    const all = [
      guide.note,
      ...(guide.discussion ?? []),
      ...(guide.dossier?.whyItMatters ?? []),
      ...(guide.dossier?.meaning?.confirmed ?? []),
      ...(guide.dossier?.meaning?.supported ?? []),
      ...(guide.dossier?.meaning?.fanTheories ?? []),
    ];
    const shown = [
      mean.lead,
      ...mean.about,
      ...mean.why,
      ...mean.meaning.confirmed,
      ...mean.meaning.supported,
      ...mean.meaning.fanTheories,
    ].filter(Boolean);
    expect(shown.length + mean.heldBack).toBeGreaterThanOrEqual(all.length);
    for (const paragraph of shown) expect(all).toContain(paragraph);
    for (const paragraph of all.filter((text) => !quotesALine(text)))
      expect(shown).toContain(paragraph);
    expect(models.some((m) => m.heldBack > 0)).toBe(true);
  });

  it('takes a quoted line out of a story headline it links', () => {
    expect(
      quietHeadline('long story short — "I survived and more"', 'December 2020'),
    ).not.toContain('survived');
    expect(quietHeadline('"Mean" answers a critic', 'March 2011')).toBe('"Mean" answers a critic');
  });
});

describe('songPageModel', () => {
  it('carries the facts of the track guide', () => {
    const m = model('all-too-well');
    expect(m.album).toBe('Red');
    expect(m.released).toMatchObject({ iso: '2012-10-22', label: 'October 22, 2012' });
    expect(m.released?.day?.slug).toBe('october-22');
    expect(m.writers).toEqual(['Taylor Swift', 'Liz Rose']);
    expect(m.song.track.trackNumber).toBe(5);
    expect(m.sources.length).toBeGreaterThan(0);
    expect(new Set(m.sources.map((source) => source.url)).size).toBe(m.sources.length);
  });

  it('links the neighbours on the album, and nothing past either end', () => {
    const m = model('all-too-well');
    expect(m.previous?.track.trackNumber).toBe(4);
    expect(m.next?.track.trackNumber).toBe(6);
    const first = songs().find((song) => song.era.id === 'red')!;
    expect(songPageModel(first).previous).toBeUndefined();
  });

  it('resolves every connection to a real song page or story page', () => {
    for (const m of models) {
      for (const link of m.connections) {
        if (link.kind === 'song')
          expect(findSong(link.href.slice('/song/'.length)), link.href).toBeDefined();
        else expect(findStory(link.href.slice('/story/'.length))?.kind, link.href).toBe('story');
      }
      expect(m.connections.some((link) => link.href === `/song/${m.song.slug}`)).toBe(false);
    }
    expect(model('all-too-well').connections.map((link) => link.href)).toContain(
      '/song/all-too-well-10-minute-version',
    );
  });

  it('never lists under the stories one the connections already link', () => {
    for (const m of models) {
      const connected = new Set(m.connections.map((link) => link.href));
      expect(connected.size, m.song.slug).toBe(m.connections.length);
      for (const story of m.stories)
        expect(connected.has(`/story/${story.key}`), story.key).toBe(false);
    }
  });

  it('links only stories that have a page of their own', () => {
    const keys = models.flatMap((m) => m.stories.map((story) => story.key));
    expect(keys.length).toBeGreaterThan(100);
    for (const key of new Set(keys)) expect(findStory(key)?.kind, key).toBe('story');
  });
});

describe('song page titles and descriptions', () => {
  it('gives every song a title of its own that leads with the song and fits a result line', () => {
    const titles = models.map(songTitle);
    expect(new Set(titles).size).toBe(titles.length);
    for (const m of models) {
      const title = songTitle(m);
      expect(title.length, title).toBeLessThanOrEqual(MAX_TITLE);
      expect(title.startsWith(`${m.song.track.title} by Taylor Swift`), title).toBe(true);
    }
    expect(songTitle(model('mean'))).toBe(
      'Mean by Taylor Swift: Meaning, Writers and Release Date — Long Live',
    );
    expect(songTitle(model('all-too-well'))).toBe(
      'All Too Well by Taylor Swift: Meaning, Writers and Release Date',
    );
    expect(songTitle(model('we-are-never-ever-getting-back-together'))).toBe(
      'We Are Never Ever Getting Back Together by Taylor Swift: Meaning',
    );
  });

  it('never promises a meaning the page does not print', () => {
    for (const m of models) {
      const says =
        m.about.length +
          m.why.length +
          m.meaning.confirmed.length +
          m.meaning.supported.length +
          m.meaning.fanTheories.length >
        0;
      expect(songTitle(m).includes('Meaning'), m.song.slug).toBe(says);
    }
  });

  it('describes each song with its facts, says fan-made where there is room, and quotes no line', () => {
    const known = knownTitles();
    const descriptions = models.map((m) => songPageMeta(m).description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const description of descriptions) {
      expect(description.length).toBeLessThanOrEqual(156);
      expect(description.length).toBeGreaterThan(60);
      expect(quotedSpans(description, known)).toEqual([]);
    }
    expect(songPageMeta(model('mean')).description).toMatch(
      /^Mean by Taylor Swift\. Track 6 on Speak Now \(2010\), written by Taylor Swift\./,
    );
  });

  it('has a canonical path and a card of its own', () => {
    const meta = songPageMeta(model('all-too-well'));
    expect(meta.path).toBe('/song/all-too-well');
    expect(meta.ogImage.url).toBe(`/api/og?song=${encodeURIComponent('red::5::All Too Well')}`);
  });
});

describe('songPageJsonLd', () => {
  it('describes the page, the recording and the breadcrumb trail, on the canonical host', () => {
    const m = model('all-too-well');
    const graph = songPageJsonLd(m, songPageMeta(m))['@graph'] as Record<string, unknown>[];
    expect(graph[0]).toMatchObject({
      '@type': 'WebPage',
      url: 'https://www.longlivets.com/song/all-too-well',
    });
    expect(graph[1]).toMatchObject({
      '@type': 'MusicRecording',
      name: 'All Too Well',
      datePublished: '2012-10-22',
      byArtist: { name: 'Taylor Swift' },
      inAlbum: { '@type': 'MusicAlbum', name: 'Red' },
      recordingOf: { composer: [{ name: 'Taylor Swift' }, { name: 'Liz Rose' }] },
    });
    const crumbs = (graph[2].itemListElement as { item: string }[]).map((crumb) => crumb.item);
    expect(crumbs).toEqual([
      'https://www.longlivets.com/',
      'https://www.longlivets.com/songs',
      'https://www.longlivets.com/era/red',
      'https://www.longlivets.com/song/all-too-well',
    ]);
  });
});

describe('/songs', () => {
  it('lists every song once, under its album, in career order', () => {
    const albums = songsByAlbum();
    expect(albums.map((album) => album.era.id)).toEqual(
      ERAS.filter((era) => songs().some((song) => song.era.id === era.id)).map((era) => era.id),
    );
    expect(albums.flatMap((album) => album.songs.map((song) => song.slug))).toEqual(
      songs().map((song) => song.slug),
    );
    expect(songsHubMeta().description).toContain(`${songs().length} Taylor Swift songs`);
    expect(songsHubMeta().description.length).toBeLessThanOrEqual(156);
  });
});
