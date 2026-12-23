import { describe, expect, it } from 'vitest';
import {
  buildReleases,
  buildTourNights,
  isIsoDay,
  renderModule,
} from './sync-longlive-on-this-day.mjs';
import tourSeed from '../supabase/seed/tours/tours.mjs';
import releaseSeed from '../supabase/seed/releases/releases.mjs';

// The On This Day ledger generator (docs/specs/2026-12-23-on-this-day.md): pure
// normalization, tested so a row with no date, no venue or no source can never
// reach a date page.

const source = { source_url: 'https://example.com/tour', publisher: 'Example' };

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
});

describe('buildReleases', () => {
  it('keeps releases with a full date and a source', () => {
    const out = buildReleases([
      { title: 'Second', kind: 'rerecording', eraSlug: 'the-life-of-a-showgirl', releaseDate: '2025-10-03', sources: [source] },
      { title: 'First', kind: 'album', eraSlug: 'debut', releaseDate: '2006-10-24', sources: [source] },
      { title: 'No day', kind: 'ep', eraSlug: 'debut', releaseDate: '2007-10', sources: [source] },
      { title: 'No source', kind: 'ep', eraSlug: 'debut', releaseDate: '2007-10-14', sources: [] },
    ]);
    expect(out.map((r) => [r.title, r.date, r.eraId, r.kind])).toEqual([
      ['First', '2006-10-24', 'debut', 'album'],
      ['Second', '2025-10-03', 'tloas', 'rerecording'],
    ]);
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
  const releases = buildReleases(releaseSeed.releases);

  it('carries every row of every tour’s date ledger', () => {
    const rows = tourSeed.tours.reduce((n: number, tour: { dates: unknown[] }) => n + tour.dates.length, 0);
    expect(nights).toHaveLength(rows);
    expect(nights.length).toBeGreaterThanOrEqual(594);
    expect(new Set(nights.map((n) => n.tour)).size).toBe(tourSeed.tours.length);
    for (const night of nights) expect(night.source.url).toMatch(/^https:\/\//);
  });

  it('carries every release, each with a source', () => {
    expect(releases).toHaveLength(releaseSeed.releases.length);
    expect(releases.find((r) => r.title === 'Taylor Swift')).toMatchObject({ date: '2006-10-24', eraId: 'debut', kind: 'album' });
    const dates = releases.map((r) => r.date);
    expect(dates).toEqual([...dates].sort());
  });
});
