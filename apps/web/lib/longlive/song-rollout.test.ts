import { describe, expect, it } from 'vitest';

import { findablePaths } from './findable';
import { knownTitles } from './sky';
import { quotedSpans } from './sky-words';
import {
  MIN_INDEXABLE_WORDS,
  MIN_PAGE_WORDS,
  findSong,
  indexableSongPaths,
  isIndexableSong,
  songPageModel,
  songs,
  songsHeldForLater,
} from './song';
import HELD from './song-held-for-later.json';
import { songPageMeta, withoutOpenQuote } from './song-meta';
import { songSources } from './song-sources';

const models = songs().map(songPageModel);

describe('the indexing floor at launch', () => {
  it('indexes a song from MIN_INDEXABLE_WORDS printed words up, and no thinner one', () => {
    expect(MIN_INDEXABLE_WORDS).toBe(300);
    const indexable = models.filter(isIndexableSong);
    expect(indexable.length).toBeGreaterThan(50);
    expect(indexable.length).toBeLessThan(models.length);
    for (const m of indexable) {
      expect(m.words, m.song.slug).toBeGreaterThanOrEqual(MIN_INDEXABLE_WORDS);
      expect(m.sources.length, m.song.slug).toBeGreaterThan(0);
    }
    for (const m of models.filter((other) => !isIndexableSong(other))) {
      expect(songPageMeta(m).indexable, m.song.slug).toBe(false);
    }
  });

  it('lists exactly the indexable song pages, and the song list, in the sitemap', () => {
    const listed = findablePaths().filter((path) => path.startsWith('/song/'));
    expect(listed).toEqual(models.filter(isIndexableSong).map((m) => `/song/${m.song.slug}`));
    expect(indexableSongPaths()).toEqual(listed);
    expect(findablePaths()).toContain('/songs');
  });

  it('knows which pages a wider rollout would add: over the page floor, under the launch floor', () => {
    const held = songsHeldForLater().map(songPageModel);
    expect(held.length).toBeGreaterThan(0);
    for (const m of held) {
      expect(m.words, m.song.slug).toBeGreaterThanOrEqual(MIN_PAGE_WORDS);
      expect(m.words, m.song.slug).toBeLessThan(MIN_INDEXABLE_WORDS);
      expect(isIndexableSong(m), m.song.slug).toBe(false);
    }
  });

  // The list is a record of 2026-12-24 for the change that widens the rollout, not a rule: the
  // guide's words change, so only its names are checked here. `songsHeldForLater()` is the truth.
  it('keeps a dated list of them that names real songs', () => {
    expect(HELD.asOf).toBe('2026-12-24');
    expect(HELD.slugs.length).toBeGreaterThan(0);
    expect(new Set(HELD.slugs).size).toBe(HELD.slugs.length);
    for (const slug of HELD.slugs) expect(findSong(slug), slug).toBeDefined();
  });
});

describe('a song page’s sources', () => {
  it('prints no source name that quotes three words or more', () => {
    const known = knownTitles();
    for (const m of models) {
      for (const source of m.sources) {
        expect(quotedSpans(source.label, known), `${m.song.slug}: ${source.label}`).toEqual([]);
        expect(source.label.length, m.song.slug).toBeGreaterThan(0);
      }
    }
  });

  it('takes the quotation out of a headline used as a source name, and falls back to the outlet', () => {
    const track = {
      ...findSong('mean')!.track,
      sources: [
        {
          name: 'Rolling Stone: "a line of several words" explained',
          url: 'https://www.rollingstone.com/a',
        },
        { name: '"a line of several words"', url: 'https://www.billboard.com/b' },
        { name: 'Billboard: the story of "Mean"', url: 'https://www.billboard.com/c' },
      ],
      discussionSources: [],
      dossier: undefined,
    };
    const labels = songSources(track).map((source) => source.label);
    expect(labels[0]).not.toContain('several words');
    expect(labels[0]).toContain('Rolling Stone');
    expect(labels[1]).not.toContain('several words');
    expect(labels[1]).toMatch(/billboard/i);
    expect(labels[2]).toBe('Billboard: the story of "Mean"');
  });
});

describe('withoutOpenQuote', () => {
  it('cuts a description back to before a quotation it does not close', () => {
    expect(withoutOpenQuote('It followed "We Are Never Ever…')).toBe('It followed…');
    expect(withoutOpenQuote('It followed “We Are Never Ever…')).toBe('It followed…');
    expect(withoutOpenQuote("It sampled 'Out of the…")).toBe('It sampled…');
  });

  it('leaves a closed quotation, an apostrophe and an elision alone', () => {
    for (const text of [
      'It followed "Mean" to radio.',
      'It followed “Mean” to radio.',
      "It sampled 'Question...?' in 2022.",
      "It's the fans' favourite, and she's said so.",
      "'tis the damn season by Taylor Swift. Track 4 on evermore…",
    ]) {
      expect(withoutOpenQuote(text)).toBe(text);
    }
  });

  it('holds on every song page’s description', () => {
    for (const m of models) {
      const description = songPageMeta(m).description;
      expect(withoutOpenQuote(description), m.song.slug).toBe(description);
      expect(description.split('"').length % 2, m.song.slug).toBe(1);
      expect(description.lastIndexOf('“') > description.lastIndexOf('”'), m.song.slug).toBe(false);
      expect(description.startsWith(`${m.song.track.title} by Taylor Swift.`), m.song.slug).toBe(
        true,
      );
    }
  });
});
