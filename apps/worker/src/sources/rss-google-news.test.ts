import Parser from 'rss-parser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rssAdapter } from './rss';

// Three items captured from the live "Taylor Swift" Google News search feed on
// 2026-12-02 (descriptions dropped, article ids shortened). Every live item
// that day carried both the <source url> element and the " - Publisher" title
// suffix; the variants below remove one or both.
const THR = `<item><title>Taylor Swift Gets Personal With Julia Roberts: “I Can Love the Moment I’m in Without Anxiety” - The Hollywood Reporter</title><link>https://news.google.com/rss/articles/CBMipgFBVV95cUxOTmw1RVpi?oc=5</link><guid isPermaLink="false">CBMipgFBVV95cUxOTmw1RVpi</guid><pubDate>Wed, 02 Dec 2026 14:00:57 GMT</pubDate><source url="https://www.hollywoodreporter.com">The Hollywood Reporter</source></item>`;
const YAHOO = `<item><title>Taylor Swift shuts down 2028 tour speculation - Yahoo</title><link>https://news.google.com/rss/articles/CBMipgFBVV95cUxOTVMwVVRv?oc=5</link><guid isPermaLink="false">CBMipgFBVV95cUxOTVMwVVRv</guid><pubDate>Wed, 02 Dec 2026 16:35:43 GMT</pubDate><source url="https://www.yahoo.com">Yahoo</source></item>`;
const PEOPLE = `<item><title>Julia Roberts Says Her Kids Encouraged Her to Join Taylor Swift on Stage During ‘1989’ World Tour - People.com</title><link>https://news.google.com/rss/articles/CBMixgFBVV95cUxPVHNlVUsx?oc=5</link><guid isPermaLink="false">CBMixgFBVV95cUxPVHNlVUsx</guid><pubDate>Wed, 02 Dec 2026 16:30:31 GMT</pubDate><source url="https://people.com">People.com</source></item>`;

const withoutSource = (item: string) => item.replace(/<source[\s\S]*?<\/source>/, '');
const FEED_NAME = 'Google News — "Taylor Swift" search';

async function fetchItems(items: string[], sourceType = 'google_news') {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>"Taylor Swift" - Google News</title>${items.join('')}</channel></rss>`;
  vi.spyOn(Parser.prototype, 'parseURL').mockImplementation(function (this: Parser) {
    return this.parseString(xml);
  } as never);
  return rssAdapter.fetch({ id: 's1', name: FEED_NAME, sourceType, config: { url: 'https://news.google.com/rss/search?q=x' } });
}

afterEach(() => vi.restoreAllMocks());

describe('Google News items resolve their real publisher', () => {
  it('reads name and url from <source> on every captured item, and leaves titles alone', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const items = await fetchItems([THR, YAHOO, PEOPLE]);
    expect(items.map((i) => [i.publisher, i.publisherUrl])).toEqual([
      ['The Hollywood Reporter', 'https://www.hollywoodreporter.com'],
      ['Yahoo', 'https://www.yahoo.com'],
      ['People.com', 'https://people.com'],
    ]);
    expect(items[1]?.title).toBe('Taylor Swift shuts down 2028 tour speculation - Yahoo');
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to the title suffix, taking the url from the outlet list', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [item] = await fetchItems([withoutSource(THR)]);
    expect(item).toMatchObject({ publisher: 'The Hollywood Reporter', publisherUrl: 'https://hollywoodreporter.com' });
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs one line when a publisher cannot be resolved, and never stores the feed name', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const items = await fetchItems([
      withoutSource(YAHOO),
      withoutSource(PEOPLE).replace(' - People.com</title>', '</title>'),
      THR,
    ]);
    expect(items.map((i) => [i.publisher, i.publisherUrl])).toEqual([
      ['Yahoo', undefined],
      [undefined, undefined],
      ['The Hollywood Reporter', 'https://www.hollywoodreporter.com'],
    ]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/^news-worker: publisher unresolved for 2 of 3 item\(s\) from "Google News/);
  });

  it('does not read a publisher out of a direct feed title', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [item] = await fetchItems([withoutSource(THR)], 'rss');
    expect(item?.publisher).toBeUndefined();
    expect(item?.publisherUrl).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});
