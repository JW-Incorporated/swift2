import { describe, expect, it, vi } from 'vitest';
import { evaluateCurrentItemQuality } from '@swift2/shared';
import {
  bestSourceForImage,
  extractPageImage,
  fetchPageImage,
  isAllowedImageHost,
  resolveFallbackImage,
  resolveImageUrl,
} from './image-resolve';
import { resetRunStats, runStats } from '../run-stats';
import type { ClusterSource } from './write-knowledge';

describe('isAllowedImageHost', () => {
  it('accepts a host on CONFIG.hostAllowlist', () => {
    expect(isAllowedImageHost('https://www.billboard.com/photo.jpg')).toBe(true);
  });

  it('accepts a host on PHOTO_HOST_LEGACY (the grandfathered set)', () => {
    expect(isAllowedImageHost('https://storage.googleapis.com/some/bucket/photo.jpg')).toBe(true);
  });

  it.each([
    'https://www.taylorswift.com/wp-content/photo.jpg',
    'https://cdn.shopify.com/s/files/1/0011/4651/9637/files/photo.jpg',
  ])('accepts a reviewed official image host: %s', (url) => {
    expect(isAllowedImageHost(url)).toBe(true);
  });

  it("rejects another store's Shopify image", () => {
    expect(isAllowedImageHost('https://cdn.shopify.com/s/files/1/9999/9999/9999/files/photo.jpg')).toBe(false);
  });

  it('rejects a host on neither list', () => {
    expect(isAllowedImageHost('https://evil-cdn.example.com/photo.jpg')).toBe(false);
  });

  it('rejects an unparseable URL', () => {
    expect(isAllowedImageHost('not a url')).toBe(false);
  });
});

describe('extractPageImage', () => {
  it('prefers og:image over twitter:image', () => {
    const html =
      '<meta name="twitter:image" content="https://t.example/t.jpg"><meta content="https://og.example/og.jpg" property="og:image">';
    expect(extractPageImage(html, 'https://news.example.com/a1')).toBe('https://og.example/og.jpg');
  });

  it('falls back to twitter:image when og:image is absent', () => {
    const html = '<meta name="twitter:image" content="https://t.example/t.jpg">';
    expect(extractPageImage(html, 'https://news.example.com/a1')).toBe('https://t.example/t.jpg');
  });

  it('resolves a relative image URL against the page URL', () => {
    const html = '<meta property="og:image" content="/img/og.jpg?a=1&amp;b=2">';
    expect(extractPageImage(html, 'https://news.example.com/a1')).toBe(
      'https://news.example.com/img/og.jpg?a=1&b=2',
    );
  });

  it('decodes the numeric &#038; ampersand WordPress/PMC pages emit', () => {
    const html = '<meta property="og:image" content="https://variety.com/i.jpg?w=1000&#038;h=563&#038;crop=1">';
    expect(extractPageImage(html, 'https://variety.com/a1')).toBe(
      'https://variety.com/i.jpg?w=1000&h=563&crop=1',
    );
  });

  it('returns null when neither tag exists', () => {
    expect(extractPageImage('<meta property="og:title" content="X">', 'https://news.example.com/a1')).toBeNull();
  });
});

function htmlResponse(html: string): Response {
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

describe('fetchPageImage', () => {
  it('returns the og:image found in the page', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://cdn.example.com/og.jpg">'),
    );
    const image = await fetchPageImage('https://news.example.com/a1', fetchImpl as unknown as typeof fetch);
    expect(image).toBe('https://cdn.example.com/og.jpg');
  });

  it('returns null on a non-OK response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    expect(await fetchPageImage('https://news.example.com/a1', fetchImpl as unknown as typeof fetch)).toBeNull();
  });

  it('returns null on a non-HTML response', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await fetchPageImage('https://news.example.com/a1', fetchImpl as unknown as typeof fetch)).toBeNull();
  });

  it('returns null (never throws) on a network failure', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('network down'));
    await expect(
      fetchPageImage('https://news.example.com/a1', fetchImpl as unknown as typeof fetch),
    ).resolves.toBeNull();
  });
});

const sources: ClusterSource[] = [
  { outletName: 'Fan Blog', url: 'https://fanblog.example/x', tier: 'fan' },
  { outletName: 'Billboard', url: 'https://www.billboard.com/x', tier: 'established' },
  { outletName: 'Official', url: 'https://taylorswift.com/x', tier: 'official' },
];

