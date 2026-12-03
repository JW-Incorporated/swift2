// #7377: the live-news stories handed to Tree's launch:news-surface beats.
import { describe, expect, it } from 'vitest';
import { LIVE_NEWS_URL, fetchLiveNews, liveNewsBlock, visibleLiveItems } from './lib/live-news.mjs';

const NOW = new Date('2026-12-03T15:00:00Z');
/** One item shaped like a `/vault/live/tloas` row (invented values). */
const item = (id: string, over: Record<string, unknown> = {}) => ({
  id, storyId: `story-${id}`, observedOn: '2026-12-01', eraId: 'tloas', category: 'news', tags: [], headline: `Headline ${id}`,
  summary: 'long summary', detail: 'long detail', status: 'confirmed', confidence: 'high', sourceTier: 'major', sources: [{ name: 'Outlet' }],
  imageUrl: 'https://example.com/a.jpg', mediaKind: 'image', symbols: [], entities: [], heat: 3, lastCheckedOn: '2026-12-01',
  expiresAt: null, updatedAt: '2026-12-01T00:00:00Z', redlineOk: true, facts: [], writingScore: 0.9, ...over,
});
const FIXTURE = {
  items: [
    item('11111111-aaaa-4bbb-8ccc-000000000001', { observedOn: '2026-11-30' }),
    item('22222222-aaaa-4bbb-8ccc-000000000002', { observedOn: '2026-12-02', imageUrl: null }),
    item('33333333-aaaa-4bbb-8ccc-000000000003', { observedOn: '2026-12-01' }),
  ],
  theories: [],
  signals: [],
};
const respond = (body: unknown, status = 200) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const run = (fetchImpl: unknown) => fetchLiveNews({ fetchImpl: fetchImpl as typeof fetch, now: () => NOW });

describe('fetchLiveNews — happy path', () => {
  it('returns the shown count and the newest stories with site-relative ?item= links, headline fields only', async () => {
    const block = await run(respond(FIXTURE));
    expect(block).toMatchObject({ fetchedAt: NOW.toISOString(), source: LIVE_NEWS_URL, count: 3 });
    expect(block.stories.map((s: { id: string }) => s.id.slice(0, 2))).toEqual(['22', '33', '11']);
    expect(block.stories[0]).toEqual({
      id: '22222222-aaaa-4bbb-8ccc-000000000002', headline: 'Headline 22222222-aaaa-4bbb-8ccc-000000000002', observedOn: '2026-12-02',
      category: 'news', sourceTier: 'major', hasImage: false, link: '/?item=22222222-aaaa-4bbb-8ccc-000000000002',
    });
    expect(block.stories[1].hasImage).toBe(true);
  });
  it('asks once with redirect follow and a generic user agent', async () => {
    const calls: [string, RequestInit][] = [];
    await run(async (url: string, init: RequestInit) => (calls.push([url, init]), respond(FIXTURE)()));
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(LIVE_NEWS_URL);
    expect(calls[0][1].redirect).toBe('follow');
    expect((calls[0][1].headers as Record<string, string>)['user-agent']).toMatch(/^Mozilla\/5\.0 \(compatible; draft-inputs/);
  });
});

describe('visibleLiveItems — only what a visitor can open', () => {
  it('drops redline-failed, expired, merged, duplicate and id-less rows, keeps unexpired ones', () => {
    const rows = [
      item('a'), item('b', { redlineOk: false }), item('c', { expiresAt: '2026-12-03T14:59:59Z' }), item('d', { expiresAt: '2026-12-04T00:00:00Z' }),
      item('e', { mergedInto: 'a' }), item('a'), item('', {}), { headline: 'no id' },
    ];
    expect(visibleLiveItems(rows, NOW.getTime()).map((i: { id: string }) => i.id)).toEqual(['a', 'd']);
  });
  it('counts every shown item but caps the stories', () => {
    const many = { items: Array.from({ length: 20 }, (_, n) => item(`id-${String(n).padStart(2, '0')}`)) };
    const block = liveNewsBlock(many, { nowMs: NOW.getTime(), fetchedAt: NOW.toISOString(), max: 12 });
    expect(block.count).toBe(20);
    expect(block.stories).toHaveLength(12);
  });
});

describe('fetchLiveNews — every failure is an error block, never a throw', () => {
  const cases: [string, unknown, RegExp][] = [
    ['network', async () => { throw new Error('getaddrinfo ENOTFOUND'); }, /ENOTFOUND/],
    ['non-200', respond({}, 503), /HTTP 503/],
    ['bad JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }), /Unexpected token/],
    ['unexpected shape', respond({ stories: [] }), /no items array/],
  ];
  for (const [label, fetchImpl, reason] of cases) {
    it(`${label} → { error, stories: [] } after one retry`, async () => {
      let calls = 0;
      const block = await run(async (...args: unknown[]) => (calls++, (fetchImpl as (...a: unknown[]) => unknown)(...args)));
      expect(calls).toBe(2);
      expect(block.stories).toEqual([]);
      expect(block.error).toMatch(reason);
      expect(block.error).toMatch(/never guess/);
    });
  }
  it('a retry that succeeds returns the block', async () => {
    let calls = 0;
    const block = await run(async () => (++calls === 1 ? respond({}, 500)() : respond(FIXTURE)()));
    expect(block.count).toBe(3);
  });
});
