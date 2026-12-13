import { describe, expect, it } from 'vitest';
import { CURRENT_ERA_ID, ERAS, type ContentItem } from '@swift2/experience';

import { contentForEra } from './content';
import {
  ERA_PAGE_MOMENTS,
  LEADS_ITS_DAY,
  MAX_ERA_PAGE_MOMENTS,
  RECENT_ON_CURRENT_ERA,
  eraPageMoments,
} from './era-page-moments';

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

const milestone = { id: 'm', label: 'L', kind: 'album' } as ContentItem['milestone'];
const onDay = (n: number) =>
  `2013-${String(Math.floor(n / 28) + 1).padStart(2, '0')}-${String((n % 28) + 1).padStart(2, '0')}`;
const keys = (items: ContentItem[], current = false) =>
  eraPageMoments(items, { current }).map((m) => m.key);

describe('eraPageMoments', () => {
  it('keeps milestones, defining and notable moments, drops routine ones, and reads oldest first', () => {
    expect(
      keys([
        item({ id: 'routine', date: '2013-05-01' }),
        item({ id: 'notable', date: '2013-04-01', significance: 'notable' }),
        item({ id: 'defining', date: '2013-03-01', significance: 'defining' }),
        item({ id: 'milestone', date: '2013-02-01', milestone }),
      ]),
    ).toEqual(['milestone', 'defining', 'notable']);
  });

  it('shows one moment per day: the milestone, then defining, then the better-sourced', () => {
    const source = { name: 'S', url: 'https://example.com' };
    expect(
      keys([
        item({ id: 'release-notable', significance: 'notable' }),
        item({ id: 'release-defining', significance: 'defining' }),
        item({ id: 'release-milestone', milestone }),
        item({ id: 'thin', date: '2013-02-01', significance: 'notable', sources: [source] }),
        item({
          id: 'sourced',
          date: '2013-02-01',
          significance: 'notable',
          sources: [source, source],
        }),
      ]),
    ).toEqual(['release-milestone', 'sourced']);
  });

  it('fills spare places with the notable days that cover the widest gaps, not the oldest', () => {
    const early = Array.from({ length: 20 }, (_, i) =>
      item({ id: `early${i}`, date: onDay(i), significance: 'notable' }),
    );
    const picked = keys([
      item({ id: 'open', date: '2012-10-22', milestone }),
      ...early,
      item({ id: 'late-notable', date: '2014-03-01', significance: 'notable' }),
      item({ id: 'close', date: '2014-08-18', milestone }),
    ]);
    expect(picked).toHaveLength(ERA_PAGE_MOMENTS);
    expect(picked[0]).toBe('open');
    expect(picked.at(-1)).toBe('close');
    expect(picked).toContain('late-notable');
  });

  it('never cuts a milestone day to make the twelve, and thins only past the ceiling', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => item({ id: `m${i}`, date: onDay(i * 3), milestone }));
    expect(keys(many(MAX_ERA_PAGE_MOMENTS))).toHaveLength(MAX_ERA_PAGE_MOMENTS);
    const thinned = keys([...many(20), item({ id: 'last', date: '2014-12-01', milestone })]);
    expect(thinned).toHaveLength(MAX_ERA_PAGE_MOMENTS);
    expect(thinned[0]).toBe('m0');
    expect(thinned.at(-1)).toBe('last');
  });

  it('always shows the newest qualifying days of the current era', () => {
    const milestones = Array.from({ length: MAX_ERA_PAGE_MOMENTS + 4 }, (_, i) =>
      item({ id: `m${i}`, date: onDay(i * 3), milestone }),
    );
    const recent = Array.from({ length: RECENT_ON_CURRENT_ERA }, (_, i) =>
      item({ id: `new${i}`, date: `2014-11-0${i + 1}`, significance: 'notable' }),
    );
    const picked = keys([...milestones, ...recent], true);
    expect(picked).toHaveLength(MAX_ERA_PAGE_MOMENTS);
    expect(picked.slice(-RECENT_ON_CURRENT_ERA)).toEqual(recent.map((r) => r.id));
    expect(keys([...milestones, ...recent], false)).not.toContain('new1');
  });

  it('links by the seed slug when there is one, because the id follows the headline', () => {
    expect(
      keys([item({ id: 'vault-red-a-title', slug: 'red-stable', significance: 'defining' })]),
    ).toEqual(['red-stable']);
  });

  it('never lets a sub-confirmed moment read as fact', () => {
    const [rumour, debunked, fact] = eraPageMoments([
      item({ id: 'a', significance: 'defining', confidence: 'reputable_reporting' }),
      item({ id: 'b', date: '2013-01-02', significance: 'defining', confidence: 'disproven' }),
      item({ id: 'c', date: '2013-01-03', significance: 'defining', confidence: 'official' }),
    ]);
    expect(rumour?.qualifier).toBe('Unconfirmed');
    expect(debunked?.qualifier).toBe('Debunked');
    expect(fact?.qualifier).toBeUndefined();
  });
});

describe('eraPageMoments on the real vault', () => {
  const qualifies = (c: ContentItem) =>
    Boolean(c.milestone) || c.significance === 'defining' || c.significance === 'notable';

  it('gives every era an ordered list with no day shown twice', () => {
    for (const era of ERAS) {
      const moments = eraPageMoments(contentForEra(era.id), { current: era.isCurrent });
      const dates = moments.map((m) => m.date);
      expect(moments.length, era.id).toBeLessThanOrEqual(MAX_ERA_PAGE_MOMENTS);
      expect(new Set(dates).size, era.id).toBe(dates.length);
      expect([...dates].sort(), era.id).toEqual(dates);
      expect(new Set(moments.map((m) => m.key)).size, era.id).toBe(moments.length);
    }
  });

  it('shows every milestone and defining day of every era', () => {
    for (const era of ERAS) {
      const items = contentForEra(era.id);
      const shown = new Set(eraPageMoments(items, { current: era.isCurrent }).map((m) => m.date));
      const top = items.filter((c) => c.milestone || c.significance === 'defining');
      for (const c of top) expect(shown.has(c.date), `${era.id} ${c.date} ${c.title}`).toBe(true);
    }
  });

  it('shows every hand-picked moment, so a removed or renamed pick is noticed', () => {
    const shown = ERAS.flatMap((era) =>
      eraPageMoments(contentForEra(era.id), { current: era.isCurrent }).map((m) => m.key),
    );
    for (const slug of LEADS_ITS_DAY) expect(shown, slug).toContain(slug);
  });

  // The first cut sorted oldest-first and sliced, so the end of a long era fell off.
  it('keeps the end of the Midnights era', () => {
    const titles = eraPageMoments(contentForEra('midnights'))
      .map((m) => m.title)
      .join('\n');
    expect(titles).toMatch(/Person of the Year/);
    expect(titles).toMatch(/fourth Album of the Year/);
    expect(titles).toMatch(/Super Bowl LVIII/);
  });

  it('shows the newest qualifying days of the current era', () => {
    const items = contentForEra(CURRENT_ERA_ID);
    const newest = [...new Set(items.filter(qualifies).map((c) => c.date))]
      .sort()
      .slice(-RECENT_ON_CURRENT_ERA);
    const shown = eraPageMoments(items, { current: true }).map((m) => m.date);
    expect(newest).toHaveLength(RECENT_ON_CURRENT_ERA);
    for (const date of newest) expect(shown, date).toContain(date);
  });
});
