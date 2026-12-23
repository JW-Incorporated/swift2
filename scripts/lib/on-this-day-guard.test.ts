import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertLedgerAgreesWithStories,
  loadStories,
  releaseConflicts,
  storyDay,
  tourConflicts,
  words,
} from './on-this-day-guard.mjs';
import { buildReleases, buildTourNights } from '../sync-longlive-on-this-day.mjs';
import tourSeed from '../../supabase/seed/tours/tours.mjs';
import releaseSeed from '../../supabase/seed/releases/releases.mjs';
import dayCheck from '../../supabase/seed/releases/_day-check.mjs';

// The check that stops the build when the date ledger and a vault story date
// one event two ways (docs/specs/2026-12-23-on-this-day.md §11).

const story = (over: Record<string, unknown>) => ({
  slug: 'a-story',
  title: 'A story',
  category: 'release',
  year: 2022,
  month: 10,
  day: 21,
  ...over,
});

const RELEASES = [
  { title: 'Midnights', date: '2022-10-21' },
  { title: 'Midnights (3am Edition)', date: '2022-10-22' },
  { title: 'Red', date: '2012-10-22' },
  { title: "Red (Taylor's Version)", date: '2021-11-12' },
];

describe('words and storyDay', () => {
  it('matches whole words only, and a possessive is another word', () => {
    expect(words('Midnights (3am Edition)')).toBe(' midnights 3am edition ');
    expect(words("evermore's surprise")).toBe(' evermores surprise ');
    expect(words('Zürich')).toBe(' zurich ');
  });

  it('reads a full real day and nothing else', () => {
    expect(storyDay({ year: 2022, month: 10, day: 21 })).toBe('2022-10-21');
    expect(storyDay({ year: 2022, month: 10 })).toBeNull();
    expect(storyDay({ year: 2023, month: 2, day: 30 })).toBeNull();
    expect(storyDay(undefined)).toBeNull();
  });
});

describe('releaseConflicts', () => {
  it('catches the 3am Edition filed a day apart from the story about it', () => {
    const found = releaseConflicts(RELEASES, [story({ slug: 'three-am', title: 'Midnights (3am Edition) surprises fans with 7 more songs' })]);
    expect(found).toEqual([
      { kind: 'release', slug: 'three-am', title: 'Midnights (3am Edition) surprises fans with 7 more songs', storyDay: '2022-10-21', ledger: 'Midnights (3am Edition)', ledgerDay: '2022-10-22' },
    ]);
  });

  it('is quiet when the days agree, and reads the longest title, not the album inside it', () => {
    expect(releaseConflicts(RELEASES, [story({ title: 'Midnights arrives' })])).toEqual([]);
    const tv = story({ title: "Red (Taylor's Version) is here", year: 2021, month: 11, day: 12 });
    expect(releaseConflicts(RELEASES, [tv])).toEqual([]);
  });

  it('leaves alone an announcement weeks earlier, another category, a story with no day and a listed exception', () => {
    const announced = story({ title: 'Red announced live from her living room', year: 2012, month: 8, day: 13 });
    const music = story({ title: 'On Good Morning America, one day after Red', category: 'music', year: 2012, month: 10, day: 23 });
    const undated = story({ title: 'Red is out', year: 2012, month: 10, day: undefined });
    const dayBefore = story({ slug: 'eve', title: 'Red: the listening party', year: 2012, month: 10, day: 21 });
    expect(releaseConflicts(RELEASES, [announced, music, undated])).toEqual([]);
    expect(releaseConflicts(RELEASES, [dayBefore])).toHaveLength(1);
    expect(releaseConflicts(RELEASES, [dayBefore], new Map([['eve', 'a party the night before']]))).toEqual([]);
  });

  it('does not judge a release that is kept off the date pages, but still lets it claim its title', () => {
    const releases = [
      { title: 'Lover', date: '2019-08-23' },
      { title: 'Lover (Live from Paris)', date: null },
    ];
    const paris = story({ title: 'Lover (Live from Paris) goes on sale', year: 2019, month: 8, day: 22 });
    expect(releaseConflicts(releases, [paris])).toEqual([]);
  });
});

describe('tourConflicts', () => {
  const nights = [
    { date: '2023-03-17', tour: 'The Eras Tour', city: 'Glendale', venue: 'State Farm Stadium' },
    { date: '2023-03-18', tour: 'The Eras Tour', city: 'Glendale', venue: 'State Farm Stadium' },
  ];
  const tourStory = (over: Record<string, unknown>) => story({ category: 'tour', year: 2023, month: 3, day: 17, ...over });

  it('catches a tour story about a city filed on a day the tour was not there', () => {
    const found = tourConflicts(nights, [tourStory({ slug: 'opening', title: 'The Eras Tour opens in Glendale', day: 16 })]);
    expect(found).toEqual([
      { kind: 'tour', slug: 'opening', title: 'The Eras Tour opens in Glendale', storyDay: '2023-03-16', ledger: 'The Eras Tour, Glendale (State Farm Stadium)', ledgerDay: '2023-03-17' },
    ]);
  });

  it('is quiet on a night the ledger has, by city or by venue, and outside the window', () => {
    expect(tourConflicts(nights, [tourStory({ title: 'The Eras Tour opens in Glendale' })])).toEqual([]);
    expect(tourConflicts(nights, [tourStory({ title: 'Night two at State Farm Stadium', day: 18 })])).toEqual([]);
    expect(tourConflicts(nights, [tourStory({ title: 'Glendale renames itself Swift City', day: 13 })])).toEqual([]);
    expect(tourConflicts(nights, [tourStory({ title: 'A dress fitting in Glendale', category: 'fashion', day: 16 })])).toEqual([]);
  });
});

describe('assertLedgerAgreesWithStories', () => {
  it('throws with the story, both days and what to do', () => {
    const run = () =>
      assertLedgerAgreesWithStories({
        releases: RELEASES,
        nights: [],
        stories: [story({ slug: 'three-am', title: 'Midnights (3am Edition) surprises fans' })],
      });
    expect(run).toThrow(/story "three-am".*filed on 2022-10-21.*Midnights \(3am Edition\) 2022-10-22/s);
    expect(run).toThrow(/DIFFERENT_EVENT/);
  });

  it('passes on the real seeds: no release or tour night contradicts a vault story', async () => {
    const stories = await loadStories(path.resolve(__dirname, '../../supabase/seed/content'));
    expect(stories.length).toBeGreaterThan(800);
    const printed = new Map(buildReleases(releaseSeed.releases, dayCheck).map((r) => [r.title, r.date]));
    const releases = releaseSeed.releases.map((r: { title: string }) => ({ title: r.title, date: printed.get(r.title) ?? null }));
    expect(() => assertLedgerAgreesWithStories({ releases, nights: buildTourNights(tourSeed.tours), stories })).not.toThrow();
    // The check has something to chew on: release stories do name ledger releases.
    const sameDay = stories.filter(
      (s) => s.category === 'release' && releases.some((r: { title: string; date: string | null }) => r.date === storyDay(s) && words(s.title).includes(words(r.title))),
    );
    expect(sameDay.length).toBeGreaterThanOrEqual(8);
  });
});
