// #7377: the public-feed fallback for Tree's live news input.
import { describe, expect, it } from 'vitest';
import { PUBLIC_LIVE_NEWS_URL, fetchPublicLiveItems, visibleLiveItems } from './lib/live-news-public.mjs';
import { pickLiveNews } from './prepare-draft-inputs.mjs';

const NOW = Date.parse('2026-12-03T15:00:00Z');
/** One item shaped like a `/vault/live/tloas` row (invented values). */
const item = (id: string, over: Record<string, unknown> = {}) => ({
  id, storyId: `story-${id}`, observedOn: '2026-12-01', eraId: 'tloas', headline: `Headline ${id}`, summary: 'long summary',
  sources: [{ name: 'Outlet' }], expiresAt: '2026-12-10T00:00:00Z', redlineOk: true, ...over,
});
const FIXTURE = { items: [item('aaa', { observedOn: '2026-12-02' }), item('bbb', { storyId: undefined }), item('ccc')], theories: [], signals: [] };
const respond = (body: unknown, status = 200) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const run = (fetchImpl: unknown) => fetchPublicLiveItems({ fetchImpl: fetchImpl as typeof fetch, nowMs: NOW });

describe('fetchPublicLiveItems — happy path', () => {
  it('returns the CLI shape in feed order, visibility fields only', async () => {
    expect(await run(respond(FIXTURE))).toEqual({
      items: [
        { id: 'aaa', storyId: 'story-aaa', headline: 'Headline aaa', observedOn: '2026-12-02' },
        { id: 'bbb', storyId: null, headline: 'Headline bbb', observedOn: '2026-12-01' },
        { id: 'ccc', storyId: 'story-ccc', headline: 'Headline ccc', observedOn: '2026-12-01' },
      ],
      reason: null,
    });
  });
  it('asks once, following redirects, with a generic user agent and a timeout signal', async () => {
    const calls: [string, RequestInit][] = [];
    await run(async (url: string, init: RequestInit) => (calls.push([url, init]), respond(FIXTURE)()));
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(PUBLIC_LIVE_NEWS_URL);
    expect(calls[0][1].redirect).toBe('follow');
    expect((calls[0][1].headers as Record<string, string>).accept).toBe('application/json');
    expect((calls[0][1].headers as Record<string, string>)['user-agent']).toMatch(/^Mozilla\/5\.0 \(compatible; draft-inputs/);
    expect(calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe('visibleLiveItems — only what a visitor can open', () => {
  it.each([
    ['redline not cleared', { redlineOk: false }],
    ['redline missing', { redlineOk: undefined }],
    ['merged', { mergedInto: 'other' }],
    ['expired', { expiresAt: '2026-12-03T14:59:59Z' }],
    ['no id', { id: '' }],
    ['no headline', { headline: null }],
  ])('drops a row: %s', (_label, over) => {
    expect(visibleLiveItems([item('x', over)], NOW)).toEqual([]);
  });
  it('keeps a row with no expiry', () => {
    expect(visibleLiveItems([item('x', { expiresAt: undefined })], NOW)).toHaveLength(1);
  });
});

describe('fetchPublicLiveItems — empty or failed reads give a reason, never a throw', () => {
  it('an empty or all-filtered 200 says the feed returned no live stories, without retrying', async () => {
    for (const body of [{ items: [] }, { items: [item('x', { redlineOk: false })] }]) {
      let calls = 0;
      const out = await run(async () => (calls++, respond(body)()));
      expect(calls).toBe(1);
      expect(out.items).toEqual([]);
      expect(out.reason).toMatch(/returned no live stories/);
    }
  });
  const cases: [string, unknown, RegExp][] = [
    ['non-200', respond({}, 503), /HTTP 503/],
    ['bad JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }), /Unexpected token/],
    ['wrong shape', respond({ stories: [] }), /no items array/],
    ['thrown', async () => { throw new Error('getaddrinfo ENOTFOUND'); }, /ENOTFOUND/],
    ['timeout', async () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError'); }, /timeout/],
  ];
  it.each(cases)('%s → { items: [], reason } after one retry', async (_label, fetchImpl, reason) => {
    let calls = 0;
    const out = await run(async (...args: unknown[]) => (calls++, (fetchImpl as (...a: unknown[]) => unknown)(...args)));
    expect(calls).toBe(2);
    expect(out.items).toEqual([]);
    expect(out.reason).toMatch(/public live feed could not be read/);
    expect(out.reason).toMatch(reason);
  });
  it('a retry that succeeds returns the items', async () => {
    let calls = 0;
    const out = await run(async () => (++calls === 1 ? respond({}, 500)() : respond(FIXTURE)()));
    expect(out.items).toHaveLength(3);
    expect(out.reason).toBeNull();
  });
});

describe('pickLiveNews — primary first, public feed only when the primary is empty', () => {
  const primaryHit = { items: [{ id: 'p', storyId: null, headline: 'P', observedOn: null }], reason: null };
  const fallbackHit = { items: [{ id: 'f', storyId: null, headline: 'F', observedOn: null }], reason: null };
  it('keeps a primary read that has items', () => {
    expect(pickLiveNews(primaryHit, fallbackHit)).toBe(primaryHit);
  });
  it('uses the public feed, with no reason, when the primary has none', () => {
    expect(pickLiveNews({ items: [], reason: 'not set' }, fallbackHit)).toEqual({ items: fallbackHit.items, reason: null });
  });
  it('combines both reasons when neither has items', () => {
    expect(pickLiveNews({ items: [], reason: 'not set' }, { items: [], reason: 'HTTP 503' })).toEqual({ items: [], reason: 'not set; HTTP 503' });
  });
});
