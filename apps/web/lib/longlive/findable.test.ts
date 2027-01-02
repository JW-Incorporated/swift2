import { describe, expect, it } from 'vitest';
import { ERAS } from '@swift2/experience';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { contentForEra } from './content';
import {
  eraPageJsonLd,
  eraPageMeta,
  eraPageModel,
  eraPath,
  eraPhrase,
  findEra,
  findablePaths,
  indefiniteArticle,
} from './findable';

const metas = ERAS.map((era) => ({ era, meta: eraPageMeta(era) }));
/** U+FFFD, or UTF-8 read as Latin-1 (the two usual shapes of a mis-saved dash or accent). */
const DAMAGED_TEXT = /\uFFFD|\u00E2\u20AC|\u00C3[\u0080-\u00BF]/;

describe('findable pages: every page is distinct and worth indexing', () => {
  it('gives every era a unique title that names the era and its years', () => {
    expect(new Set(metas.map(({ meta }) => meta.title)).size).toBe(ERAS.length);
    for (const { era, meta } of metas) {
      expect(meta.title).toContain(era.yearLabel);
      expect(meta.title).toContain(eraPhrase(era));
      expect(meta.title).toMatch(/^Taylor Swift’s .+ — Long Live$/);
      // Long titles get cut in a results page; 70 leaves the era name and years whole.
      expect(meta.title.length).toBeLessThanOrEqual(70);
    }
  });

  it('gives every era a unique description of a useful length', () => {
    expect(new Set(metas.map(({ meta }) => meta.description)).size).toBe(ERAS.length);
    for (const { era, meta } of metas) {
      // What the page holds comes first, in the hero's own words, before the tagline.
      expect(meta.description.startsWith(`Taylor Swift’s ${eraPhrase(era)}, ${era.yearLabel}: ${contentForEra(era.id).length} sourced moments`), era.id).toBe(true);
      expect(meta.description, era.id).toMatch(/-song track guide, fan-made\. /);
      expect(meta.description.length).toBeGreaterThanOrEqual(110);
      expect(meta.description.length).toBeLessThanOrEqual(156);
    }
  });

  it('gives every era its own canonical path and share image', () => {
    for (const { era, meta } of metas) {
      expect(meta.path).toBe(`/era/${era.id}`);
      expect(meta.ogImage.url).toBe(`/api/og?era=${era.id}`);
      expect(meta.ogImage.alt).toContain(era.name);
    }
  });

  it('names the debut era without repeating her name', () => {
    expect(eraPageMeta(findEra('debut')!).title).toBe(
      'Taylor Swift’s debut era (2006–2008) — Long Live',
    );
    expect(eraPhrase(findEra('ttpd')!)).toBe('Tortured Poets Department era');
  });

  it('has enough on every era page to be more than a doorway', () => {
    for (const era of ERAS) {
      const model = eraPageModel(era);
      expect(model.momentCount, era.id).toBeGreaterThan(0);
      expect(model.moments.length, era.id).toBeGreaterThanOrEqual(2);
      expect(model.tracks.length, era.id).toBeGreaterThan(0);
      expect(era.intro.length, era.id).toBeGreaterThan(80);
    }
  });

  // packages/experience/src/eras.ts once carried a dash saved in the wrong
  // encoding, and it reached a page title, description and structured data.
  it('carries no damaged characters into a title, description, page model or structured data', () => {
    for (const { era, meta } of metas) {
      const model = eraPageModel(era);
      const text = JSON.stringify([meta, model, eraPageJsonLd(model, meta)]);
      expect(text, era.id).not.toMatch(DAMAGED_TEXT);
    }
  });
});

