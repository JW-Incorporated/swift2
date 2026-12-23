import { describe, expect, it } from 'vitest';
import { ERAS } from '@swift2/experience';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '../canonical-origin';
import { findablePaths } from './findable';
import {
  ALL_DAYS,
  MIN_INDEXABLE_ENTRIES,
  QUOTED,
  ON_THIS_DAY_PATH,
  dayCount,
  dayOfDate,
  dayPageModel,
  dayRef,
  findDay,
  hubModel,
  momentDay,
  onThisDayIndexablePaths,
  onThisDayPath,
  pickedDay,
  shiftDay,
  type DayPageModel,
} from './on-this-day';
import { DATED_RELEASES, TOUR_NIGHTS } from './on-this-day-ledger.generated';
import {
  HUB_TITLE,
  dayHolds,
  dayOgCopy,
  dayPageJsonLd,
  dayPageMeta,
  hubMeta,
  topMoments,
} from './on-this-day-meta';
import { findStory, stories, storyKey } from './story';

const day = (slug: string) => findDay(slug)!;
const MODELS = ALL_DAYS.map(dayPageModel);
const slugOf = (iso: string) => dayRef(Number(iso.slice(5, 7)), Number(iso.slice(8, 10)))!.slug;

describe('the 366-date calendar', () => {
  it('has every date of a leap year once, January 1 first', () => {
    expect(ALL_DAYS).toHaveLength(366);
    expect(new Set(ALL_DAYS.map((d) => d.slug)).size).toBe(366);
    expect(ALL_DAYS[0]).toEqual({ month: 1, day: 1, slug: 'january-1', label: 'January 1' });
    expect(ALL_DAYS[365].slug).toBe('december-31');
    expect(day('february-29').label).toBe('February 29');
  });

  it('names a page one way only', () => {
    expect(findDay('december-13')?.label).toBe('December 13');
    for (const wrong of ['December-13', 'december-013', 'dec-13', 'december-32', 'february-30', '12-13', '']) {
      expect(findDay(wrong), wrong).toBeUndefined();
    }
    expect(dayRef(2, 30)).toBeUndefined();
    expect(dayRef(13, 1)).toBeUndefined();
    expect(dayRef(1.5, 1)).toBeUndefined();
  });

  it('steps across month ends and wraps at the year end', () => {
    expect(shiftDay(day('february-28'), 1).slug).toBe('february-29');
    expect(shiftDay(day('march-1'), -1).slug).toBe('february-29');
    expect(shiftDay(day('december-31'), 1).slug).toBe('january-1');
    expect(shiftDay(day('january-1'), -1).slug).toBe('december-31');
  });

  it('reads the UTC date of an instant, not the server zone’s', () => {
    expect(dayOfDate(new Date('2026-12-23T23:59:59Z')).slug).toBe('december-23');
    expect(dayOfDate(new Date('2026-12-24T00:00:00Z')).slug).toBe('december-24');
  });

  it('turns the no-JavaScript form’s query into a date, and nothing else', () => {
    expect(pickedDay('6', '14')?.slug).toBe('june-14');
    expect(pickedDay('2', '30')).toBeUndefined();
    expect(pickedDay('6', undefined)).toBeUndefined();
    expect(pickedDay(['6'], '14')).toBeUndefined();
    expect(pickedDay('6; drop', '14')).toBeUndefined();
  });
});

