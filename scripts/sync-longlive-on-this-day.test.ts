import { describe, expect, it } from 'vitest';
import {
  buildReleases,
  buildTourNights,
  isIsoDay,
  releaseDayProblems,
  renderModule,
} from './sync-longlive-on-this-day.mjs';
import tourSeed from '../supabase/seed/tours/tours.mjs';
import releaseSeed from '../supabase/seed/releases/releases.mjs';
import dayCheck, { CHECKED_ON } from '../supabase/seed/releases/_day-check.mjs';
import { refusedSourceReason } from './lib/refused-outlet-gate.mjs';

// The On This Day ledger generator (docs/specs/2026-12-23-on-this-day.md): pure
// normalization, tested so a row with no date, no venue or no source can never
// reach a date page.

const source = { source_url: 'https://example.com/tour', publisher: 'Example' };
const wiki = { source_url: 'https://en.wikipedia.org/wiki/Example', publisher: 'Wikipedia', source_type: 'wiki' };
const press = { source_url: 'https://press.example/staging', publisher: 'The Press', source_type: 'reputable_press' };
const checked = (day: string) => ({ day, publisher: 'The Press', url: 'https://press.example/out-today', says: 'Out that day.' });

describe('isIsoDay', () => {
  it('accepts a real calendar date and nothing else', () => {
    expect(isIsoDay('2023-03-17')).toBe(true);
    expect(isIsoDay('2024-02-29')).toBe(true);
    for (const bad of ['2023-02-30', '2023-13-01', '2023-3-17', '2023-03', '', null, 20230317]) {
      expect(isIsoDay(bad), String(bad)).toBe(false);
    }
  });
});

describe('buildTourNights', () => {
  const tour = {
    title: 'The Example Tour',
    eraSlug: 'tortured-poets',
    sources: [source],
    dates: [
      { date: '2024-05-10', city: 'Paris', venue: 'La Défense Arena', country: 'France' },
      { date: '2024-05-09', city: 'Paris', venue: 'La Défense Arena', country: 'France' },
      { date: '2024-05', city: 'Lyon', venue: 'Groupama Stadium', country: 'France' },
      { date: '2024-05-11', city: '', venue: 'La Défense Arena', country: 'France' },
      { date: '2024-05-12', city: 'Paris', venue: ' ', country: 'France' },
    ],
  };

  it('keeps dated rows with a city and a venue, oldest first, under the mapped era', () => {
    expect(buildTourNights([tour])).toEqual([
      { date: '2024-05-09', tour: 'The Example Tour', eraId: 'ttpd', city: 'Paris', venue: 'La Défense Arena', country: 'France', source: { name: 'Example', url: 'https://example.com/tour' } },
      { date: '2024-05-10', tour: 'The Example Tour', eraId: 'ttpd', city: 'Paris', venue: 'La Défense Arena', country: 'France', source: { name: 'Example', url: 'https://example.com/tour' } },
    ]);
  });

  it('prints nothing from a tour with no cited source', () => {
    expect(buildTourNights([{ ...tour, sources: [] }])).toEqual([]);
    expect(buildTourNights([{ ...tour, sources: [{ publisher: 'No link' }] }])).toEqual([]);
    expect(buildTourNights(undefined)).toEqual([]);
  });

  it('cites the table the nights were copied from, the first source, not a press piece about the staging', () => {
    const [night] = buildTourNights([{ ...tour, sources: [wiki, press] }]);
    expect(night.source).toEqual({ name: 'Wikipedia', url: wiki.source_url });
  });
});

describe('buildReleases', () => {
  const rows = [
    { slug: 'second', title: 'Second', kind: 'rerecording', eraSlug: 'the-life-of-a-showgirl', releaseDate: '2025-10-03', sources: [wiki, press] },
    { slug: 'first', title: 'First', kind: 'album', eraSlug: 'debut', releaseDate: '2006-10-24', sources: [wiki] },
    { slug: 'no-day', title: 'No day', kind: 'ep', eraSlug: 'debut', releaseDate: '2007-10', sources: [wiki] },
    { slug: 'unchecked', title: 'Unchecked', kind: 'ep', eraSlug: 'debut', releaseDate: '2007-10-14', sources: [wiki, press] },
    { slug: 'disputed', title: 'Disputed', kind: 'live', eraSlug: 'debut', releaseDate: '2023-02-14', sources: [wiki, press] },
    { slug: 'wiki-checked', title: 'Wiki checked', kind: 'ep', eraSlug: 'debut', releaseDate: '2008-01-15', sources: [wiki] },
    { slug: 'moved', title: 'Moved', kind: 'deluxe', eraSlug: 'debut', releaseDate: '2022-10-22', sources: [wiki, press] },
  ];
  const check = {
    second: checked('2025-10-03'),
    first: checked('2006-10-24'),
    'no-day': checked('2007-10-01'),
    disputed: { unconfirmed: 'two sources, two days' },
    'wiki-checked': { ...checked('2008-01-15'), url: 'https://en.wikipedia.org/wiki/Example' },
    moved: checked('2022-10-21'),
  };

  it('prints a release only when its day is checked, and cites the source the check names', () => {
    const out = buildReleases(rows, check);
    expect(out.map((r) => [r.title, r.date, r.eraId, r.kind])).toEqual([
      ['First', '2006-10-24', 'debut', 'album'],
      ['Second', '2025-10-03', 'tloas', 'rerecording'],
    ]);
    for (const release of out) expect(release.source).toEqual({ name: 'The Press', url: 'https://press.example/out-today' });
  });

  it('prints nothing with no day check at all', () => {
    expect(buildReleases(rows, undefined)).toEqual([]);
    expect(buildReleases(undefined, check)).toEqual([]);
  });
});