describe('findable pages: sitemap completeness', () => {
  const urls = sitemap().map((entry) => entry.url);

  it('lists every findable path exactly once, and one per era', () => {
    // The eras come first, then the Blank Spaces timeline, the Sky, On This Day
    // (on-this-day.test.ts), the daily game, then the song list and the song pages (song.test.ts);
    // the story pages after them are checked in story.test.ts.
    expect(findablePaths().slice(0, ERAS.length)).toEqual(ERAS.map((era) => eraPath(era.id)));
    expect(findablePaths()[ERAS.length]).toBe('/blank-spaces');
    expect(findablePaths()[ERAS.length + 1]).toBe('/sky');
    const rest = findablePaths().slice(ERAS.length + 2);
    const dates = rest.filter((path) => path.startsWith('/on-this-day'));
    expect(dates[0]).toBe('/on-this-day');
    expect(rest.slice(0, dates.length)).toEqual(dates);
    expect(rest[dates.length]).toBe('/daily');
    expect(rest[dates.length + 1]).toBe('/songs');
    const after = rest.slice(dates.length + 2);
    const songPages = after.filter((path) => path.startsWith('/song/'));
    expect(songPages.length).toBeGreaterThan(0);
    expect(after.slice(0, songPages.length)).toEqual(songPages);
    expect(after.slice(songPages.length).every((path) => path.startsWith('/story/'))).toBe(true);
    for (const path of findablePaths()) {
      expect(urls.filter((url) => url === `${CANONICAL_ORIGIN}${path}`)).toHaveLength(1);
    }
    expect(urls.filter((url) => url.startsWith(`${CANONICAL_ORIGIN}/era/`))).toHaveLength(
      ERAS.length,
    );
  });

  it('lists no URL twice, and only canonical-host paths without a query', () => {
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      expect(url.startsWith(`${CANONICAL_ORIGIN}/`)).toBe(true);
      expect(url).not.toMatch(/[?#]/);
    }
  });
});

describe('findEra', () => {
  it('resolves real ids only', () => {
    expect(findEra('red')?.name).toBe('Red');
    for (const id of ['nope', '', 'RED', 'constructor', '__proto__', 'red/'])
      expect(findEra(id)).toBeUndefined();
  });
});

describe('eraPageModel', () => {
  it('walks the eras in career order', () => {
    const first = eraPageModel(ERAS[0]!);
    const last = eraPageModel(ERAS[ERAS.length - 1]!);
    expect(first.previous).toBeUndefined();
    expect(first.next?.id).toBe(ERAS[1]!.id);
    expect(first.position).toBe(1);
    expect(last.next).toBeUndefined();
    expect(last.previous?.id).toBe(ERAS[ERAS.length - 2]!.id);
    expect(last.position).toBe(last.total);
  });

  it('counts the era’s real moments', () => {
    expect(eraPageModel(findEra('fearless')!).momentCount).toBe(contentForEra('fearless').length);
  });

  // Red and Fearless are numbered as their Taylor's Version albums, where one
  // track is an alternate take with no row. The page says so instead of
  // showing a count and a last number that disagree.
  it('accounts for every album track number: a row, or a named gap', () => {
    for (const era of ERAS) {
      const { tracks, trackGaps } = eraPageModel(era);
      const numbers = tracks.map((track) => track.trackNumber);
      expect(
        numbers.every((n) => typeof n === 'number'),
        era.id,
      ).toBe(true);
      expect(new Set(numbers).size, era.id).toBe(tracks.length);
      const highest = Math.max(...(numbers as number[]));
      expect(tracks.length + trackGaps.length, era.id).toBe(highest);
      for (const gap of trackGaps) expect(numbers, era.id).not.toContain(gap);
    }
    expect(eraPageModel(findEra('red')!).trackGaps).toEqual([20]);
    expect(eraPageModel(findEra('lover')!).trackGaps).toEqual([]);
  });
});

describe('indefiniteArticle', () => {
  it('reads the count aloud', () => {
    for (const n of [8, 11, 18, 80, 85, 800, 11_000, 18_000])
      expect(indefiniteArticle(n), String(n)).toBe('an');
    for (const n of [1, 5, 10, 12, 17, 19, 21, 100, 110, 180, 181, 1100])
      expect(indefiniteArticle(n), String(n)).toBe('a');
  });
});

describe('eraPageJsonLd', () => {
  it('describes the page, its breadcrumb and the album, on the canonical host', () => {
    const era = findEra('red')!;
    const graph = eraPageJsonLd(eraPageModel(era), eraPageMeta(era))['@graph'] as Record<
      string,
      unknown
    >[];
    const [page, crumbs] = graph;
    expect(page).toMatchObject({
      '@type': 'CollectionPage',
      url: 'https://www.longlivets.com/era/red',
      about: { '@type': 'MusicAlbum', name: 'Red', byArtist: { name: 'Taylor Swift' } },
    });
    expect(crumbs).toMatchObject({ '@type': 'BreadcrumbList' });
    expect((crumbs!.itemListElement as { item: string }[]).map((c) => c.item)).toEqual([
      'https://www.longlivets.com/',
      'https://www.longlivets.com/era/red',
    ]);
  });
});
