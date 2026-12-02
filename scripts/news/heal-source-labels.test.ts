import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { healCurrentItems, healStorySources, main, parseArgs, publisherOf } from './heal-source-labels.mjs';

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Chain = Record<string, (...args: any[]) => any>;
/** Called after each completed read of a table (1-based count), to stage a concurrent write. */
type AfterRead = (table: string, nth: number) => void;

const FEED = { name: 'Google News — "Taylor Swift" search', tier: 'unverified', source_type: 'google_news' };
const google = (id: string) => `https://news.google.com/rss/articles/${id}?oc=5&hl=en-US&gl=US&ceid=US:en`;
const raw = (id: string, over: Row = {}): Row => ({
  id: `raw-${id}`, external_id: id, url: `https://news.google.com/rss/articles/${id}?oc=5`, title: `Story ${id}`,
  snippet: '', author: null, publisher: null, publisher_url: null, resolved_tier: 'unverified', news_source: FEED, ...over,
});

/**
 * Table-backed fake of the supabase-js calls the script makes. Reads return copies, a jsonb column
 * is matched by value, news_story_source keeps its unique (story_id, outlet_name), and it has no delete.
 */
function fakeDb(tables: Record<string, Row[]>, afterRead: AfterRead = () => {}) {
  const writes: { table: string; id: unknown; payload: Row }[] = [];
  const reads: Record<string, number> = {};
  const read = <T>(table: string, data: T) => {
    const copy = structuredClone(data);
    const nth = (reads[table] ?? 0) + 1;
    reads[table] = nth;
    afterRead(table, nth);
    return Promise.resolve({ data: copy, error: null });
  };
  const db = {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      let payload: Row | null = null;
      const chain: Chain = {
        select: () => chain,
        order: () => chain,
        update(next: Row) { payload = next; return chain; },
        eq(col: string, val: unknown) {
          rows = rows.filter((r) => (typeof r[col] === 'object' && r[col] !== null ? JSON.stringify(r[col]) === val : r[col] === val));
          return chain;
        },
        in(col: string, vals: unknown[]) { rows = rows.filter((r) => vals.includes(r[col])); return chain; },
        ilike(col: string, pattern: string) {
          const prefix = pattern.replace(/%$/, '').toLowerCase();
          rows = rows.filter((r) => String(r[col]).toLowerCase().startsWith(prefix));
          return chain;
        },
        range: (from: number, to: number) => read(table, rows.slice(from, to + 1)),
        maybeSingle: () => read(table, rows[0] ?? null),
        then(resolve: (value: unknown) => void) {
          if (!payload) return void read(table, rows).then(resolve);
          const next = payload;
          const collides = table === 'news_story_source' && rows.some((row) => (tables[table] ?? [])
            .some((other) => other !== row && other.story_id === row.story_id && other.outlet_name === next.outlet_name));
          if (collides) return resolve({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } });
          for (const row of rows) { writes.push({ table, id: row.id, payload: next }); Object.assign(row, next); }
          resolve({ data: rows.map((row) => ({ id: row.id })), error: null });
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

const collect = () => {
  const lines: string[] = [];
  return { lines, log: (line: string) => void lines.push(line) };
};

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
    const { lines, log } = collect();
    const stats = await healCurrentItems(db, { apply: false, log });
    expect(stats).toEqual({ renamed: 2, unresolved: 1, skipped: 0 });
    expect(writes).toEqual([]);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^current_item item-1 .*"unknown" \(shown as "Google News"\) unresolved/);
    expect(lines[1]).toMatch(/^would rename current_item item-1 .*"" \(shown as "Google News"\) -> "People\.com"/);
    expect(lines[2]).toMatch(/^would rename current_item item-1 .*-> "TV Insider"/);
  });

  it('apply renames only the aggregator credits, keeping every row, url and tier, and logs each one old -> new', async () => {
    const tables = feedTables();
    const before = structuredClone(tables.current_item[0]?.sources) as Row[];
    const { db, writes } = fakeDb(tables);
    const { lines, log } = collect();
    expect(await healCurrentItems(db, { apply: true, log })).toEqual({ renamed: 2, unresolved: 1, skipped: 0 });
    const after = tables.current_item[0]?.sources as Row[];
    expect(after.map((s) => s.name)).toEqual(['People.com', 'Variety', 'TV Insider', 'unknown', 'Deadline']);
    expect(after.map((s) => [s.url, s.tier])).toEqual(before.map((s) => [s.url, s.tier]));
    expect((tables.knowledge_doc[0]?.sources as Row[]).map((s) => s.name)).toEqual(['People.com', 'Variety']);
    expect(writes.map((w) => `${w.table}:${w.id}`)).toEqual(['current_item:item-1', 'knowledge_doc:current:item-1']);
    expect(writes.every((w) => Object.keys(w.payload).join() === 'sources')).toBe(true);
    expect(lines.filter((line) => line.startsWith('renamed current_item item-1 '))).toEqual([
      expect.stringContaining('"" (shown as "Google News") -> "People.com"'),
      expect.stringContaining('"" (shown as "Google News") -> "TV Insider"'),
    ]);
  });

  it('skips an item whose sources changed after it was read, writing nothing over the newer array', async () => {
    const tables = feedTables();
    const newer = [{ name: 'Rolling Stone', url: 'https://www.rollingstone.com/music/a', tier: 'established' }];
    const { db, writes } = fakeDb(tables, (table, nth) => {
      if (table === 'current_item' && nth === 1) tables.current_item[0]!.sources = newer;
    });
    const { lines, log } = collect();
    expect(await healCurrentItems(db, { apply: true, log })).toEqual({ renamed: 0, unresolved: 1, skipped: 2 });
    expect(writes).toEqual([]);
    expect(tables.current_item[0]?.sources).toBe(newer);
    expect(lines.some((line) => /^current_item item-1 .*changed since it was read, skipped/.test(line))).toBe(true);
    expect(lines.some((line) => line.startsWith('renamed '))).toBe(false);
  });

  it('skips only the mirror when the knowledge_doc changed after it was read', async () => {
    const tables = feedTables();
    const newer = [{ name: 'Variety', url: 'https://variety.com/2026/music/news/a', tier: 'established' }];
    const { db, writes } = fakeDb(tables, (table) => {
      if (table === 'knowledge_doc') tables.knowledge_doc[0]!.sources = newer;
    });
    const { lines, log } = collect();
    expect(await healCurrentItems(db, { apply: true, log })).toEqual({ renamed: 2, unresolved: 1, skipped: 0 });
    expect(writes.map((w) => w.table)).toEqual(['current_item']);
    expect(tables.knowledge_doc[0]?.sources).toBe(newer);
    expect(lines.some((line) => /^knowledge_doc current:item-1: changed since it was read, mirror skipped/.test(line))).toBe(true);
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
  // Reads of news_story_source in a run: 1 "unknown" rows, 2 "Google News…" rows, 3 siblings,
  // then one name check right before each rename.
  const SIBLINGS_READ = 3;
  const NAME_CHECK = 4;

  it('dry run reports each row and writes nothing', async () => {
    const { db, writes } = fakeDb(tables());
    const { lines, log } = collect();
    const stats = await healStorySources(db, { apply: false, log });
    expect(stats).toEqual({ renamed: 1, unresolved: 2, kept: 1, skipped: 0 });
    expect(writes).toEqual([]);
    expect(lines.find((l) => l.includes(' s1 '))).toMatch(/^would rename .*"unknown" -> "Billboard"/);
    expect(lines.find((l) => l.includes(' s2 '))).toContain('already credited');
  });

  it('apply renames a row only when its publisher host is known and not already credited', async () => {
    const data = tables();
    const { db, writes } = fakeDb(data);
    const { lines, log } = collect();
    expect(await healStorySources(db, { apply: true, log })).toEqual({ renamed: 1, unresolved: 2, kept: 1, skipped: 0 });
    expect(writes).toEqual([{ table: 'news_story_source', id: 's1', payload: { outlet_name: 'Billboard' } }]);
    expect(data.news_story_source).toHaveLength(5);
    expect(lines.filter((line) => line.startsWith('renamed '))).toEqual([
      'renamed news_story_source s1 (story story-1): "unknown" -> "Billboard"',
    ]);
  });

  it('leaves a real outlet beginning with Google News untouched and does not log a rename', async () => {
    const data = {
      news_story_source: [row('s5', 'story-5', 'Google News Initiative', 'raw-5')],
      news_raw_item: [raw('5', { publisher: 'Billboard', publisher_url: 'https://billboard.com' })],
    };
    const { db, writes } = fakeDb(data);
    const { lines, log } = collect();
    expect(await healStorySources(db, { apply: true, log })).toEqual({
      renamed: 0, unresolved: 0, kept: 0, skipped: 0,
    });
    expect(writes).toEqual([]);
    expect(data.news_story_source[0]?.outlet_name).toBe('Google News Initiative');
    expect(lines).toEqual([]);
  });

  it('skips a row the pipeline renamed after it was read', async () => {
    const data = tables();
    const { db, writes } = fakeDb(data, (table, nth) => {
      if (table === 'news_story_source' && nth === SIBLINGS_READ) data.news_story_source[0]!.outlet_name = 'Rolling Stone';
    });
    const { lines, log } = collect();
    expect(await healStorySources(db, { apply: true, log })).toEqual({ renamed: 0, unresolved: 2, kept: 1, skipped: 1 });
    expect(writes).toEqual([]);
    expect(data.news_story_source[0]?.outlet_name).toBe('Rolling Stone');
    expect(lines.find((l) => l.includes(' s1 '))).toContain('row changed since it was read, skipped');
  });

  it.each([
    ['found by the check right before the write', SIBLINGS_READ],
    ['created after that check, refused by the unique index', NAME_CHECK],
  ])('never renames onto a name the story gained meanwhile (%s), and deletes nothing', async (_label, when) => {
    const data = tables();
    const { db, writes } = fakeDb(data, (table, nth) => {
      if (table === 'news_story_source' && nth === when) data.news_story_source.push(row('s1b', 'story-1', 'Billboard', 'raw-1b'));
    });
    const { lines, log } = collect();
    expect(await healStorySources(db, { apply: true, log })).toEqual({ renamed: 0, unresolved: 2, kept: 2, skipped: 0 });
    expect(writes).toEqual([]);
    expect(data.news_story_source.map((r) => [r.id, r.outlet_name])).toEqual([
      ['s1', 'unknown'], ['s2', FEED.name], ['s2b', 'Variety'], ['s3', 'unknown'], ['s4', 'unknown'], ['s1b', 'Billboard'],
    ]);
    expect(lines.find((l) => l.includes(' s1 '))).toContain('"Billboard" is already credited on this story, left as is');
  });
});

