// Card 2: bounded, fail-soft article-text fetch for the extract stage's top
// 1-3 publisher sources. Every test below asserts the "never throws, never
// hangs the caller" contract — same discipline as resolve-google-news.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_ARTICLE_SOURCES,
  MAX_CHARS_PER_ARTICLE,
  articleText,
  fetchArticleText,
  fetchTopArticleTexts,
  stripHtml,
} from './fetch-article-text';

function htmlResponse(html: string, opts: { ok?: boolean; status?: number; contentType?: string } = {}) {
  return {
    ok: opts.ok ?? true,
    status: opts.status ?? 200,
    headers: { get: (name: string) => (name === 'content-type' ? (opts.contentType ?? 'text/html; charset=utf-8') : null) },
    text: async () => html,
  } as unknown as Response;
}

function robotsAllowAll() {
  return { ok: false } as unknown as Response; // non-OK robots.txt -> fail open
}

describe('stripHtml', () => {
  it('removes script/style blocks and tags, decodes entities, collapses whitespace', () => {
    const html = `<html><head><style>.a{color:red}</style></head><body>
      <script>trackStuff();</script>
      <h1>Taylor announces   new single</h1>
      <p>She said it&#39;s &quot;a surprise&quot; &amp; fans are thrilled.</p>
    </body></html>`;
    const text = stripHtml(html);
    expect(text).not.toContain('trackStuff');
    expect(text).not.toContain('color:red');
    expect(text).toContain('Taylor announces new single');
    expect(text).toContain(`a surprise" & fans are thrilled`);
  });

  it('strips html comments', () => {
    expect(stripHtml('<p>Real text<!-- hidden note --></p>')).toBe('Real text');
  });

  it('does not double-unescape: &amp;lt; stays the literal text &lt;', () => {
    expect(stripHtml('<p>Use &amp;lt;b&amp;gt; for bold</p>')).toBe('Use &lt;b&gt; for bold');
  });
});

describe('articleText', () => {
  const MENU = `<nav><ul>${'<li><a>Celebrity News</a></li>'.repeat(300)}</ul></nav>`;
  const para = (i: number) => `Taylor told the audience in city number ${i} that the new song was finished that week.`;
  const story = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `<p>${para(from + i)}</p>`).join('');

  it('puts the article before the menu that used to fill the cut', () => {
    const html = `${MENU}<h1>Title</h1>${story(0, 30)}`;
    expect(stripHtml(html).slice(0, MAX_CHARS_PER_ARTICLE)).not.toContain(para(0));
    const text = articleText(html);
    expect(text.startsWith(para(0))).toBe(true);
    expect(text).toContain(para(29));
    expect(text.length).toBeLessThanOrEqual(MAX_CHARS_PER_ARTICLE);
  });

  it('keeps subheadings, quotes and full-sentence list items in order, and leaves menu items and teaser headings out', () => {
    const html = `${story(0, 12)}<h3>Her Favorite Album</h3><blockquote>Right now, it has to be Folklore.</blockquote>
      <ul><li>The exhibition opens in Boston on April 10 next year.</li><li>Shopping</li></ul><h3>Ten Gifts Under $20</h3><div>ad</div>${story(12, 45)}`;
    const text = articleText(html);
    expect(text).toContain(`${para(11)} Her Favorite Album Right now, it has to be Folklore. The exhibition opens in Boston on April 10 next year. ${para(12)}`);
    expect(text).not.toContain('Shopping');
    expect(text).not.toContain('Ten Gifts');
  });

  it('reads the page as before when the article is not in paragraphs', () => {
    const article = Array.from({ length: 30 }, (_, i) => para(i)).join(' ');
    const teasers = Array.from({ length: 40 }, (_, i) => `<p>Read what the neighbours said about garden number ${i} this weekend.</p>`).join('');
    const html = `<div>${article}</div>${teasers}`;
    expect(articleText(html)).toBe(stripHtml(html).slice(0, MAX_CHARS_PER_ARTICLE));
  });

  it('reads paragraphs whose end tags are left out, and does not repeat one shown twice', () => {
    const text = articleText(`${MENU}${story(0, 45).replaceAll('</p>', '')}<div>footer</div>${story(0, 1)}`);
    expect(text).toContain(`${para(0)} ${para(1)}`);
    expect(text.split(para(0))).toHaveLength(2);
  });

  it.each([
    ['a meta tag', '<meta property="article:published_time" content="2024-03-05T10:00:00Z">'],
    ['JSON-LD', '<script type="application/ld+json">{"datePublished": "2024-03-05T10:00:00Z"}</script>'],
  ])('keeps the publish date from %s, so an old article is still recognised', (_name, tag) => {
    expect(articleText(`<head>${tag}</head>${MENU}${story(0, 45)}`)).toMatch(/^Published: 2024-03-05\. Taylor told/);
  });
});

