import { expect } from 'vitest';

type Row = Record<string, unknown>;
type Filter = [string, string, unknown];
export type Call = { table: string; op: string; payload?: Row; filters: Filter[] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Chain = Record<string, (...args: any[]) => any>;

const REAL_COLUMNS: Record<string, string[]> = {
  current_item: ['id', 'era_id', 'headline', 'summary', 'detail', 'facts', 'writing_score', 'sources', 'heat', 'expires_at', 'updated_at', 'observed_on', 'redline_ok', 'retracted_at', 'promoted_to', 'merged_into'],
  current_item_copy_snapshot: ['current_item_id', 'headline', 'summary', 'detail', 'facts', 'writing_score', 'reason'],
  knowledge_doc: ['id', 'title', 'text', 'sources', 'expires_at', 'updated_at'],
};

export const NOW = new Date('2026-12-02T12:00:00.000Z');

export function item(id: string, over: Row = {}): Row {
  return {
    id, era_id: 'era-1', headline: `Headline of ${id}`, summary: 'Lead sentence. Second sentence.', detail: 'Body paragraph. Another body paragraph.',
    facts: [{ id: 'f1', claim: 'Original claim.', confidence: 'reported' }, { id: 'f2', claim: 'Other claim.' }], writing_score: 8,
    sources: [{ name: 'Billboard', url: `https://b.example/${id}`, tier: 'established' }], heat: 1,
    expires_at: '2027-02-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', observed_on: '2026-11-20',
    redline_ok: true, retracted_at: null, promoted_to: null, merged_into: null, ...over,
  };
}

export function fakeDb(rows: Record<string, Row[]>) {
  const calls: Call[] = [];
  const cols = (table: string, names: string[]) => { for (const name of names) expect(REAL_COLUMNS[table], `${table}.${name}`).toContain(name); };
  const matches = (row: Row, filters: Filter[]) => filters.every(([kind, col, val]) => {
    if (kind === 'eq') return row[col] === val;
    if (kind === 'is') return (row[col] ?? null) === val;
    if (kind === 'gt') return String(row[col]) > String(val);
    return String(row[col]) >= String(val);
  });
  const db = {
    from(table: string) {
      const call: Call = { table, op: 'select', filters: [] };
      let selected = '';
      const run = () => {
        const hit = (rows[table] ?? []).filter((row) => matches(row, call.filters));
        if (call.op === 'update') { calls.push(call); for (const row of hit) Object.assign(row, call.payload); }
        return hit;
      };
      const chain: Chain = {
        select(names?: string) { if (names) { selected = names; if (call.op === 'select') cols(table, names.split(',')); } return chain; },
        insert(payload: Row) { call.op = 'insert'; call.payload = payload; cols(table, Object.keys(payload)); calls.push(call); (rows[table] ??= []).push(payload); return Promise.resolve({ error: null }); },
        update(payload: Row) { call.op = 'update'; call.payload = payload; cols(table, Object.keys(payload)); return chain; },
        eq(col: string, val: unknown) { cols(table, [col]); call.filters.push(['eq', col, val]); return chain; },
        is(col: string, val: unknown) { cols(table, [col]); call.filters.push(['is', col, val]); return chain; },
        gt(col: string, val: unknown) { cols(table, [col]); call.filters.push(['gt', col, val]); return chain; },
        gte(col: string, val: unknown) { cols(table, [col]); call.filters.push(['gte', col, val]); return chain; },
        maybeSingle() { return Promise.resolve({ data: run()[0] ?? null, error: null }); },
        then(resolve: (v: unknown) => void) {
          const hit = run();
          resolve({ data: call.op === 'update' && selected ? hit.map((row) => ({ id: row.id })) : null, error: null });
        },
      };
      return chain;
    },
  };
  return { db, calls, rows };
}
