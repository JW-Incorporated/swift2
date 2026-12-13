import { describe, expect, it } from 'vitest';
import { candidateLine, citedUrls, nearbyMoments, selectCandidates, urlKey } from './current-tier-candidates.mjs';

const NOW = Date.parse('2026-12-13T00:00:00Z');
const item = (over = {}) => ({
  id: 'a',
  headline: 'h',
  observedOn: '2026-12-08',
  status: 'reported',
  sourceTier: 'established',
  heat: 1,
  redlineOk: true,
  expiresAt: '2027-01-01T00:00:00Z',
  sources: [{ url: 'https://variety.com/x/' }],
  ...over,
});
const ids = (items: object[], cited = new Set<string>()) =>
  selectCandidates(items as Parameters<typeof selectCandidates>[0], cited, NOW).candidates.map((c: { id: string }) => c.id);

describe('selectCandidates', () => {
  it('applies the charter filter: status, source tier, heat, still live', () => {
    expect(
      ids([
        item(),
        item({ id: 'rumor', status: 'rumor' }),
        item({ id: 'weak', sourceTier: 'unverified' }),
        item({ id: 'cold', heat: 0.4 }),
        item({ id: 'expired', expiresAt: '2026-12-01T00:00:00Z' }),
        item({ id: 'held', redlineOk: false }),
      ]),
    ).toEqual(['a']);
  });

  it('puts the hottest first, then the newest', () => {
    expect(ids([item(), item({ id: 'new', observedOn: '2026-12-10' }), item({ id: 'hot', heat: 5 })])).toEqual(['hot', 'new', 'a']);
  });

  it('never re-offers an item whose source the vault already cites', () => {
    const cited = citedUrls(["sourceUrl: 'https://www.variety.com/x?utm_source=rss',"]);
    expect(ids([item(), item({ id: 'b', sources: [{ url: 'https://people.com/y' }] })], cited)).toEqual(['b']);
  });
});

describe('urlKey', () => {
  it('keeps the video id, drops tracking, rejects junk', () => {
    expect(urlKey('https://www.youtube.com/watch?v=AbC&t=3')).toBe('youtube.com/watch?v=abc');
    expect(urlKey('https://www.bbc.co.uk/news/articles/1?at_medium=RSS')).toBe('bbc.co.uk/news/articles/1');
    expect(urlKey('nope')).toBeNull();
  });
});

describe('candidateLine', () => {
  const moments = [
    { year: 2026, month: 12, day: 7, title: 'near' },
    { year: 2026, month: 12, day: 1, title: 'far' },
  ];
  it('lists nearby vault moments and only citable links', () => {
    expect(nearbyMoments(item(), moments)).toEqual(['near']);
    const line = JSON.parse(
      candidateLine(item({ sources: [{ url: 'https://news.google.com/rss/articles/z' }, { url: 'https://variety.com/x/' }] }), moments),
    );
    expect(line).toMatchObject({ sources: ['https://variety.com/x/'], nearby: ['near'] });
  });
});
