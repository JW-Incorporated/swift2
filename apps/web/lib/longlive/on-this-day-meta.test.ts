import { describe, expect, it } from 'vitest';

import { CANONICAL_ORIGIN } from '../canonical-origin';
import {
  ALL_DAYS,
  QUOTED,
  dayPageModel,
  findDay,
  type DayPageModel,
} from './on-this-day';
import {
  HUB_TITLE,
  dayHolds,
  dayOgCopy,
  dayPageJsonLd,
  dayPageMeta,
  topMoments,
} from './on-this-day-meta';
import { stories } from './story';

// What each On This Day page is called and how it is described to search
// (docs/specs/2026-12-23-on-this-day.md §5 and §6). The date model itself is
// tested in on-this-day.test.ts.

const day = (slug: string) => findDay(slug)!;
const MODELS = ALL_DAYS.map(dayPageModel);

describe('what each page is called', () => {
  const metas = MODELS.map(dayPageMeta);

  it('gives all 366 pages and the hub their own title, canonical and card', () => {
    const titles = new Set([HUB_TITLE, ...metas.map((meta) => meta.title)]);
    expect(titles.size).toBe(367);
    const meta = dayPageMeta(dayPageModel(day('december-13')));
    expect(meta.title).toBe('December 13 in Taylor Swift history — Long Live');
    expect(meta.path).toBe('/on-this-day/december-13');
    expect(meta.ogImage.url).toBe('/api/og?day=december-13');
  });

  it('keeps every description inside a result snippet, labelled fan-made or cut on a word', () => {
    for (const meta of metas) {
      expect(meta.description.length, meta.path).toBeLessThanOrEqual(156);
      expect(meta.description).toMatch(/Fan-made\.$|…$/);
      expect(meta.description).toContain('Taylor Swift');
    }
  });

  it('never leads a description with an unconfirmed headline', () => {
    for (const model of MODELS) {
      const unconfirmed = model.years
        .flatMap((row) => row.moments)
        .filter((m) => m.qualifier)
        .map((m) => m.title);
      const { description } = dayPageMeta(model);
      for (const title of unconfirmed) expect(description).not.toContain(title);
    }
  });

  it('says what a date holds in plain words', () => {
    const base = dayPageModel(day('december-13'));
    const model = (over: Partial<DayPageModel>): DayPageModel => ({ ...base, ...over });
    expect(
      dayHolds(model({ momentCount: 7, nightCount: 2, releaseCount: 1, entryCount: 10, firstYear: 2007, lastYear: 2026 })),
    ).toBe('7 sourced moments, 2 tour nights, and 1 release, from 2007 to 2026');
    expect(
      dayHolds(model({ momentCount: 1, nightCount: 0, releaseCount: 0, entryCount: 1, firstYear: 2019, lastYear: 2019 })),
    ).toBe('1 sourced moment, in 2019');
    expect(
      dayHolds(model({ momentCount: 0, nightCount: 1, releaseCount: 0, entryCount: 1, firstYear: 2011, lastYear: 2011 })),
    ).toBe('1 tour night, in 2011');
  });

  it('puts the moments that mattered most first', () => {
    for (const model of MODELS) {
      const weights = topMoments(model, 5).map((m) =>
        m.significance === 'defining' ? 2 : m.significance === 'notable' ? 1 : 0,
      );
      expect(weights).toEqual([...weights].sort((a, b) => b - a));
    }
  });

  it('prints the date large on the preview card, with fan-made on it', () => {
    const copy = dayOgCopy(dayPageModel(day('december-13')));
    expect(copy.title).toBe('December 13');
    expect(copy.subtitle).toMatch(/sourced moments?.* · fan-made$/);
    const empty = MODELS.find((m) => m.entryCount === 0)!;
    expect(dayOgCopy(empty).subtitle).toBe('Find your birthday in the vault · fan-made');
  });

  it('describes the page to search engines: the collection, its trail and its stories', () => {
    const model = dayPageModel(day('december-13'));
    const graph = dayPageJsonLd(model, dayPageMeta(model))['@graph'] as Record<string, unknown>[];
    expect(graph[0]).toMatchObject({
      '@type': 'CollectionPage',
      url: `${CANONICAL_ORIGIN}/on-this-day/december-13`,
    });
    const list = (graph[0].mainEntity as { itemListElement: { url: string }[] }).itemListElement;
    const unquoted = model.years.flatMap((row) => row.moments).filter((m) => !QUOTED.test(m.title));
    expect(list).toHaveLength(unquoted.length);
    expect(list[0].url).toMatch(new RegExp(`^${CANONICAL_ORIGIN}/story/`));
    const trail = (graph[1].itemListElement as { name: string }[]).map((crumb) => crumb.name);
    expect(trail).toEqual(['Long Live', 'On this day', 'December 13']);
  });

  it('keeps every headline that quotes anything out of the search data, on every date', () => {
    let dropped = 0;
    for (const model of MODELS) {
      const page = dayPageJsonLd(model, dayPageMeta(model))['@graph'] as Record<string, unknown>[];
      const entity = page[0].mainEntity as { numberOfItems: number; itemListElement: { name: string }[] } | undefined;
      const names = entity?.itemListElement.map((item) => item.name) ?? [];
      for (const name of names) expect(QUOTED.test(name), `${model.day.slug}: ${name}`).toBe(false);
      expect(entity?.numberOfItems ?? 0).toBe(names.length);
      dropped += model.momentCount - names.length;
    }
    // The vault does have quoted headlines on dated stories: the filter is doing work.
    expect(dropped).toBeGreaterThan(0);
  });
});
