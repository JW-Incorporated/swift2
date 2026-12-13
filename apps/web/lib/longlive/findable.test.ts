import { describe, expect, it } from 'vitest';
import { ERAS, type ContentItem } from '@swift2/experience';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { contentForEra } from './content';
import {
  eraPageJsonLd,
  eraPageMeta,
  eraPageModel,
  eraPageMoments,
  eraPath,
  eraPhrase,
  findEra,
  findablePaths,
} from './findable';

const metas = ERAS.map((era) => ({ era, meta: eraPageMeta(era) }));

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
      expect(meta.description.startsWith(`${era.yearLabel}: `)).toBe(true);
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
});

describe('findable pages: sitemap completeness', () => {
  const urls = sitemap().map((entry) => entry.url);

  it('lists every findable path exactly once, and one per era', () => {
    expect(findablePaths()).toEqual(ERAS.map((era) => eraPath(era.id)));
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
});

describe('eraPageMoments', () => {
  const item = (over: Partial<ContentItem>): ContentItem =>
    ({
      id: 'x',
      eraId: 'red',
      date: '2013-01-01',
      dateLabel: 'January 2013',
      title: 'T',
      summary: 'S',
      body: [],
      tags: [],
      images: [],
      ...over,
    }) as ContentItem;

  it('leads with milestones and defining moments, drops routine ones, and reads oldest first', () => {
    const moments = eraPageMoments([
      item({ id: 'routine', date: '2013-05-01' }),
      item({ id: 'notable', date: '2013-04-01', significance: 'notable' }),
      item({ id: 'defining', date: '2013-03-01', significance: 'defining' }),
      item({
        id: 'milestone',
        date: '2013-02-01',
        milestone: { id: 'm', label: 'L', kind: 'album' },
      }),
    ]);
    expect(moments.map((m) => m.key)).toEqual(['milestone', 'defining', 'notable']);
  });

  it('caps the list, keeping the highest-ranked moments', () => {
    const notable = Array.from({ length: 20 }, (_, i) =>
      item({
        id: `n${i}`,
        date: `2013-01-${String(i + 1).padStart(2, '0')}`,
        significance: 'notable',
      }),
    );
    const moments = eraPageMoments([
      ...notable,
      item({ id: 'late-defining', date: '2014-06-01', significance: 'defining' }),
    ]);
    expect(moments).toHaveLength(12);
    expect(moments.at(-1)?.key).toBe('late-defining');
  });

  it('links by the seed slug when there is one, because the id follows the headline', () => {
    expect(
      eraPageMoments([
        item({ id: 'vault-red-a-title', slug: 'red-stable', significance: 'defining' }),
      ])[0]?.key,
    ).toBe('red-stable');
  });

  it('never lets a sub-confirmed moment read as fact', () => {
    const [rumour, debunked, fact] = eraPageMoments([
      item({
        id: 'a',
        date: '2013-01-01',
        significance: 'defining',
        confidence: 'reputable_reporting',
      }),
      item({ id: 'b', date: '2013-01-02', significance: 'defining', confidence: 'disproven' }),
      item({ id: 'c', date: '2013-01-03', significance: 'defining', confidence: 'official' }),
    ]);
    expect(rumour?.qualifier).toBe('Unconfirmed');
    expect(debunked?.qualifier).toBe('Debunked');
    expect(fact?.qualifier).toBeUndefined();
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