describe('releaseDayProblems', () => {
  const row = { slug: 'three-am', title: 'Three AM', releaseDate: '2022-10-22' };

  it('names a release whose seed day is not the day that was checked', () => {
    expect(releaseDayProblems([row], { 'three-am': checked('2022-10-21') })).toEqual([
      'three-am: releases.mjs says 2022-10-22, but the day checked against The Press is 2022-10-21',
    ]);
    expect(releaseDayProblems([row], { 'three-am': checked('2022-10-22') })).toEqual([]);
  });

  it('refuses a check that rests on Wikipedia or has no day, and one for a release that does not exist', () => {
    const wikiOnly = { ...checked('2022-10-22'), url: 'https://en.wikipedia.org/wiki/Midnights' };
    expect(releaseDayProblems([row], { 'three-am': wikiOnly })).toHaveLength(1);
    expect(releaseDayProblems([row], { 'three-am': { publisher: 'The Press', url: 'https://press.example/x' } })).toHaveLength(1);
    expect(releaseDayProblems([row], { gone: checked('2022-10-22') })).toEqual(['gone: checked in _day-check.mjs but not a release in releases.mjs']);
  });

  it('lets an unchecked or unconfirmed release pass: it is simply not printed', () => {
    expect(releaseDayProblems([row], {})).toEqual([]);
    expect(releaseDayProblems([row], { 'three-am': { unconfirmed: 'no source settles it' } })).toEqual([]);
  });
});

describe('renderModule', () => {
  it('emits both tables as typed TypeScript, strings escaped', () => {
    const nights = buildTourNights([
      { title: 'A "quoted" tour', eraSlug: 'red', sources: [source], dates: [{ date: '2013-03-13', city: 'Omaha', venue: 'CenturyLink Center', country: 'United States' }] },
    ]);
    const out = renderModule({ nights, releases: [] });
    expect(out).toContain('export const TOUR_NIGHTS: TourNight[] = [');
    expect(out).toContain('export const DATED_RELEASES: DatedRelease[] = [');
    expect(out).toContain('tour: "A \\"quoted\\" tour"');
    expect(out).toContain('GENERATED FILE');
  });
});

describe('the real seeds', () => {
  const nights = buildTourNights(tourSeed.tours);
  const releases = buildReleases(releaseSeed.releases, dayCheck);
  const entries = dayCheck as Record<string, { day?: string; publisher?: string; url?: string; says?: string; unconfirmed?: string }>;

  it('carries every row of every tour’s date ledger', () => {
    const rows = tourSeed.tours.reduce((n: number, tour: { dates: unknown[] }) => n + tour.dates.length, 0);
    expect(nights).toHaveLength(rows);
    expect(nights.length).toBeGreaterThanOrEqual(594);
    expect(new Set(nights.map((n) => n.tour)).size).toBe(tourSeed.tours.length);
    for (const night of nights) expect(night.source.url).toMatch(/^https:\/\//);
  });

  it('has a day check for every release, and the seed agrees with each one', () => {
    expect(CHECKED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(entries).sort()).toEqual(releaseSeed.releases.map((r: { slug: string }) => r.slug).sort());
    expect(releaseDayProblems(releaseSeed.releases, dayCheck)).toEqual([]);
  });

  it('cites each printed release to a named source that is not Wikipedia and not a refused outlet', () => {
    const unconfirmed = Object.keys(entries).filter((slug) => entries[slug].unconfirmed).sort();
    expect(unconfirmed).toEqual(['lover-live-from-paris', 'napster-live']);
    expect(releases).toHaveLength(releaseSeed.releases.length - unconfirmed.length);
    for (const release of releases) {
      expect(release.source.url, release.title).toMatch(/^https:\/\//);
      expect(release.source.url, release.title).not.toMatch(/wikipedia\.org/);
      expect(release.source.name, release.title).not.toBe('Source');
      expect(refusedSourceReason({ publisher: release.source.name, source_url: release.source.url }, 'source_url'), release.title).toBeNull();
    }
    for (const entry of Object.values(entries)) expect(entry.says ?? '', entry.url).not.toMatch(/["“”]/);
    expect(releases.find((r) => r.title === 'Taylor Swift')).toMatchObject({ date: '2006-10-24', eraId: 'debut', kind: 'album' });
    const dates = releases.map((r) => r.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('dates the 3am Edition the same day as Midnights: 3 a.m. Eastern on October 21, 2022', () => {
    const midnights = releases.filter((r) => r.title.startsWith('Midnights') && r.date.startsWith('2022'));
    expect(midnights.map((r) => [r.title, r.date])).toEqual([
      ['Midnights', '2022-10-21'],
      ['Midnights (3am Edition)', '2022-10-21'],
    ]);
  });
});