describe('main', () => {
  it('fails on its own args before touching a client', async () => {
    await expect(main(['--bogus'])).rejects.toThrow(/usage/);
  });

  it.each([
    [[] as string[], 'plan, nothing written', 'would rename 2', 'would rename 1'],
    [['--apply'], 'apply', 'renamed 2', 'renamed 1'],
  ])('writes the counts of a %j run to the step summary', async (argv, mode, credits, rows) => {
    const summaryPath = join(await mkdtemp(join(tmpdir(), 'heal-source-labels-')), 'summary.md');
    const seeded = feedTables();
    const { db } = fakeDb({
      ...seeded,
      news_raw_item: [...(seeded.news_raw_item ?? []), raw('E', { publisher: 'Billboard' })],
      news_story_source: [{ id: 's1', story_id: 'story-1', raw_item_id: 'raw-E', outlet_name: 'unknown', url: google('E'), tier: 'unverified' }],
    });
    await main(argv, { client: db, log: () => {}, summaryPath });
    const summary = await readFile(summaryPath, 'utf8');
    expect(summary).toContain(`## Heal source labels (${mode})`);
    expect(summary).toContain(`- current_item credits: ${credits}, unresolved 1, changed since read and skipped 0`);
    expect(summary).toContain(`- news_story_source rows: ${rows}, already credited 0, unresolved 0, changed since read and skipped 0`);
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
