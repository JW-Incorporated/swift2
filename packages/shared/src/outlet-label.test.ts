// W2a tests for outletLabel and dedupeSourcesByOutlet.
import { describe, expect, it } from 'vitest';
import { dedupeSourcesByOutlet, isPlaceholderOutletName, outletLabel } from './outlet-label';

describe('outletLabel', () => {
  it('returns a non-empty name unchanged', () => {
    expect(outletLabel({ name: 'Reuters', url: 'https://reuters.com/a' })).toBe('Reuters');
  });

  it('resolves a known host to its label when the name is empty', () => {
    expect(outletLabel({ name: '', url: 'https://www.bbc.co.uk/news/article' })).toBe('BBC');
  });

  it('names the outlets seen with empty names in the live feed', () => {
    expect(outletLabel({ name: '', url: 'https://www.bostonglobe.com/2026/11/17/arts/x/' })).toBe('The Boston Globe');
    expect(outletLabel({ name: '  ', url: 'https://people.com/taylor-swift-12258272' })).toBe('People');
    expect(outletLabel({ url: 'https://www.billboard.com/music/x' })).toBe('Billboard');
  });

  it('resolves a subdomain through its parent domain', () => {
    expect(outletLabel({ name: '', url: 'https://news.pollstar.com/2026/11/x' })).toBe('Pollstar');
    expect(outletLabel({ name: '', url: 'https://buckeyecountry105.iheart.com/content/x' })).toBe('iHeartRadio');
    expect(outletLabel({ name: '', url: 'https://news.google.com/rss/articles/AU_x' })).toBe('Google News');
  });

  it('falls back to the bare host without www. for an unknown outlet', () => {
    expect(outletLabel({ name: '', url: 'https://www.themusicuniverse.com/a' })).toBe('themusicuniverse.com');
    expect(outletLabel({ name: null, url: 'https://blog.example.org/a' })).toBe('blog.example.org');
  });

  it('falls back to a generic label when both name and URL are unusable', () => {
    expect(outletLabel({ name: '', url: '' })).toBe('Source');
  });

  it('strips a trailing feed-label suffix from the live seed names', () => {
    expect(outletLabel({ name: 'Deadline — Taylor Swift tag', url: 'https://deadline.com/x' })).toBe('Deadline');
    expect(outletLabel({ name: 'BBC News — Taylor Swift topic', url: 'https://www.bbc.co.uk/x' })).toBe('BBC News');
    expect(outletLabel({ name: 'NYT — Taylor Swift spotlight', url: 'https://www.nytimes.com/x' })).toBe('NYT');
    expect(outletLabel({ name: 'The Guardian – Taylor Swift tag', url: 'https://www.theguardian.com/x' })).toBe('The Guardian');
    expect(outletLabel({ name: 'Rolling Stone - Taylor Swift tag', url: 'https://www.rollingstone.com/x' })).toBe('Rolling Stone');
  });

  it('uses the host label for the artist own store and site', () => {
    expect(outletLabel({ name: 'Taylor Swift — official store', url: 'https://store.taylorswift.com/x' })).toBe('taylorswift.com');
    expect(outletLabel({ name: 'Taylor Swift — official site', url: 'https://www.taylorswift.com/x' })).toBe('taylorswift.com');
    expect(outletLabel({ name: 'Taylor Swift — official store', url: '' })).toBe('Taylor Swift');
  });

  it('turns a raw page title into its leading outlet name', () => {
    expect(outletLabel({ name: 'ABC News - Breaking News, Latest News and Videos', url: 'https://news.google.com/rss/articles/x' })).toBe('ABC News');
    expect(outletLabel({ name: 'Latest News and Videos from Around the World, All Day Long, Updated Hourly', url: 'https://www.reuters.com/x' })).toBe('Reuters');
  });

  it('leaves legitimate names alone', () => {
    for (const name of ['102.7 Coyote Country', 'People.com', 'ABC7 Los Angeles', 'The Hollywood Reporter', 'AOL.com', 'Ratings Game Music', 'Go Fug Yourself']) {
      expect(outletLabel({ name, url: 'https://news.google.com/rss/articles/x' })).toBe(name);
    }
  });

  it('credits the publisher the link names when the stored name is a placeholder', () => {
    for (const name of ['unknown', 'Google News', 'Google News — "Taylor Swift" search']) {
      expect(isPlaceholderOutletName(name)).toBe(true);
      expect(outletLabel({ name, url: 'https://www.billboard.com/music/x' })).toBe('Billboard');
      expect(outletLabel({ name, url: 'https://www.tvinsider.com/1/x' })).toBe('tvinsider.com');
    }
    expect(isPlaceholderOutletName('  ')).toBe(true);
    expect(isPlaceholderOutletName('Unknown Mortal Orchestra')).toBe(false);
  });

  it('treats only the exact placeholders as placeholders, never an outlet whose name starts the same', () => {
    for (const name of ['Google News - Taylor Swift', 'google news', 'Google News – fast lane', 'UNKNOWN']) {
      expect(isPlaceholderOutletName(name)).toBe(true);
    }
    for (const name of ['Google News Initiative', 'Google Newsroom', 'Google News-Leader', 'Unknown Mortal Orchestra']) {
      expect(isPlaceholderOutletName(name)).toBe(false);
    }
    expect(outletLabel({ name: 'Google News Initiative', url: 'https://newsinitiative.withgoogle.com/a' })).toBe('Google News Initiative');
  });

  it('ignores extra spaces in a stored name', () => {
    expect(outletLabel({ name: 'Deadline   —  Taylor  Swift tag ', url: 'https://deadline.com/x' })).toBe('Deadline');
    expect(outletLabel({ name: 'ABC  News', url: 'https://abcnews.go.com/x' })).toBe('ABC News');
  });

  it('stays fast on a name full of spaces or separators', () => {
    const started = performance.now();
    for (const name of ['a' + ' '.repeat(200_000) + 'b', 'a' + ' - '.repeat(60_000) + 'b', 'a' + ' - '.repeat(60_000) + 'x tag']) {
      outletLabel({ name, url: 'https://example.org/a' });
    }
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it('cannot name a publisher from an opaque aggregator link alone', () => {
    expect(outletLabel({ name: 'unknown', url: 'https://news.google.com/rss/articles/AU_x' })).toBe('Google News');
  });
});

describe('dedupeSourcesByOutlet', () => {
  it('collapses two sources that share a host', () => {
    const out = dedupeSourcesByOutlet([
      { name: 'Reuters', url: 'https://reuters.com/a', tier: 'news' },
      { name: 'Reuters', url: 'https://reuters.com/b', tier: 'news' },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]!.url).toBe('https://reuters.com/a');
  });

  it('keeps distinct hosts separate', () => {
    const out = dedupeSourcesByOutlet([
      { name: 'Reuters', url: 'https://reuters.com/a', tier: 'news' },
      { name: 'AP', url: 'https://apnews.com/b', tier: 'news' },
    ]);
    expect(out).toHaveLength(2);
  });
});