describe('which moments land on a date', () => {
  it('places a moment only when its day is on record', () => {
    expect(momentDay({ date: '2019-08-26', dateLabel: 'August 26, 2019' })?.slug).toBe('august-26');
    // Known to the month: sorted on the 1st, never "on" the 1st.
    expect(momentDay({ date: '2019-08-01', dateLabel: 'August 2019' })).toBeUndefined();
    expect(momentDay({ date: '2007-04-01', dateLabel: 'Spring 2007' })).toBeUndefined();
  });

  it('lists every day-dated story of the real vault on its own date, once, and no other', () => {
    const dated = stories().filter((item) => momentDay(item));
    expect(dated.length).toBeGreaterThan(700);
    const placed = MODELS.flatMap((model) =>
      model.years.flatMap((row) => row.moments.map((m) => `${model.day.slug}|${row.year}|${m.key}`)),
    );
    expect(placed.sort()).toEqual(
      dated.map((item) => `${slugOf(item.date)}|${item.date.slice(0, 4)}|${storyKey(item)}`).sort(),
    );
  });

  it('links every listed moment to a story page that exists', () => {
    for (const model of MODELS) {
      for (const moment of model.years.flatMap((row) => row.moments)) {
        expect(findStory(moment.key), moment.key).toMatchObject({ kind: 'story' });
      }
    }
  });

  it('never prints a quoted line: a summary that quotes anything is left to the story page', () => {
    const moments = MODELS.flatMap((model) => model.years.flatMap((row) => row.moments));
    const kept = moments.filter((m) => m.summary !== undefined);
    for (const moment of kept) expect(moment.summary, moment.key).not.toMatch(/["“”‘«»]/);
    // Most summaries quote nothing and are printed; the rest keep their headline and link.
    expect(kept.length).toBeGreaterThan(moments.length / 2);
    expect(kept.length).toBeLessThan(moments.length);
    for (const text of ['a “quoted” line', 'she said "yes"', '‘single’ quotes', "'straight' ones"]) {
      expect(QUOTED.test(text), text).toBe(true);
    }
    expect(QUOTED.test('Taylor’s dress and Travis\'s game, plain.')).toBe(false);
  });

  it('never leads a search description with a headline that quotes a line', () => {
    for (const model of MODELS) {
      const quoted = model.years.flatMap((row) => row.moments).filter((m) => QUOTED.test(m.title));
      const { description } = dayPageMeta(model);
      for (const moment of quoted) expect(description, model.day.slug).not.toContain(moment.title);
    }
  });

  it('lists every tour night and release of the ledger on its date', () => {
    expect(MODELS.reduce((n, m) => n + m.nightCount, 0)).toBe(TOUR_NIGHTS.length);
    expect(MODELS.reduce((n, m) => n + m.releaseCount, 0)).toBe(DATED_RELEASES.length);
    const opening = dayPageModel(day(slugOf(TOUR_NIGHTS[0].date)));
    expect(opening.years.flatMap((row) => row.nights)).toContainEqual(TOUR_NIGHTS[0]);
    const debut = dayPageModel(day('october-24'));
    expect(debut.years[0].releases.map((r) => r.title)).toContain('Taylor Swift');
  });
});

describe('a date page’s model', () => {
  it('orders years oldest first and counts what it holds', () => {
    for (const model of MODELS) {
      const years = model.years.map((row) => row.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      expect(model.entryCount).toBe(model.momentCount + model.nightCount + model.releaseCount);
      expect(model.firstYear).toBe(years[0]);
      expect(model.lastYear).toBe(years[years.length - 1]);
    }
  });

  it('themes the page in the era with the most moments, the later era on a tie', () => {
    for (const model of MODELS.filter((m) => m.momentCount > 0)) {
      const tally = new Map<string, number>();
      for (const m of model.years.flatMap((row) => row.moments)) {
        tally.set(m.era.id, (tally.get(m.era.id) ?? 0) + 1);
      }
      const most = Math.max(...tally.values());
      const winners = ERAS.filter((era) => tally.get(era.id) === most);
      expect(model.theme.id, model.day.slug).toBe(winners[winners.length - 1].id);
    }
  });

  it('points an empty date at the nearest dates that hold something, and only an empty one', () => {
    const empty = MODELS.filter((m) => m.entryCount === 0);
    expect(empty.length).toBeGreaterThan(0);
    for (const model of empty) {
      expect(model.years).toEqual([]);
      expect(model.nearest.before!.entries).toBeGreaterThan(0);
      expect(model.nearest.after!.entries).toBeGreaterThan(0);
      expect(dayHolds(model)).toBeUndefined();
    }
    for (const model of MODELS.filter((m) => m.entryCount > 0)) expect(model.nearest).toEqual({});
  });

  it('steps to the day before and the day after', () => {
    const model = dayPageModel(day('december-13'));
    expect([model.previous.slug, model.next.slug]).toEqual(['december-12', 'december-14']);
  });
});

describe('indexing (spec §6)', () => {
  it('indexes a date from three entries up, and only with a moment among them', () => {
    for (const model of MODELS) {
      expect(model.indexable, model.day.slug).toBe(
        model.entryCount >= MIN_INDEXABLE_ENTRIES && model.momentCount > 0,
      );
    }
    expect(MODELS.filter((m) => m.indexable).length).toBeGreaterThan(150);
    expect(MODELS.some((m) => !m.indexable)).toBe(true);
  });

  it('lists the hub and exactly the indexable dates in the sitemap', () => {
    const expected = [
      ON_THIS_DAY_PATH,
      ...MODELS.filter((m) => m.indexable).map((m) => onThisDayPath(m.day.slug)),
    ];
    expect(onThisDayIndexablePaths()).toEqual(expected);
    expect(findablePaths().filter((path) => path.startsWith(ON_THIS_DAY_PATH))).toEqual(expected);
    const urls = sitemap()
      .map((entry) => entry.url)
      .filter((url) => url.includes(ON_THIS_DAY_PATH));
    expect(urls).toEqual(expected.map((path) => `${CANONICAL_ORIGIN}${path}`));
  });

  it('marks the hub as changing daily and a date page as not', () => {
    const entries = sitemap();
    const hub = entries.find((e) => e.url === `${CANONICAL_ORIGIN}${ON_THIS_DAY_PATH}`);
    expect(hub?.changeFrequency).toBe('daily');
    const first = entries.find((e) => e.url.startsWith(`${CANONICAL_ORIGIN}${ON_THIS_DAY_PATH}/`));
    expect(first?.changeFrequency).toBe('monthly');
  });
});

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
    expect(list).toHaveLength(model.momentCount);
    expect(list[0].url).toMatch(new RegExp(`^${CANONICAL_ORIGIN}/story/`));
    const trail = (graph[1].itemListElement as { name: string }[]).map((crumb) => crumb.name);
    expect(trail).toEqual(['Long Live', 'On this day', 'December 13']);
  });
});

describe('the hub', () => {
  const hub = hubModel(day('december-13'));

  it('opens on the date it is given and links all 366', () => {
    expect(hub.today.day.slug).toBe('december-13');
    expect(hub.months).toHaveLength(12);
    expect(hub.months.flatMap((month) => month.days)).toHaveLength(366);
    expect(hub.months[1].days).toHaveLength(29);
    expect(hub.months[11].days[12]).toEqual(dayCount(day('december-13')));
  });

  it('counts the whole vault once', () => {
    expect(hub.totals.nights).toBe(TOUR_NIGHTS.length);
    expect(hub.totals.releases).toBe(DATED_RELEASES.length);
    expect(hub.totals.moments).toBe(stories().filter((item) => momentDay(item)).length);
    expect(hub.totals.daysWithEntries).toBe(MODELS.filter((m) => m.entryCount > 0).length);
    const meta = hubMeta(hub);
    expect(meta.path).toBe('/on-this-day');
    expect(meta.description).toContain(`${hub.totals.moments} sourced moments`);
  });
});
