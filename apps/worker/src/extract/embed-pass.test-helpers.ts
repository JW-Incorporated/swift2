import type { SupabaseClient } from '@supabase/supabase-js';
import { runEmbedPass } from './embed-pass';

export type Row = Record<string, unknown>;
export const NOW = new Date('2026-12-02T12:00:00.000Z');
export const TAYLOR = 'https://www.youtube.com/channel/UCqECaJ8Gagnn7YCbPEzWH6g';
export const FALLON = 'https://www.youtube.com/@FallonTonight';
export const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const vid = (letter: string) => letter.repeat(11);

export const item = (over: Row = {}): Row => ({
  id: 'ci-1',
  story_id: 'st-1',
  era_id: 'tloas',
  redline_ok: true,
  retracted_at: null,
  promoted_to: null,
  merged_into: null,
  expires_at: '2027-02-01T00:00:00.000Z',
  observed_on: '2026-12-01',
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  headline: 'Taylor Swift performs at the CMA Awards',
  summary: 'She performed on the awards stage.',
  detail: 'The performance closed the night.',
  image_url: 'https://www.billboard.com/cma.jpg',
  embed: null,
  media_kind: 'image',
  sources: [{ name: 'Billboard', url: 'https://www.billboard.com/cma', tier: 'established' }],
  ...over,
});
export const source = (over: Row = {}): Row => ({
  story_id: 'st-1',
  raw_item_id: null,
  outlet_name: 'Taylor Swift',
  url: watch(vid('A')),
  tier: 'official',
  created_at: '2026-12-02T09:00:00.000Z',
  ...over,
});

export function fakeDb(
  tables: { items?: Row[]; sources?: Row[]; raw?: Row[]; stories?: Row[] },
  failTable?: string,
  failError: { code?: string; message: string } = { message: 'boom' },
) {
  const store: Record<string, Row[]> = {
    current_item: tables.items ?? [],
    news_story_source: tables.sources ?? [],
    news_raw_item: tables.raw ?? [],
    news_story: tables.stories ?? [],
  };
  const updates: { id: unknown; patch: Row }[] = [];
  const query = (table: string, patch?: Row) => {
    const tests: ((row: Row) => boolean)[] = [];
    const orders: { col: string; asc: boolean }[] = [];
    let max = Infinity;
    const q: Record<string, unknown> = {};
    const where = (test: (row: Row) => boolean) => {
      tests.push(test);
      return q;
    };
    q.select = () => q;
    q.eq = (col: string, value: unknown) => where((row) => row[col] === value);
    q.is = (col: string, value: unknown) => where((row) => (row[col] ?? null) === value);
    q.not = (col: string, _op: string, value: unknown) => where((row) => (row[col] ?? null) !== value);
    q.gt = (col: string, value: string) => where((row) => String(row[col]) > value);
    q.gte = (col: string, value: string) => where((row) => String(row[col]) >= value);
    q.ilike = (col: string, pattern: string) =>
      where((row) => String(row[col]).toLowerCase().includes(pattern.replace(/%/g, '').toLowerCase()));
    q.in = (col: string, values: unknown[]) => where((row) => values.includes(row[col]));
    q.or = (filter: string) => {
      const parts = [...filter.matchAll(/(\w+)\.in\.\(([^)]*)\)/g)].map(([, col, list]) => ({ col: col!, values: list!.split(',') }));
      return where((row) => parts.some(({ col, values }) => values.includes(String(row[col]))));
    };
    q.order = (col: string, o: { ascending: boolean }) => {
      orders.push({ col, asc: o.ascending });
      return q;
    };
    q.limit = (n: number) => {
      max = n;
      return q;
    };
    q.then = (resolve: (value: unknown) => void) => {
      if (table === failTable) return resolve({ data: null, error: failError });
      const hits = store[table]!.filter((row) => tests.every((test) => test(row)));
      hits.sort((x, y) => {
        for (const { col, asc } of orders) {
          const c = String(x[col] ?? '').localeCompare(String(y[col] ?? ''));
          if (c !== 0) return asc ? c : -c;
        }
        return 0;
      });
      const rows = hits.slice(0, max);
      for (const row of patch ? rows : []) {
        updates.push({ id: row.id, patch: patch! });
        Object.assign(row, patch);
      }
      resolve({ data: rows.map((row) => ({ ...row })), error: null });
    };
    return q;
  };
  const db = {
    from: (table: string) => ({ select: () => query(table), update: (patch: Row) => query(table, patch) }),
  } as unknown as SupabaseClient;
  return { db, updates };
}

export function oembed(videos: Record<string, { title: string; author_url: string }>) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL) => {
    const id = new URL(new URL(String(input)).searchParams.get('url')!).searchParams.get('v')!;
    calls.push(id);
    return videos[id] ? new Response(JSON.stringify(videos[id])) : new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

export const taylorUpload = { title: 'Taylor Swift - CMA Awards performance', author_url: TAYLOR };
export const run = (db: SupabaseClient, fetchImpl: typeof fetch, over: Parameters<typeof runEmbedPass>[2] = {}) =>
  runEmbedPass(db, 'tloas', { fetchImpl, now: NOW, env: {}, curatedIds: () => new Set(), ...over });
