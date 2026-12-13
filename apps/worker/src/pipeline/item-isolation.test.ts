// One bad item must cost that item only, never its source's batch or the cycle.
// Runs the real RSS adapter against a local server and a fake table that
// refuses a batch for the same reasons Postgres does.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resetRunStats, runStats } from '../run-stats';
import { getAdapter } from '../sources/registry';
import { fetchBlueskyPosts } from '../sources/bluesky';
import { fetchTumblrTag } from '../sources/tumblr';
import type { SourceAdapter } from '../sources/types';
import { runIngestStage } from './ingest-stage';
import { SOURCE_DEADLINE_MS } from './source-health';

type Row = Record<string, string | null>;
const feeds: Record<string, string> = {};
let server: Server;
let base = '';
beforeAll(async () => {
  server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' });
    res.end(`<rss version="2.0"><channel><title>f</title>${feeds[(req.url ?? '').slice(1)]}</channel></rss>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
beforeEach(() => resetRunStats());

const LONE_SURROGATE = /\p{Surrogate}/u;
function postgresRefusal(rows: Row[]): string | null {
  for (const row of rows) {
    for (const value of Object.values(row)) {
      if (typeof value === 'object' && value !== null) return 'invalid input syntax';
      if (value && (value.includes('\u0000') || LONE_SURROGATE.test(value))) return 'unsupported Unicode escape sequence';
    }
    if ([...row.title!].length > 500) return 'violates check constraint on title';
    if (Buffer.byteLength(row.external_id!) > 2704) return 'index row size exceeds btree maximum';
  }
  return null;
}

async function ingest(adapters: Record<string, SourceAdapter>, configs: Record<string, object> = {}, dbError?: string) {
  const at = new Date(Date.now() - 3_600_000).toISOString();
  const sources = Object.keys(adapters).map((id) => ({
    id, name: id, source_type: id, config: configs[id] ?? {}, last_polled_at: at, last_ok_at: at, consecutive_failures: 0,
  }));
  const stored: Row[] = [];
  const polled: string[] = [];
  const db = {
    from: (table: string) =>
      table === 'news_source'
        ? {
            select: () => Object.assign(Promise.resolve({ data: sources, error: null }), {
              eq: () => Promise.resolve({ data: sources, error: null }),
            }),
            update: (patch: object) => ({
              eq: async (_c: string, id: string) => {
                if ('last_ok_at' in patch) polled.push(id);
                return { error: null };
              },
            }),
          }
        : {
            upsert: async (rows: Row[]) => {
              const refusal = dbError ?? postgresRefusal(rows);
              if (!refusal) stored.push(...rows);
              return { error: refusal ? { message: refusal } : null };
            },
          },
  } as unknown as SupabaseClient;
  const result = { sourcesPolled: 0, itemsIngested: 0, errors: [] as string[], warnings: [] as string[], deadSources: {} };
  await runIngestStage(db, { adapterFor: (type) => adapters[type] }, result);
  return { result, stored, polled };
}

const entry = (inner: string) => `<item><title>Taylor Swift</title>${inner}</item>`;
const GOOD = entry('<link>https://x.test/good</link><guid>good</guid>');
const fixed = (item: object): SourceAdapter => ({ fetch: async () => [item as never] });
const OK = fixed({ externalId: 'ok', url: 'https://x.test/ok', title: 'Taylor Swift' });
const rss = (items: string, configs = {}) => {
  feeds.f = items;
  return ingest({ feed: getAdapter('rss')!, ok: OK, ok2: OK }, { feed: { url: `${base}/f`, ...configs } });
};

describe('one bad item in an RSS feed', () => {
  it('keeps every item when guids are empty elements, each under its own key', async () => {
    const { result, stored } = await rss(
      entry('<link>https://x.test/1</link><guid isPermaLink="false"/>') +
        entry('<link>https://x.test/2</link><guid isPermaLink="false"/>') +
        entry('<link>https://x.test/3</link><guid/>') + GOOD,
    );
    expect(result.errors).toEqual([]);
    expect(stored.slice(0, 4).map((r) => r.external_id)).toEqual(['https://x.test/1', 'https://x.test/2', 'https://x.test/3', 'good']);
  });

  it('drops and counts an item it cannot use, and keeps the rest', async () => {
    const { result, stored, polled } = await rss(
      entry('<link rel="x"/><guid>a</guid>') + entry(`<link>https://x.test/l</link><guid>${'g'.repeat(5000)}</guid>`) + GOOD,
    );
    expect(result.errors).toEqual([]);
    expect(stored.map((r) => r.external_id)).toEqual(['good', 'ok', 'ok']);
    expect(runStats.itemsMalformed).toBe(2);
    expect(polled).toContain('feed');
  });

  it('counts a feed with no usable item at all as a failed source, not a healthy one', async () => {
    const { result, polled } = await rss(entry('<link rel="x"/><guid>a</guid>'));
    expect(result.errors).toEqual([]);
    expect(result.warnings.join()).toMatch(/"feed".*malformed/);
    expect(polled).toEqual(['ok', 'ok2']);
  });

  it('stores an attribute-only title, author and an over-long title without losing the batch', async () => {
    const { result, stored } = await rss(
      '<item><title type="html"/><link>https://x.test/t</link><author><name>N</name></author></item>' +
        `<item><title>${'t'.repeat(498)}😀😀 Taylor</title><link>https://x.test/long</link></item>` + GOOD,
    );
    expect(result.errors).toEqual([]);
    expect(stored[0]).toMatchObject({ title: '(untitled)', author: null });
    expect(stored[1]!.title).toHaveLength(500);
  });

  it('never stores half an emoji when the snippet is cut', async () => {
    const { result, stored } = await rss(
      entry(`<link>https://x.test/e</link><guid>e</guid><description>${'a'.repeat(1999)}😀tail</description>`) + GOOD,
    );
    expect(result.errors).toEqual([]);
    expect(stored[0]!.snippet).toBe('a'.repeat(1999));
  });
});

