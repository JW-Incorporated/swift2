import { afterEach, describe, expect, it } from 'vitest';
import { ERAS, setContentGeneratedAtSource } from '@swift2/experience';

import sitemap from './sitemap';
import * as vault from '@/lib/longlive/content-vault.generated';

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

  it('states no lastmod for a page the build stamp says nothing about', () => {
    setContentGeneratedAtSource({ CONTENT_GENERATED_AT: '2026-11-01T12:00:00.000Z' });
    const others = sitemap().filter((e) => e.url !== 'https://www.longlivets.com/');
    expect(others.length).toBeGreaterThanOrEqual(14);
    expect(others.every((e) => !('lastModified' in e) || e.lastModified === undefined)).toBe(true);
  });

  it('omits lastModified when there is no build stamp', () => {
    setContentGeneratedAtSource({});
    expect(sitemap().every((e) => e.lastModified === undefined)).toBe(true);
  });
});