describe('fetchArticleText', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns stripped body text on a normal HTML page', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(robotsAllowAll())
      .mockResolvedValueOnce(htmlResponse('<p>Taylor performed a surprise song tonight in Nashville.</p>'));
    const text = await fetchArticleText('https://example.com/article', fetchImpl);
    expect(text).toContain('Taylor performed a surprise song tonight in Nashville.');
  });

  it('caps article text at MAX_CHARS_PER_ARTICLE', async () => {
    const longBody = `<p>${'word '.repeat(5000)}</p>`;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(robotsAllowAll())
      .mockResolvedValueOnce(htmlResponse(longBody));
    const text = await fetchArticleText('https://example.com/long', fetchImpl);
    expect(text).not.toBeNull();
    expect(text!.length).toBeLessThanOrEqual(MAX_CHARS_PER_ARTICLE);
  });

  it('returns null, never throws, on a network error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(fetchArticleText('https://example.com/down', fetchImpl)).resolves.toBeNull();
  });

  it('returns null on a non-OK status', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(robotsAllowAll())
      .mockResolvedValueOnce(htmlResponse('<p>paywalled</p>', { ok: false, status: 403 }));
    const text = await fetchArticleText('https://example.com/paywalled', fetchImpl);
    expect(text).toBeNull();
  });

  it('returns null for a non-HTML content type', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(robotsAllowAll())
      .mockResolvedValueOnce(htmlResponse('{}', { contentType: 'application/json' }));
    const text = await fetchArticleText('https://example.com/api', fetchImpl);
    expect(text).toBeNull();
  });

  it('returns null when robots.txt explicitly disallows all crawling', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => 'User-agent: *\nDisallow: /\n',
    } as unknown as Response);
    const text = await fetchArticleText('https://example.com/blocked', fetchImpl);
    expect(text).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1); // never fetched the article itself
  });

  it('fails open (fetches the article) when robots.txt itself cannot be fetched', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('robots unreachable'))
      .mockResolvedValueOnce(htmlResponse('<p>Still fetched despite robots.txt failing.</p>'));
    const text = await fetchArticleText('https://example.com/ok', fetchImpl);
    expect(text).toContain('Still fetched despite robots.txt failing.');
  });
});

describe('fetchTopArticleTexts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches only the top MAX_ARTICLE_SOURCES sources, best tier first', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).endsWith('robots.txt')) return robotsAllowAll();
      return htmlResponse(`<p>Body for ${url}</p>`);
    });
    const sources = [
      { url: 'https://fan-blog.example/a', tier: 'fan' as const, outletName: 'Fan Blog' },
      { url: 'https://official.example/b', tier: 'official' as const, outletName: 'Official' },
      { url: 'https://unverified.example/c', tier: 'unverified' as const },
      { url: 'https://established.example/d', tier: 'established' as const, outletName: 'Established Outlet' },
      { url: 'https://established2.example/e', tier: 'established' as const },
    ];
    const results = await fetchTopArticleTexts(sources, fetchImpl);
    expect(results.length).toBeLessThanOrEqual(MAX_ARTICLE_SOURCES);
    expect(results[0]?.url).toBe('https://official.example/b');
    expect(results.map((r) => r.url)).not.toContain('https://unverified.example/c');
  });

  it('offers the place of a page that cannot be read to the next source, once', async () => {
    const asked: string[] = [];
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).endsWith('robots.txt')) return robotsAllowAll();
      asked.push(new URL(url).hostname);
      if (/[ad]\.example/.test(url)) return htmlResponse('', { ok: false, status: 403 });
      return htmlResponse(`<p>Body for ${url}</p>`);
    });
    const sources = ['a', 'b', 'c', 'd', 'e'].map((h) => ({ url: `https://${h}.example/x`, tier: 'established' as const }));
    const results = await fetchTopArticleTexts(sources, fetchImpl);
    expect(results.map((r) => new URL(r.url).hostname)).toEqual(['b.example', 'c.example']);
    expect(asked).toEqual(['a.example', 'b.example', 'c.example', 'd.example']);
  });

  it('omits a failing source without dropping the others', async () => {
    const fetchImpl = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).endsWith('robots.txt')) return robotsAllowAll();
      if (String(url).includes('down')) throw new Error('timeout');
      return htmlResponse(`<p>Body for ${url}</p>`);
    });
    const sources = [
      { url: 'https://down.example/a', tier: 'official' as const },
      { url: 'https://ok.example/b', tier: 'established' as const },
    ];
    const results = await fetchTopArticleTexts(sources, fetchImpl);
    expect(results).toHaveLength(1);
    expect(results[0]?.url).toBe('https://ok.example/b');
  });

  it('returns an empty array, never throws, when given no sources', async () => {
    await expect(fetchTopArticleTexts([], vi.fn())).resolves.toEqual([]);
  });
});
