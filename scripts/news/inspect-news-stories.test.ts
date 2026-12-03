import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import {
  buildDocument, chunk, collect, fetchAllPages, hostOf, itemState, parseDays, shapeSource, storyOutcome,
} from './inspect-news-stories.mjs';

const now = new Date('2026-12-02T12:00:00Z');

function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const calls: { table: string; ops: string[] }[] = [];
  return {
    calls,
    from(table: string) {
      const ops: string[] = [];
      calls.push({ table, ops });
      let rows = tables[table] ?? [];
      const q = {
        select: () => { ops.push('select'); return q; },
        gte: () => q,
        order: () => q,
        in: (col: string, ids: string[]) => { rows = rows.filter((r) => ids.includes(r[col] as string)); return q; },
        range: (from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
      };
      return q;
    },
  };
}

describe('parseDays', () => {
  it('defaults and validates', () => {
    expect(parseDays(undefined)).toBe(14);
    expect(parseDays('')).toBe(14);
    expect(parseDays(' 30 ')).toBe(30);
    expect(parseDays('1')).toBe(1);
    for (const bad of ['0', '31', '1.5', '-2', 'abc', '7; rm', '1e1']) expect(() => parseDays(bad)).toThrow(/invalid days/);
  });
});

describe('paging', () => {
  it('walks pages until a short page and reports errors', async () => {
    const all = Array.from({ length: 5 }, (_, i) => ({ i }));
    const seen: number[][] = [];
    const rows = await fetchAllPages(async (from, to) => { seen.push([from, to]); return { data: all.slice(from, to + 1), error: null }; }, 't', 2);
    expect(rows).toHaveLength(5);
    expect(seen).toEqual([[0, 1], [2, 3], [4, 5]]);
    await expect(fetchAllPages(async () => ({ data: null, error: { message: 'boom' } }), 't')).rejects.toThrow('t load failed: boom');
  });
  it('chunks', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('shaping', () => {
  it('keeps only the host of a url', () => {
    expect(hostOf('https://WWW.Forbes.com/a/b?x=1')).toBe('www.forbes.com');
    expect(hostOf('nope')).toBe('unparseable');
    const s = shapeSource({ outlet_name: 'Forbes', url: 'https://forbes.com/secret?q=1', tier: 'established', created_at: 't' }, { title: 'T', published_at: 'p', similarity_key: 'k' });
    expect(JSON.stringify(s)).not.toContain('secret');
    expect(s).toMatchObject({ host: 'forbes.com', rawTitle: 'T', similarityKey: 'k' });
  });
  it('classifies item state with the live-feed definition', () => {
    const base = { era_id: 'tloas', redline_ok: true, retracted_at: null, promoted_to: null, merged_into: null, expires_at: '2027-01-01T00:00:00Z' };
    expect(itemState(base, now)).toBe('published');
    expect(itemState({ ...base, redline_ok: false }, now)).toBe('held');
    expect(itemState({ ...base, merged_into: 'x' }, now)).toBe('merged');
    expect(itemState({ ...base, retracted_at: 't' }, now)).toBe('retracted');
    expect(itemState({ ...base, promoted_to: 'm' }, now)).toBe('promoted');
    expect(itemState({ ...base, expires_at: '2026-01-01T00:00:00Z' }, now)).toBe('expired');
  });
  it('derives story outcomes', () => {
    expect(storyOutcome({ extracted_at: null }, [])).toBe('not_extracted');
    expect(storyOutcome({ extracted_at: 't' }, [])).toBe('extracted_no_item');
    expect(storyOutcome({ extracted_at: 't' }, [{ state: 'held' }])).toBe('item_held');
    expect(storyOutcome({ extracted_at: 't' }, [{ state: 'merged' }])).toBe('item_not_live');
    expect(storyOutcome({ extracted_at: 't' }, [{ state: 'held' }, { state: 'published' }])).toBe('published');
  });
});

describe('collect', () => {
  const stories = [
    { id: 's1', first_seen_at: 'a', canonical_title: 'One', extracted_at: 't', v2_attempts: 1, v2_last_attempt_at: null, source_count: 1, verification_status: 'single_source', extract_outcome: 'merged', merged_into_item: 'i0', extract_sources: 1, extract_hosts: 1 },
    { id: 's2', first_seen_at: 'b', canonical_title: 'Two', extracted_at: null, v2_attempts: 0, v2_last_attempt_at: null, source_count: 1, verification_status: 'single_source' },
  ];
  const sources = [
    { id: 'x1', story_id: 's1', raw_item_id: 'r1', outlet_name: 'A', url: 'https://a.com/1', tier: 'fan', created_at: 'c' },
    { id: 'x2', story_id: 's2', raw_item_id: null, outlet_name: 'B', url: 'https://b.com/1', tier: 'fan', created_at: 'c' },
  ];
  const raws = [{ id: 'r1', title: 'Raw one', published_at: 'p', similarity_key: 'k1' }];
  const items = [{ id: 'i1', story_id: 's1', era_id: 'tloas', headline: 'H', created_at: 'c', observed_on: 'd', redline_ok: true, quality_hold_reason: null, retracted_at: null, promoted_to: null, merged_into: null, expires_at: '2027-01-01T00:00:00Z', media_kind: 'image', image_url: 'https://i/x.jpg', embed: null }];

  it('joins the tables and issues select-only queries', async () => {
    const db = fakeDb({ news_story: stories, news_story_source: sources, news_raw_item: raws, current_item: items });
    const doc = await collect(db, now, 14);
    expect(doc.rowCounts).toEqual({ news_story: 2, news_story_source: 2, news_raw_item: 1, current_item: 1 });
    expect(doc.storyOutcomes).toEqual({ published: 1, not_extracted: 1 });
    expect(doc.stories[0].sources[0]).toMatchObject({ host: 'a.com', rawTitle: 'Raw one' });
    expect(doc.stories[1].sources[0].rawTitle).toBeNull();
    expect(doc.stories[0]).toMatchObject({ extractOutcome: 'merged', extractDetail: null, mergedIntoItem: 'i0', extractSources: 1, extractHosts: 1 });
    expect(doc.stories[1]).toMatchObject({ extractOutcome: null, extractAt: null });
    expect(doc.items[0]).toMatchObject({ state: 'published', hasImageUrl: true, hasEmbed: false });
    expect(db.calls.every((c) => c.ops.every((op) => op === 'select'))).toBe(true);
    expect(buildDocument({ now, days: 1, storyRows: [], sourceRows: [], rawRows: [], itemRows: [] }).stories).toEqual([]);
  });

  it('falls back to the old story columns while the outcome columns are missing', async () => {
    const base = fakeDb({ news_story: stories, news_story_source: sources, news_raw_item: raws, current_item: items });
    const selected: string[] = [];
    const db = {
      from(table: string) {
        if (table !== 'news_story') return base.from(table);
        let cols = '';
        const q = {
          select: (c: string) => { selected.push(c); cols = c; return q; },
          gte: () => q,
          order: () => q,
          range: (from: number, to: number) => Promise.resolve(cols.includes('extract_outcome')
            ? { data: null, error: { message: 'column news_story.extract_outcome does not exist', code: '42703' } }
            : { data: stories.slice(from, to + 1), error: null }),
        };
        return q;
      },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const doc = await collect(db, now, 14);
    expect(doc.rowCounts.news_story).toBe(2);
    expect(selected.map((c) => c.includes('extract_outcome'))).toEqual([true, false]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/outcome columns are not there yet/);
    warn.mockRestore();
  });

  it('still fails on any other story load error', async () => {
    const db = {
      from: () => {
        const q = { select: () => q, gte: () => q, order: () => q, range: () => Promise.resolve({ data: null, error: { message: 'boom', code: '57014' } }) };
        return q;
      },
    };
    await expect(collect(db, now, 14)).rejects.toThrow(/news_story load failed: boom/);
  });
});

describe('entry safety', () => {
  const src = readFileSync(new URL('./inspect-news-stories.mjs', import.meta.url), 'utf8');
  it('contains no write or rpc calls and never prints env', () => {
    expect(src).not.toMatch(/\.(insert|update|upsert|delete|rpc)\s*\(/);
    expect(src).not.toMatch(/console\.\w+\([^)]*process\.env\b/);
  });
  it('loads under plain node and reports missing env without credentials', () => {
    const env = { ...process.env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', INSPECT_DAYS: '7' };
    const run = spawnSync(process.execPath, [new URL('./inspect-news-stories.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { env, encoding: 'utf8' });
    expect(run.stderr).toContain('missing env SUPABASE_URL');
    expect(run.status).toBe(1);
  });
});