describe('text from the other adapters', () => {
  it('is cut without leaving half an emoji', async () => {
    const text = `${'a'.repeat(76)}😀${'b'.repeat(1921)}😀tail`;
    const bluesky: SourceAdapter = {
      fetch: () => fetchBlueskyPosts('q', async () => Response.json({
        posts: [{ uri: 'at://d/p/1', author: { handle: 'h' }, record: { text } }, { uri: 'at://d/p/2', author: { handle: 'h' }, record: { text: 7 } }],
      })),
    };
    const tumblr: SourceAdapter = {
      fetch: () => fetchTumblrTag('q', 'k', async () => Response.json({
        response: [{ id: 1, post_url: 'https://t.test/1', summary: `${'a'.repeat(79)}😀` }, { id: 2, post_url: 'https://t.test/2', summary: 'x', timestamp: 1e300 }],
      })),
    };
    const { result, stored } = await ingest({ bluesky, tumblr, ok: OK });
    expect(result.errors).toEqual([]);
    expect(stored.map((r) => r.external_id)).toEqual(['at://d/p/1', '1', 'ok']);
  });

  it('is cleaned in every stored field', async () => {
    const bad = 'x\ud83d\u0000y';
    const { result, stored } = await ingest({
      a: fixed({ externalId: bad, url: bad, title: bad, snippet: bad, author: bad, imageUrl: bad, publisher: bad, publisherUrl: bad }),
    });
    expect(result.errors).toEqual([]);
    expect(stored[0]).toMatchObject({
      external_id: 'xy', url: 'xy', title: 'xy', snippet: 'xy', author: 'xy', image_url: 'xy', publisher: 'xy', publisher_url: 'xy',
    });
  });
});

describe('faults around one source', () => {
  it.each([undefined, null, 'plain text', { code: 1 }])('an adapter that throws %j costs only its source', async (thrown) => {
    const { result, stored } = await ingest({ bad: { fetch: async () => { throw thrown; } }, ok: OK, ok2: OK });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(stored).toHaveLength(2);
  });

  it('an adapter that returns something other than a list costs only its source', async () => {
    const { result, stored } = await ingest({ bad: { fetch: async () => undefined as never }, ok: OK, ok2: OK });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(stored).toHaveLength(2);
  });

  it('a source that never answers is cut off at the deadline and the next ones still run', async () => {
    vi.useFakeTimers();
    try {
      const done = ingest({ hung: { fetch: () => new Promise(() => {}) }, ok: OK, ok2: OK });
      await vi.advanceTimersByTimeAsync(SOURCE_DEADLINE_MS);
      const outcome = await Promise.race([done, vi.advanceTimersByTimeAsync(1).then(() => null)]);
      expect(outcome?.result.warnings.join()).toMatch(/"hung".*timed out/);
      expect(outcome?.stored).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a database refusal still fails the run', async () => {
    const { result } = await ingest({ a: OK, b: OK }, {}, 'permission denied');
    expect(result.errors.join()).toMatch(/permission denied/);
  });

  it('tells the adapter its items are stored only once they are', async () => {
    const onStored = vi.fn(async () => {});
    await ingest({ a: { ...OK, onStored } }, {}, 'connection lost');
    expect(onStored).not.toHaveBeenCalled();
    await ingest({ a: { ...OK, onStored } });
    expect(onStored).toHaveBeenCalledTimes(1);
  });
});