const qualityInput = (imageUrl: string | undefined) => ({
  headline: 'Critical official announcement',
  summary:
    'Taylor Swift published an official and time-sensitive announcement for fans around the world today. The verified source provides the primary account and a usable editorial image.',
  detail: Array(60).fill('detail').join(' '),
  imageUrl,
  redlineOk: true,
});

describe('bestSourceForImage', () => {
  it('picks the highest-tier source', () => {
    expect(bestSourceForImage(sources)?.outletName).toBe('Official');
  });

  it('never picks a news.google redirect', () => {
    const onlyGoogle: ClusterSource[] = [
      { outletName: 'Google News', url: 'https://news.google.com/rss/articles/abc', tier: 'official' },
    ];
    expect(bestSourceForImage(onlyGoogle)).toBeUndefined();
  });

  it('returns undefined for an empty source list', () => {
    expect(bestSourceForImage([])).toBeUndefined();
  });
});

describe('resolveFallbackImage', () => {
  it('fetches the best source and returns its allowlisted og:image', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://www.billboard.com/wp-content/og.jpg">'),
    );
    const image = await resolveFallbackImage(sources, fetchImpl as unknown as typeof fetch);
    expect(image).toBe('https://www.billboard.com/wp-content/og.jpg');
    expect(fetchImpl).toHaveBeenCalledWith('https://taylorswift.com/x', expect.anything());
  });

  it('rejects an og:image from a disallowed host', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://evil-cdn.example.com/og.jpg">'),
    );
    expect(await resolveFallbackImage(sources, fetchImpl as unknown as typeof fetch)).toBeUndefined();
  });

  it('returns undefined when there are no sources', async () => {
    const fetchImpl = vi.fn();
    expect(await resolveFallbackImage([], fetchImpl as unknown as typeof fetch)).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('resolveImageUrl', () => {
  it('prefers the story top_image_url when it is allowlisted', async () => {
    const fetchImpl = vi.fn();
    const image = await resolveImageUrl(
      'https://www.billboard.com/top.jpg',
      sources,
      fetchImpl as unknown as typeof fetch,
    );
    expect(image).toBe('https://www.billboard.com/top.jpg');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('falls back to og:image when top_image_url is on a disallowed host', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://www.billboard.com/og.jpg">'),
    );
    const image = await resolveImageUrl(
      'https://evil-cdn.example.com/top.jpg',
      sources,
      fetchImpl as unknown as typeof fetch,
    );
    expect(image).toBe('https://www.billboard.com/og.jpg');
  });

  it('falls back to og:image when there is no top_image_url', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://www.billboard.com/og.jpg">'),
    );
    const image = await resolveImageUrl(null, sources, fetchImpl as unknown as typeof fetch);
    expect(image).toBe('https://www.billboard.com/og.jpg');
  });

  it('gives a critical official video its YouTube thumbnail without fetching', async () => {
    const fetchImpl = vi.fn();
    const image = await resolveImageUrl(
      null,
      [{ outletName: 'Taylor Swift', url: 'https://youtu.be/nfWlot6h_JM', tier: 'official' }],
      fetchImpl as unknown as typeof fetch,
    );
    expect(image).toBe('https://i.ytimg.com/vi/nfWlot6h_JM/hqdefault.jpg');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(evaluateCurrentItemQuality(qualityInput(image))).toEqual({ ok: true });
  });

  it('gives a critical official page its allowlisted og:image instead of missing_image', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse(
        '<meta property="og:image" content="https://www.taylorswift.com/wp-content/announcement.jpg">',
      ),
    );
    const image = await resolveImageUrl(
      null,
      [{ outletName: 'Taylor Swift', url: 'https://www.taylorswift.com/news/announcement', tier: 'official' }],
      fetchImpl as unknown as typeof fetch,
    );
    expect(image).toBe('https://www.taylorswift.com/wp-content/announcement.jpg');
    expect(evaluateCurrentItemQuality(qualityInput(image))).toEqual({ ok: true });
  });

  it('resolves to undefined when nothing yields an allowlisted image', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('', { status: 500 }));
    expect(await resolveImageUrl(undefined, sources, fetchImpl as unknown as typeof fetch)).toBeUndefined();
  });
});

