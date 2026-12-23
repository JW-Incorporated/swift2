import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RELATIONSHIPS, SINGLE_PERIODS } from '@swift2/experience';
import { SOCIAL_LINKS } from '@swift2/ui/reader/legal/lib/social';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import {
  blankSpacesEntries,
  blankSpacesJsonLd,
  blankSpacesMeta,
  blankSpacesSummary,
  readableDuration,
} from '@/lib/longlive/blank-spaces';
import { HOME_DESCRIPTION, HOME_TITLE, SITE_JSON_LD } from '@/lib/longlive/home-meta';
import { TestHostProvider } from '@/lib/test-host';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, { generateMetadata } from './page';

const html = async () => renderToStaticMarkup(<TestHostProvider>{await Page()}</TestHostProvider>);

describe('the Blank Spaces page', () => {
  it('has its own title, description and canonical, aimed at the dating-timeline search', () => {
    const meta = generateMetadata();
    expect(meta.title).toBe('Taylor Swift Dating Timeline: Who She Dated and When — Long Live');
    expect(meta.description).toMatch(/^Who Taylor Swift has dated, in order: \d+ relationships from Joe Jonas \(2008\) to /);
    expect(String(meta.description).length).toBeLessThanOrEqual(161);
    expect(meta.alternates?.canonical).toBe('/blank-spaces');
    expect(blankSpacesMeta().ogImage.url).toBe('/api/og?lens=love-story');
  });

  it('is in the sitemap once', () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls.filter((url) => url === `${CANONICAL_ORIGIN}/blank-spaces`)).toHaveLength(1);
  });

  it('prints every relationship and every closed single stretch, oldest first, with how long each lasted', () => {
    const entries = blankSpacesEntries();
    const relationships = entries.filter((e) => e.kind === 'relationship');
    expect(relationships.map((e) => e.name)).toEqual(
      [...RELATIONSHIPS].sort((a, b) => a.start.localeCompare(b.start)).map((r) => r.name),
    );
    expect(entries.filter((e) => e.kind === 'single')).toHaveLength(
      SINGLE_PERIODS.filter((s) => s.end !== null).length,
    );
    const jonas = entries.find((e) => e.id === 'rel-jonas')!;
    expect(jonas.span).toBe('July 2008 – October 2008');
    expect(jonas.duration).toBe('3 months');
    expect(jonas.songs).toContain('Forever & Always');
    const ongoing = RELATIONSHIPS.find((r) => r.end === null);
    if (ongoing) {
      const entry = entries.find((e) => e.id === ongoing.id)!;
      expect(entry.span.startsWith('Since ')).toBe(true);
      expect(entry.duration).toBeUndefined();
    }
  });

  it('renders the summary and the timeline as server HTML, fan-made, and never calls a stretch a blank space', async () => {
    const page = await html();
    expect(page).toContain('<h1');
    expect(page).toContain('Taylor Swift’s dating timeline');
    expect(page).toContain(blankSpacesSummary());
    expect(page).toContain('fan-made');
    expect(page).toContain('href="/?lens=love-story"');
    for (const r of RELATIONSHIPS) expect(page).toContain(r.name);
    expect(page).not.toMatch(/\ba blank space\b/i);
    // A single stretch is never named a blank space, in any form ("Blank Space" the song may be listed).
    for (const entry of blankSpacesEntries().filter((e) => e.kind === 'single')) {
      expect(`${entry.name} ${entry.note}`, entry.id).not.toMatch(/blank[\s-]*spaces?/i);
    }
  });

  it('carries structured data with the request nonce: the page, its subject and the trail it prints', async () => {
    const page = await html();
    const open = '<script nonce="test-nonce" type="application/ld+json">';
    expect(page.split(open)).toHaveLength(2);
    const json = JSON.parse(page.slice(page.indexOf(open) + open.length, page.indexOf('</script>')));
    expect(json).toEqual(blankSpacesJsonLd());
    const [collection, trail] = json['@graph'];
    const meta = generateMetadata();
    expect(collection).toMatchObject({
      '@type': 'CollectionPage',
      url: `${CANONICAL_ORIGIN}/blank-spaces`,
      name: meta.title,
      description: meta.description,
      about: { '@type': 'Person', name: 'Taylor Swift' },
    });
    expect(trail.itemListElement.map((item: { name: string; item: string }) => [item.name, item.item])).toEqual([
      ['Long Live', `${CANONICAL_ORIGIN}/`],
      ['Blank Spaces', `${CANONICAL_ORIGIN}/blank-spaces`],
    ]);
    // The trail is the one the page shows, and no one on the timeline is listed as a person.
    expect(page).toContain('<li aria-current="page">Blank Spaces</li>');
    const people = [...JSON.stringify(json).matchAll(/\{"@type":"Person","name":"([^"]+)"/g)].map((m) => m[1]);
    expect(people).toEqual(['Taylor Swift']);
  });

  it('reads durations aloud', () => {
    expect(readableDuration(0)).toBe('under a month');
    expect(readableDuration(1)).toBe('1 month');
    expect(readableDuration(12)).toBe('1 year');
    expect(readableDuration(77)).toBe('6 years 5 months');
  });
});

describe('the home page in a search result', () => {
  it('says it is a Taylor Swift fan site, unofficial and fan-made, under the site’s name', () => {
    expect(HOME_TITLE.startsWith('Long Live: a Taylor Swift fan site')).toBe(true);
    expect(HOME_TITLE.length).toBeLessThanOrEqual(60);
    expect(HOME_DESCRIPTION).toMatch(/unofficial, fan-made Taylor Swift site/);
    expect(HOME_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it('names the site and its own social accounts, exactly the ones the footer links', () => {
    const [site, publisher] = SITE_JSON_LD['@graph'];
    expect(site).toMatchObject({ '@type': 'WebSite', name: 'Long Live', url: `${CANONICAL_ORIGIN}/`, description: HOME_DESCRIPTION });
    expect(publisher).toMatchObject({ '@type': 'Organization', name: 'Long Live', url: `${CANONICAL_ORIGIN}/` });
    const sameAs = (publisher as { sameAs: string[] }).sameAs;
    expect(sameAs).toEqual(SOCIAL_LINKS.map((link) => link.href.replace(/\?.*$/, '')));
    expect(sameAs).toHaveLength(3);
    for (const url of sameAs) {
      expect(url).toMatch(/^https:\/\/(www\.instagram\.com|www\.tiktok\.com|x\.com)\/@?longlivetscom$/);
    }
  });
});
