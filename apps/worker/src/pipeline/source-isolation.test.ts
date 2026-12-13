// One failing source, of every type and in every way a source fails, must never
// fail or stall the cycle. Runs the real adapters: RSS against a local HTTP
// server, the fetch-based ones against a stubbed global fetch.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { UsageStore, type UsageDb } from '../classify/usage-store';
import { fetchGnewsQuery } from '../sources/gnews';
import { getAdapter } from '../sources/registry';
import { fetchSiteDiff, resolveVanishedCountdowns } from '../sources/site-diff';
import type { NewsSourceRow, SourceAdapter } from '../sources/types';
import { runIngestStage } from './ingest-stage';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const usageDb = {
  load: async () => ({ calls: 0, costUsd: 0 }),
  save: async () => undefined,
  reserve: async () => true,
} as unknown as UsageDb;
const store = { getHash: async () => undefined, setHash: async () => undefined };

let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    const kind = (req.url ?? '').slice(1);
    if (kind === 'malformed') return res.writeHead(200).end('<html><body>Just a moment...</body></html>');
    if (kind === 'reset') return req.socket.destroy();
    return res.writeHead(Number(kind)).end('nope');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const FAULTS: Record<string, () => Promise<Response>> = {
  '404': async () => new Response('nope', { status: 404 }),
  '429': async () => new Response('nope', { status: 429 }),
  '403': async () => new Response('nope', { status: 403 }),
  '503': async () => new Response('nope', { status: 503 }),
  timeout: async () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  },
  malformed: async () => new Response('<html>Just a moment...</html>', { status: 200 }),
  'wrong JSON shape': async () => new Response('{"unexpected":"shape"}', { status: 200 }),
};

const HEALTHY: SourceAdapter = {
  fetch: async (s) => [{ externalId: s.id, url: 'https://x.test/a', title: 'Taylor Swift news' }],
};
const adapters: Record<string, SourceAdapter | undefined> = {
  healthy: HEALTHY,
  gnews: { fetch: async () => fetchGnewsQuery('q', 'key', await UsageStore.create(usageDb, 80)) },
  site_diff: { fetch: (s) => fetchSiteDiff(s, store) },
};
const adapterFor = (type: string) => adapters[type] ?? getAdapter(type);

function fakeDb(sources: unknown[], polled: string[]) {
  return {
    from: (table: string) =>
      table === 'news_source'
        ? {
            select: () => {
              const q = Promise.resolve({ data: sources, error: null });
              return Object.assign(q, { eq: () => q });
            },
            update: (patch: Record<string, unknown>) => ({
              eq: (_c: string, id: string) => {
                if ('last_ok_at' in patch) polled.push(id);
                return Promise.resolve({ error: null });
              },
            }),
          }
        : { upsert: () => Promise.resolve({ error: null }) },
  } as unknown as SupabaseClient;
}

async function cycleWith(type: string, config: NewsSourceRow['config']) {
  // Down for five days: past every old escalation bar, short of the old 14-day one.
  const down = { consecutive_failures: 119, last_ok_at: hoursAgo(120), last_polled_at: hoursAgo(120) };
  const ok = { consecutive_failures: 0, last_ok_at: hoursAgo(1), last_polled_at: hoursAgo(1), config: {} };
  const rows = [
    { id: 'bad', name: 'Bad source', source_type: type, config, ...down },
    ...['a', 'b', 'c'].map((id) => ({ id, name: id, source_type: 'healthy', ...ok })),
  ];
  const result = { sourcesPolled: 0, itemsIngested: 0, errors: [] as string[], warnings: [] as string[], deadSources: {} };
  const polled: string[] = [];
  await runIngestStage(fakeDb(rows, polled), { adapterFor }, result);
  return { result, polled };
}

function expectIsolated({ result, polled }: Awaited<ReturnType<typeof cycleWith>>) {
  expect(result.errors).toEqual([]);
  expect(result.warnings.join()).toMatch(/"Bad source".*no success in/);
  expect(result.deadSources).toEqual({ bad_source: 5 });
  // The sources after the bad one still ran, and the bad one was not recorded as a success.
  expect(polled).toEqual(['a', 'b', 'c']);
  expect(result.itemsIngested).toBe(3);
}

describe('resolveVanishedCountdowns', () => {
  it('never resolves a live countdown because the site answered with an error', async () => {
    const update = vi.fn();
    const rows = (data: unknown[]) => {
      const q: Record<string, unknown> = { then: (f: (v: unknown) => unknown) => f({ data, error: null }) };
      for (const m of ['select', 'eq', 'not', 'is', 'limit']) q[m] = () => q;
      return Object.assign(q, { update });
    };
    const db = {
      from: (t: string) => rows(t === 'news_source' ? [{ id: 's', config: { url: 'https://x.test/' } }] : [{ id: 'i' }]),
    } as unknown as SupabaseClient;
    const down = (async () => new Response('', { status: 503 })) as typeof fetch;
    await expect(resolveVanishedCountdowns(db, 'tloas', down)).resolves.toBe(0);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('a single failing source never fails the cycle and stays visible', () => {
  it.each(['404', '429', '403', '503', 'malformed', 'reset'])('rss feed: %s', async (fault) => {
    expectIsolated(await cycleWith('rss', { url: `${base}/${fault}` }));
  }, 20_000);

  it.each(['404', 'malformed'])('google_news feed: %s', async (fault) => {
    expectIsolated(await cycleWith('google_news', { url: `${base}/${fault}` }));
  }, 20_000);

  const fetchBased: [string, NewsSourceRow['config']][] = [
    ['bluesky', { query: 'taylor swift' }],
    ['reddit_rss', { subreddit: 'TaylorSwift' }],
    ['tumblr', { tag: 'taylor swift' }],
    ['tumblr', { mode: 'blog', blogIdentifier: 'taylorswift' }],
    ['gnews', { query: 'taylor swift' }],
    ['site_diff', { url: 'https://www.taylorswift.com/' }],
  ];
  const cases = fetchBased.flatMap(([type, config]) =>
    Object.keys(FAULTS)
      // Any 200 HTML is a valid page to site_diff; it has no body shape to break.
      .filter((fault) => type !== 'site_diff' || !['malformed', 'wrong JSON shape'].includes(fault))
      .map((fault) => ({ type, config, fault, label: `${type}${config.mode ? ' blog' : ''}: ${fault}` })),
  );
  it.each(cases)('$label', async ({ type, config, fault }) => {
    vi.stubEnv('TUMBLR_CONSUMER_API_KEY', 'key');
    vi.stubGlobal('fetch', vi.fn(FAULTS[fault]!));
    expectIsolated(await cycleWith(type, config));
  });

  it('site_diff: an empty 200 body is a failure, not a page change', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })));
    expectIsolated(await cycleWith('site_diff', { url: 'https://www.taylorswift.com/' }));
  });

  it.each(fetchBased)('%s passes an abort deadline to fetch', async (type, config) => {
    vi.stubEnv('TUMBLR_CONSUMER_API_KEY', 'key');
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('x', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    await cycleWith(type, config);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
