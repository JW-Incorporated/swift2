import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { healCurrentItems, healStorySources, main, parseArgs, publisherOf } from './heal-source-labels.mjs';

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Chain = Record<string, (...args: any[]) => any>;

const FEED = { name: 'Google News — "Taylor Swift" search', tier: 'unverified', source_type: 'google_news' };
const google = (id: string) => `https://news.google.com/rss/articles/${id}?oc=5&hl=en-US&gl=US&ceid=US:en`;
const raw = (id: string, over: Row = {}): Row => ({
  id: `raw-${id}`, external_id: id, url: `https://news.google.com/rss/articles/${id}?oc=5`, title: `Story ${id}`,
  snippet: '', author: null, publisher: null, publisher_url: null, resolved_tier: 'unverified', news_source: FEED, ...over,
});

/** Table-backed fake of the supabase-js calls the script makes; it has no delete. */
function fakeDb(tables: Record<string, Row[]>) {
  const writes: { table: string; id: unknown; payload: Row }[] = [];
  const db = {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      let payload: Row | null = null;
      const chain: Chain = {
        select: () => chain,
        order: () => chain,
        update(next: Row) { payload = next; return chain; },
        eq(col: string, val: unknown) { rows = rows.filter((r) => r[col] === val); return chain; },
        in(col: string, vals: unknown[]) { rows = rows.filter((r) => vals.includes(r[col])); return chain; },
        ilike(col: string, pattern: string) {
          const prefix = pattern.replace(/%$/, '').toLowerCase();
          rows = rows.filter((r) => String(r[col]).toLowerCase().startsWith(prefix));
          return chain;
        },
        range: (from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
        maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
        then(resolve: (value: unknown) => void) {
          if (payload) for (const row of rows) { writes.push({ table, id: row.id, payload }); Object.assign(row, payload); }
          resolve({ data: rows, error: null });
        },
      };
      return chain;
    },
  };
  return { db, writes };
}

function feedTables(): Record<string, Row[]> {
  const sources = [
    { name: '', url: google('A'), tier: 'unverified' },
    { name: 'Variety', url: 'https://variety.com/2026/music/news/a', tier: 'established' },
    { url: google('B'), tier: 'unverified' },
    { name: 'unknown', url: google('C'), tier: 'unverified' },
    { name: 'Deadline', url: google('D'), tier: 'unverified' },
  ];
  return {
    current_item: [
      { id: 'item-1', headline: 'Taylor lands on the nominee list', sources },
      { id: 'item-2', headline: 'Nothing to heal', sources: [sources[1]] },
    ],
    knowledge_doc: [{ id: 'current:item-1', sources: sources.slice(0, 2) }],
    news_raw_item: [
      raw('A', { publisher: 'People.com' }),
      raw('B', { title: 'Taylor Swift gives Cleveland her approval - TV Insider', url: google('B') }),
      raw('D', { publisher: 'Wrong: this credit already has a name' }),
    ],
  };
}

describe('parseArgs', () => {
  it('defaults to a dry run and accepts only --apply', () => {
    expect(parseArgs([])).toEqual({ apply: false });
    expect(parseArgs(['--apply'])).toEqual({ apply: true });
    expect(() => parseArgs(['--delete'])).toThrow(/usage/);
  });
});

describe('publisherOf', () => {
  it('uses the stored publisher, then the title suffix, and never the feed name', () => {
    expect(publisherOf(raw('A', { publisher: 'People.com' }))).toBe('People.com');
    expect(publisherOf(raw('B', { title: 'A headline - TV Insider' }))).toBe('TV Insider');
    expect(publisherOf(raw('C'))).toBeNull();
  });
});