describe('fetchPageImage head handling', () => {
  it('finds an og:image that sits past the old 600KB cap', async () => {
    const filler = '<script>' + 'x'.repeat(700_000) + '</script>';
    const html = `<html><head>${filler}<meta property="og:image" content="https://cdn.example.com/late.jpg"></head><body></body></html>`;
    const fetchImpl = vi.fn().mockResolvedValue(htmlResponse(html));
    expect(await fetchPageImage('https://news.example.com/a', fetchImpl as unknown as typeof fetch)).toBe(
      'https://cdn.example.com/late.jpg',
    );
  });

  it('cancels the stream once </head> has been seen', async () => {
    const encoder = new TextEncoder();
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        if (pulled === 1) controller.enqueue(encoder.encode('<head><meta property="og:image" content="https://cdn.example.com/h.jpg"></HEAD>'));
        else controller.enqueue(encoder.encode('<body>' + 'y'.repeat(1000)));
      },
    });
    const res = new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
    const fetchImpl = vi.fn().mockResolvedValue(res);
    expect(await fetchPageImage('https://news.example.com/a', fetchImpl as unknown as typeof fetch)).toBe(
      'https://cdn.example.com/h.jpg',
    );
    expect(pulled).toBeLessThanOrEqual(2);
  });
});

describe('Google News source handling', () => {
  it('fetches the publisher page once a Google News source has been resolved', async () => {
    const resolved: ClusterSource[] = [
      { outletName: 'unknown', url: 'https://www.billboard.com/music/story/', tier: 'established' },
    ];
    const fetchImpl = vi.fn().mockResolvedValue(
      htmlResponse('<meta property="og:image" content="https://www.billboard.com/wp-content/og.jpg">'),
    );
    const image = await resolveImageUrl(null, resolved, fetchImpl as unknown as typeof fetch);
    expect(image).toBe('https://www.billboard.com/wp-content/og.jpg');
    expect(fetchImpl).toHaveBeenCalledWith('https://www.billboard.com/music/story/', expect.anything());
  });

  it('counts an unresolved Google-News-only story in the run stats', async () => {
    resetRunStats();
    const fetchImpl = vi.fn();
    const image = await resolveImageUrl(
      null,
      [{ outletName: 'unknown', url: 'https://news.google.com/rss/articles/AU_yqLx', tier: 'unverified' }],
      fetchImpl as unknown as typeof fetch,
    );
    expect(image).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(runStats.imageGnewsUnresolved).toBe(1);
  });

  it('tallies fetch failure, missing og, disallowed host and success', async () => {
    resetRunStats();
    const sources: ClusterSource[] = [{ outletName: 'B', url: 'https://www.billboard.com/x', tier: 'established' }];
    await resolveFallbackImage(sources, vi.fn().mockRejectedValue(new Error('x')) as unknown as typeof fetch);
    await resolveFallbackImage(sources, vi.fn().mockResolvedValue(htmlResponse('<p>none</p>')) as unknown as typeof fetch);
    await resolveFallbackImage(
      sources,
      vi.fn().mockResolvedValue(htmlResponse('<meta property="og:image" content="https://evil-cdn.example.com/a.jpg">')) as unknown as typeof fetch,
    );
    await resolveFallbackImage(
      sources,
      vi.fn().mockResolvedValue(htmlResponse('<meta property="og:image" content="https://www.billboard.com/a.jpg">')) as unknown as typeof fetch,
    );
    expect(runStats).toMatchObject({
      imageFetchFailed: 1,
      imageNoOg: 1,
      imageHostNotAllowlisted: 1,
      imageResolved: 1,
      imageRejectedHosts: { 'evil-cdn.example.com': 1 },
    });
  });

  it('tallies rejected image hosts by hostname', async () => {
    resetRunStats();
    const sources: ClusterSource[] = [{ outletName: 'B', url: 'https://www.billboard.com/x', tier: 'established' }];
    await resolveFallbackImage(
      sources,
      vi.fn().mockResolvedValue(htmlResponse('<meta property="og:image" content="https://bad-host.example.com/a.jpg">')) as unknown as typeof fetch,
    );
    expect(runStats.imageRejectedHosts['bad-host.example.com']).toBe(1);
  });

  it('resetRunStats clears imageRejectedHosts', () => {
    runStats.imageRejectedHosts['test-host'] = 1;
    resetRunStats();
    expect(runStats.imageRejectedHosts).toEqual({});
  });
});

