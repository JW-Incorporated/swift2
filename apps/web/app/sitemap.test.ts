import { afterEach, describe, expect, it } from 'vitest';
import { ERAS, setContentGeneratedAtSource } from '@swift2/experience';

import sitemap from './sitemap';
import * as vault from '@/lib/longlive/content-vault.generated';
import { findableEntries } from '@/lib/longlive/findable';

describe('sitemap', () => {
  afterEach(() => setContentGeneratedAtSource(vault as unknown as Record<string, unknown>));

  it('lists home, desk and support, and no query-param variants', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toEqual(expect.arrayContaining([
      'https://www.longlivets.com/',
      'https://www.longlivets.com/desk',
      'https://www.longlivets.com/support',
    ]));
    expect(urls.some((u) => u.includes('?'))).toBe(false);
  });

  it('lists all twelve /era/<id> pages (#7225)', () => {
    const eraUrls = sitemap().map((e) => e.url).filter((u) => u.includes('/era/'));
    expect(eraUrls).toHaveLength(12);
    expect(eraUrls).toEqual(ERAS.map((era) => `https://www.longlivets.com/era/${era.id}`));
  });

  it('dates the home page with the content build stamp, not the render time', () => {
    setContentGeneratedAtSource({ CONTENT_GENERATED_AT: '2026-11-01T12:00:00.000Z' });
    const home = sitemap().find((e) => e.url === 'https://www.longlivets.com/');
    expect((home?.lastModified as Date).toISOString()).toBe('2026-11-01T12:00:00.000Z');
  });

  // The build stamp is the deploy time. Only `/` may carry it; a story or an era carries the day a
  // story went live, when that is on record (apps/web/lib/longlive/story.test.ts), and never the stamp.
  it('never dates another page with the build stamp', () => {
    setContentGeneratedAtSource({ CONTENT_GENERATED_AT: '2026-11-01T12:00:00.000Z' });
    const others = sitemap().filter((e) => e.url !== 'https://www.longlivets.com/');
    expect(others.length).toBeGreaterThanOrEqual(14);
    for (const entry of others) {
      if (entry.lastModified === undefined) continue;
      expect(entry.url).toMatch(/\/(era|story)\//);
      expect((entry.lastModified as Date).toISOString()).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
    }
    for (const fixed of ['desk', 'support']) {
      expect(others.find((e) => e.url === `https://www.longlivets.com/${fixed}`)?.lastModified).toBeUndefined();
    }
  });

  it('gives each story and era exactly the date the page list holds for it', () => {
    const byUrl = new Map(sitemap().map((e) => [e.url, e.lastModified as Date | undefined]));
    const entries = findableEntries();
    expect(entries.some((e) => e.path.startsWith('/era/') && e.lastModified)).toBe(true);
    expect(entries.some((e) => e.path.startsWith('/story/') && e.lastModified)).toBe(true);
    for (const entry of entries) {
      const date = byUrl.get(`https://www.longlivets.com${entry.path}`);
      expect(date?.toISOString().slice(0, 10), entry.path).toBe(entry.lastModified);
    }
  });

  it('omits the home page date when there is no build stamp', () => {
    setContentGeneratedAtSource({});
    expect(sitemap().find((e) => e.url === 'https://www.longlivets.com/')?.lastModified).toBeUndefined();
  });
});