describe('healCurrentItems', () => {
  it('dry run prints old -> new per credit and writes nothing', async () => {
    const { db, writes } = fakeDb(feedTables());
    const lines: string[] = [];
    const stats = await healCurrentItems(db, { apply: false, log: (line: string) => lines.push(line) });
    expect(stats).toEqual({ renamed: 2, unresolved: 1 });
    expect(writes).toEqual([]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('"Google News" -> "People.com"');
    expect(lines[1]).toContain('"Google News" -> "TV Insider"');
    expect(lines[2]).toContain('unresolved');
  });

  it('apply renames only the aggregator credits, keeping every row, url and tier', async () => {
    const tables = feedTables();
    const before = structuredClone(tables.current_item[0]?.sources) as Row[];
    const { db, writes } = fakeDb(tables);
    await healCurrentItems(db, { apply: true, log: () => {} });
    const after = tables.current_item[0]?.sources as Row[];
    expect(after.map((s) => s.name)).toEqual(['People.com', 'Variety', 'TV Insider', 'unknown', 'Deadline']);
    expect(after.map((s) => [s.url, s.tier])).toEqual(before.map((s) => [s.url, s.tier]));
    expect((tables.knowledge_doc[0]?.sources as Row[]).map((s) => s.name)).toEqual(['People.com', 'Variety']);
    expect(writes.map((w) => `${w.table}:${w.id}`)).toEqual(['current_item:item-1', 'knowledge_doc:current:item-1']);
    expect(writes.every((w) => Object.keys(w.payload).join() === 'sources')).toBe(true);
  });
});

describe('healStorySources', () => {
  const row = (id: string, story: string, name: string, rawId: string | null): Row => (
    { id, story_id: story, raw_item_id: rawId, outlet_name: name, url: google(id), tier: 'unverified' }
  );
  const tables = (): Record<string, Row[]> => ({
    news_story_source: [
      row('s1', 'story-1', 'unknown', 'raw-1'),
      row('s2', 'story-2', FEED.name, 'raw-2'),
      row('s2b', 'story-2', 'Variety', 'raw-2b'),
      row('s3', 'story-3', 'unknown', 'raw-3'),
      row('s4', 'story-4', 'unknown', null),
    ],
    news_raw_item: [
      raw('1', { publisher: 'Billboard' }),
      raw('2', { title: 'A second headline - Variety' }),
      raw('3', { publisher: 'TV Insider' }),
    ],
  });

  it('dry run reports each row and writes nothing', async () => {
    const { db, writes } = fakeDb(tables());
    const lines: string[] = [];
    const stats = await healStorySources(db, { apply: false, log: (line: string) => lines.push(line) });
    expect(stats).toEqual({ renamed: 1, unresolved: 2, kept: 1 });
    expect(writes).toEqual([]);
    expect(lines.find((l) => l.includes(' s1 '))).toContain('"unknown" -> "Billboard"');
    expect(lines.find((l) => l.includes(' s2 '))).toContain('already credited');
  });

  it('apply renames a row only when its publisher host is known and not already credited', async () => {
    const data = tables();
    const { db, writes } = fakeDb(data);
    await healStorySources(db, { apply: true, log: () => {} });
    expect(writes).toEqual([{ table: 'news_story_source', id: 's1', payload: { outlet_name: 'Billboard' } }]);
    expect(data.news_story_source).toHaveLength(5);
  });
});

describe('main', () => {
  it('fails on its own args before touching a client', async () => {
    await expect(main(['--bogus'])).rejects.toThrow(/usage/);
  });
});

describe('workflow', () => {
  it('is main-only, plan by default, and passes the mode through env', async () => {
    const text = await readFile(new URL('../../.github/workflows/heal-source-labels.yml', import.meta.url), 'utf8');
    expect(text).toContain("github.ref == 'refs/heads/main'");
    expect(text).toMatch(/default: plan/);
    const interpolated = text.split('\n').filter((line) => /\$\{\{\s*inputs\./.test(line));
    expect(interpolated).toHaveLength(1);
    expect(interpolated[0]).toMatch(/^\s+MODE:\s/);
  });
});
