import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  recordStorySourcesWithStore,
  supabaseStore,
  type ExistingSourceRow,
  type RawItemRow,
  type StorySourceStore,
} from './story-source-store';

const MIGRATIONS = path.resolve(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations');
const STORY = '20000000-0000-4000-8000-000000000001';

// Column names the reopen path touches, checked against the real migrations rather than trusted.
const REAL_COLUMNS: Record<string, string[]> = { news_story: ['id', 'extracted_at', 'extract_detail'], current_item: ['story_id'] };

describe('columns used by the reopen path exist in the real schema', () => {
  it('news_story.extracted_at and current_item.story_id are migrated', () => {
    expect(readFileSync(path.join(MIGRATIONS, '20260902010000_news_story_extracted_at.sql'), 'utf8'))
      .toMatch(/news_story add column if not exists extracted_at/);
    expect(readFileSync(path.join(MIGRATIONS, '20260901000000_knowledge_engine.sql'), 'utf8'))
      .toMatch(/story_id\s+uuid references public\.news_story/);
    expect(readFileSync(path.join(MIGRATIONS, '20261202020000_news_story_extract_outcome.sql'), 'utf8')).toMatch(/extract_detail/);
  });
});

function fakeDb(tables: Record<string, Record<string, unknown>[]>): SupabaseClient {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const allowed = REAL_COLUMNS[table] ?? [];
      const check = (column: string) => {
        if (!allowed.includes(column)) throw new Error(`unknown column ${table}.${column}`);
      };
      let matched = rows;
      let patch: Record<string, unknown> | undefined;
      let projection: string | undefined;
      const query: Record<string, unknown> = {
        select(columns: string) { check(columns); projection = columns; return query; },
        update(values: Record<string, unknown>) { Object.keys(values).forEach(check); patch = values; return query; },
        eq(column: string, value: unknown) { check(column); matched = matched.filter((row) => row[column] === value); return query; },
        in(column: string, values: unknown[]) { check(column); matched = matched.filter((row) => values.includes(row[column])); return query; },
        not(column: string) { check(column); matched = matched.filter((row) => row[column] !== null); return query; },
        then(resolve: (value: { data: unknown; error: null }) => void) {
          if (patch) matched.forEach((row) => Object.assign(row, patch));
          resolve({ data: projection ? matched.map((row) => ({ [projection!]: row[projection!] })) : null, error: null });
        },
      };
      return query;
    },
  } as unknown as SupabaseClient;
}

function raw(id: string, url: string, tier: RawItemRow['resolved_tier']): RawItemRow {
  return {
    id, external_id: id, url, title: `Title ${id}`, snippet: '', author: null,
    publisher: new URL(url).host, publisher_url: new URL(url).origin, resolved_tier: tier,
    news_source: { name: 'Feed', tier: tier ?? 'fan', source_type: 'rss' },
  };
}

function memoryStore(rawItems: RawItemRow[], sources: ExistingSourceRow[], reopen: StorySourceStore['reopenUnpublished']): StorySourceStore {
  return {
    async loadRawItems(ids) { return rawItems.filter((item) => ids.includes(item.id)); },
    async loadExisting() { return [...sources]; },
    async upsertSources(rows) {
      for (const row of rows) {
        const at = sources.findIndex((s) => s.story_id === row.story_id && s.outlet_name === row.outlet_name);
        const next = { id: at >= 0 ? sources[at]!.id : `src-${sources.length}`, ...row };
        if (at >= 0) sources[at] = next; else sources.push(next);
      }
    },
    async deleteSources() {},
    async updateStory() {},
    reopenUnpublished: reopen,
  };
}

let stories: Record<string, unknown>[];
let items: Record<string, unknown>[];
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  stories = [{ id: STORY, extracted_at: '2026-12-01T00:00:00Z' }];
  items = [];
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});

function setup(initial: RawItemRow[], incoming: RawItemRow[]) {
  const sources: ExistingSourceRow[] = initial.map((item, index) => ({
    id: `seed-${index}`, story_id: STORY, raw_item_id: item.id,
    outlet_name: new URL(item.url).host, url: item.url, tier: item.resolved_tier ?? 'fan',
  }));
  const reopen = supabaseStore(fakeDb({ news_story: stories, current_item: items })).reopenUnpublished;
  return memoryStore([...initial, ...incoming], sources, reopen);
}

async function attach(store: StorySourceStore, ...ids: string[]) {
  const errors: string[] = [];
  await recordStorySourcesWithStore(store, ids.map((id) => ({ storyId: STORY, rawItem: { id } })), errors);
  expect(errors).toEqual([]);
}