describe("a refused outlet's picture on Yahoo's servers", () => {
  const US_WEEKLY = 'https://media.zenfs.com/en/us_magazine_896/a4a28013';
  const PAGE_SIX = 'https://s.yimg.com/lo/mysterio/api/5cd0/lightyear_networkapi/resizefill_w976%3Bquality_80/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg';
  const PEOPLE = 'https://media.zenfs.com/en/people_218/c537ab3e';
  const GOOD = 'https://www.billboard.com/og.jpg';
  const yahoo = (n: number, tier: ClusterSource['tier'] = 'unverified'): ClusterSource => ({ outletName: 'Yahoo', url: `https://www.yahoo.com/${n}`, tier });
  const other: ClusterSource = { outletName: 'Site', url: 'https://site.example/a', tier: 'unverified' };
  const pages = (images: Record<string, string | null>) =>
    vi.fn(async (url: string | URL | Request) => {
      const image = images[String(url)];
      if (image === undefined) throw new Error('down');
      return htmlResponse(image ? `<meta property="og:image" content="${image}">` : '<p>none</p>');
    }) as unknown as typeof fetch;

  it.each([US_WEEKLY, PAGE_SIX])('is passed over as the lead picture for the article page: %s', async (top) => {
    expect(await resolveImageUrl(top, [other], pages({ [other.url]: GOOD }))).toBe(GOOD);
  });

  it("keeps another supplier's lead picture without a fetch", async () => {
    const fetchImpl = pages({});
    expect(await resolveImageUrl(PEOPLE, [other], fetchImpl)).toBe(PEOPLE);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(['unverified', 'established'] as const)('on a page moves on to the next %s source until one has a usable picture', async (tier) => {
    const images = { [yahoo(1).url]: US_WEEKLY, [yahoo(2).url]: PAGE_SIX, [other.url]: GOOD };
    expect(await resolveFallbackImage([yahoo(1, tier), yahoo(2, tier), { ...other, tier }], pages(images))).toBe(GOOD);
  });

  it.each([
    ['all of one tier', 30, 0],
    ['three of them trusted', 27, 3],
  ])('reads five pages at most, %s', async (_, unverified, established) => {
    const all = [
      ...Array.from({ length: unverified }, (_source, n) => yahoo(n)),
      ...Array.from({ length: established }, (_source, n) => yahoo(100 + n, 'established')),
    ];
    const fetchImpl = pages(Object.fromEntries(all.map((source) => [source.url, US_WEEKLY])));
    expect(await resolveFallbackImage([...all, other], fetchImpl)).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(5);
  });

  it('finds a picture on the fifth page', async () => {
    const four = [1, 2, 3, 4].map((n) => yahoo(n));
    const images = { ...Object.fromEntries(four.map((source) => [source.url, US_WEEKLY])), [other.url]: GOOD };
    expect(await resolveFallbackImage([...four, other], pages(images))).toBe(GOOD);
  });

  it("never opens a refused outlet's own page", async () => {
    const refused: ClusterSource[] = [
      { outletName: 'TMZ', url: 'https://www.tmz.com/a', tier: 'unverified' },
      { outletName: 'unknown', url: 'https://pagesix.com/a', tier: 'established' },
    ];
    const fetchImpl = pages({ 'https://www.tmz.com/a': GOOD, 'https://pagesix.com/a': GOOD, [other.url]: GOOD });
    expect(await resolveFallbackImage(refused, fetchImpl)).toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await resolveFallbackImage([...refused, other], fetchImpl)).toBe(GOOD);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuses an overlong address on a grandfathered host too', () => {
    expect(isAllowedImageHost('https://format.creatorcdn.com/a.jpg')).toBe(true);
    expect(isAllowedImageHost('https://format.creatorcdn.com/'.padEnd(4097, 'a'))).toBe(false);
  });

  it('resolves to nothing when every source carries one, and says so in the stats', async () => {
    resetRunStats();
    expect(await resolveImageUrl(US_WEEKLY, [yahoo(1), yahoo(2)], pages({ [yahoo(1).url]: US_WEEKLY, [yahoo(2).url]: PAGE_SIX }))).toBeUndefined();
    expect(runStats).toMatchObject({
      imageHostNotAllowlisted: 2,
      imageRejectedHosts: { "media.zenfs.com (refused outlet's picture)": 1, "s.yimg.com (refused outlet's picture)": 1 },
    });
  });

  it.each([
    ['has no picture', null],
    ['has one from a host that is not allowlisted', 'https://evil-cdn.example.com/a.jpg'],
  ])('does not widen the search when a page %s', async (_, image) => {
    const fetchImpl = pages({ [yahoo(1).url]: image, [other.url]: GOOD });
    expect(await resolveFallbackImage([yahoo(1), other], fetchImpl)).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