describe('re-opening a floor-held story when its evidence improves', () => {
  it('re-opens when an established source joins a story with no current_item row', async () => {
    const store = setup([raw('a', 'https://gossip.example/a', 'unverified')], [raw('b', 'https://www.reuters.com/b', 'established')]);
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBeNull();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('reopened 1 held story'));
  });

  it('re-opens when a second distinct host arrives', async () => {
    const store = setup([raw('a', 'https://one.example/a', 'unverified')], [raw('b', 'https://two.example/b', 'unverified')]);
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBeNull();
  });

  it('a story only refused outlets carried does not count as cleared: a real source re-opens it, another gossip one does not', async () => {
    const gossip = [raw('a', 'https://pagesix.com/a', 'unverified'), raw('b', 'https://www.tmz.com/b', 'unverified')];
    const store = setup(gossip, [raw('c', 'https://radaronline.com/c', 'unverified'), raw('d', 'https://www.reuters.com/d', 'established')]);
    await attach(store, 'c');
    expect(stories[0]!.extracted_at).not.toBeNull();
    await attach(store, 'd');
    expect(stories[0]!.extracted_at).toBeNull();
  });

  it('re-opens a story held for resting on a refused outlet when another outlet reports it, though it had cleared the floor', async () => {
    stories[0]!.extract_detail = 'refused_outlets_only';
    const store = setup(
      [raw('a', 'https://variety.com/a', 'established'), raw('b', 'https://pagesix.com/b', 'unverified')],
      [raw('c', 'https://www.tmz.com/c', 'unverified'), raw('d', 'https://www.reuters.com/d', 'established')],
    );
    await attach(store, 'c');
    expect(stories[0]!.extracted_at).not.toBeNull();
    await attach(store, 'd');
    expect(stories[0]!.extracted_at).toBeNull();
    stories[0]!.extracted_at = '2026-12-02T00:00:00Z';
    await attach(store, 'd');
    expect(stories[0]!.extracted_at).not.toBeNull();
  });

  it('never re-opens a story that already has a current_item row (published, significance or quality hold)', async () => {
    items.push({ story_id: STORY });
    const store = setup([raw('a', 'https://gossip.example/a', 'unverified')], [raw('b', 'https://www.reuters.com/b', 'established')]);
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBe('2026-12-01T00:00:00Z');
  });

  it('does not re-open while the sources still fail the floor', async () => {
    const store = setup([raw('a', 'https://gossip.example/a', 'unverified')], [raw('b', 'https://gossip.example/b', 'unverified')]);
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBe('2026-12-01T00:00:00Z');
  });

  it('does not loop: once re-extracted, further sources never re-open it again', async () => {
    const store = setup(
      [raw('a', 'https://gossip.example/a', 'unverified')],
      [raw('b', 'https://www.reuters.com/b', 'established'), raw('c', 'https://third.example/c', 'unverified')],
    );
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBeNull();
    stories[0]!.extracted_at = '2026-12-02T00:00:00Z';
    await attach(store, 'c');
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBe('2026-12-02T00:00:00Z');
  });

  it('is inert without a reopen hook (writer mode not on)', async () => {
    const store = { ...setup([raw('a', 'https://gossip.example/a', 'unverified')], [raw('b', 'https://www.reuters.com/b', 'established')]), reopenUnpublished: undefined };
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBe('2026-12-01T00:00:00Z');
  });
});

describe('re-opening a story held because only a headline could be read', () => {
  const PEOPLE = raw('a', 'https://people.com/a', 'established');
  const VARIETY = raw('b', 'https://variety.com/b', 'established');

  it('re-opens for each new link that joins, once, although its sources always cleared the floor', async () => {
    stories[0]!.extract_detail = 'headline_only';
    const store = setup([PEOPLE], [VARIETY]);
    await attach(store, 'a');
    expect(stories[0]!.extracted_at).not.toBeNull();
    await attach(store, 'b');
    expect(stories[0]!.extracted_at).toBeNull();
    stories[0]!.extracted_at = '2026-12-02T00:00:00Z';
    await attach(store, 'a', 'b');
    expect(stories[0]!.extracted_at).toBe('2026-12-02T00:00:00Z');
  });

  it.each(['no_truth_value', 'not_notable:sighting_no_event', null])('leaves a story last recorded as %s alone', async (detail) => {
    stories[0]!.extract_detail = detail;
    await attach(setup([PEOPLE], [VARIETY]), 'b');
    expect(stories[0]!.extracted_at).not.toBeNull();
  });
});
