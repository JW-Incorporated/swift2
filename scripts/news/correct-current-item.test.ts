import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { correctHeadline, main, normalizeHeadline, parseArgs } from './correct-current-item.mjs';

const ID = '3e793257-a7f7-4818-b3e1-a4afa8daae32';
const OLD = 'Spotify Wrapped 2026: Taylor ranks second globally behind Bad Bunny; Amazon Music names her its top artist';
const NEW = 'Spotify Wrapped 2026: Taylor is third globally and second in the US; Amazon Music names her its top artist';

const REAL_COLUMNS: Record<string, string[]> = {
  current_item: ['id', 'headline', 'summary', 'detail', 'facts', 'writing_score', 'retracted_at'],
  current_item_copy_snapshot: ['current_item_id', 'headline', 'summary', 'detail', 'facts', 'writing_score', 'reason'],
  knowledge_doc: ['id', 'title', 'updated_at'],
};

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Chain = Record<string, (...args: any[]) => any>;

function fakeDb(rows: Row[], opts: { snapshotError?: boolean } = {}) {
  const calls: { table: string; op: string; payload?: Row; filters: [string, unknown][] }[] = [];
  const assertColumns = (table: string, names: string[]) => {
    for (const name of names) expect(REAL_COLUMNS[table], `${table}.${name}`).toContain(name);
  };
  const db = {
    from(table: string) {
      const call: (typeof calls)[number] = { table, op: 'select', filters: [] };
      calls.push(call);
      const chain: Chain = {
        select(cols?: string) {
          if (call.op === 'select' && cols) assertColumns(table, cols.split(','));
          return chain;
        },
        insert(payload: Row) {
          call.op = 'insert'; call.payload = payload;
          assertColumns(table, Object.keys(payload));
          return Promise.resolve({ error: opts.snapshotError ? { message: 'boom' } : null });
        },
        update(payload: Row) {
          call.op = 'update'; call.payload = payload;
          assertColumns(table, Object.keys(payload));
          return chain;
        },
        eq(col: string, val: unknown) { assertColumns(table, [col]); call.filters.push([col, val]); return chain; },
        is(col: string, val: unknown) { assertColumns(table, [col]); call.filters.push([col, val]); return chain; },
        maybeSingle() {
          return Promise.resolve({ data: rows.find((r) => r.id === ID) ?? null, error: null });
        },
        then(resolve: (v: unknown) => void) {
          resolve({ data: call.op === 'update' ? [{ id: ID }] : null, error: null });
        },
      };
      return chain;
    },
  };
  return { db, calls };
}

const row = { id: ID, headline: OLD, summary: 's', detail: 'd', facts: [{ id: 'f1' }], writing_score: 9, retracted_at: null };
const noScreen = () => null;

describe('parseArgs', () => {
  it('requires a uuid id and a headline, apply defaults off', () => {
    expect(parseArgs(['--id', ID, '--headline', NEW])).toEqual({ id: ID, headline: NEW, apply: false });
    expect(parseArgs(['--id', ID, '--headline', NEW, '--apply']).apply).toBe(true);
    expect(() => parseArgs(['--id', 'nope', '--headline', NEW])).toThrow(/uuid/);
    expect(() => parseArgs(['--id', ID])).toThrow(/headline/);
    expect(() => parseArgs(['--bogus'])).toThrow(/usage/);
  });
});

describe('normalizeHeadline', () => {
  it('collapses whitespace and enforces the 140 cap', () => {
    expect(normalizeHeadline('  a   b ')).toBe('a b');
    expect(NEW.length).toBeLessThanOrEqual(140);
    expect(() => normalizeHeadline('x'.repeat(141))).toThrow(/140/);
    expect(() => normalizeHeadline('   ')).toThrow(/empty/);
  });
});

describe('correctHeadline', () => {
  it('dry run writes nothing', async () => {
    const { db, calls } = fakeDb([row]);
    const lines: string[] = [];
    const out = await correctHeadline(db, { id: ID, headline: NEW, apply: false }, { screen: noScreen, log: (l: string) => lines.push(l) });
    expect(out.applied).toBe(false);
    expect(calls.every((c) => c.op === 'select')).toBe(true);
    expect(lines.join('\n')).toContain(NEW);
  });

  it('apply snapshots first, then updates headline and the doc title', async () => {
    const { db, calls } = fakeDb([row]);
    const out = await correctHeadline(db, { id: ID, headline: NEW, apply: true }, { screen: noScreen, log: () => {}, now: new Date('2026-12-02T00:00:00Z') });
    expect(out).toMatchObject({ applied: true, mirrored: true });
    const writes = calls.filter((c) => c.op !== 'select');
    expect(writes.map((c) => `${c.table}:${c.op}`)).toEqual([
      'current_item_copy_snapshot:insert', 'current_item:update', 'knowledge_doc:update',
    ]);
    expect(writes[0].payload).toMatchObject({ current_item_id: ID, headline: OLD, reason: 'manual_correction', writing_score: 9 });
    expect(writes[1].payload).toEqual({ headline: NEW });
    expect(writes[2].payload).toEqual({ title: NEW, updated_at: '2026-12-02T00:00:00.000Z' });
    expect(writes[2].filters).toContainEqual(['id', `current:${ID}`]);
  });

  it('refuses a missing row, a retracted row, a no-op and a screened headline', async () => {
    const opts = { screen: noScreen, log: () => {} };
    await expect(correctHeadline(fakeDb([]).db, { id: ID, headline: NEW, apply: true }, opts)).rejects.toThrow(/no current_item/);
    await expect(correctHeadline(fakeDb([{ ...row, retracted_at: '2026-12-01' }]).db, { id: ID, headline: NEW, apply: true }, opts)).rejects.toThrow(/retracted/);
    await expect(correctHeadline(fakeDb([row]).db, { id: ID, headline: OLD, apply: true }, opts)).rejects.toThrow(/already/);
    const { db, calls } = fakeDb([row]);
    await expect(correctHeadline(db, { id: ID, headline: NEW, apply: true }, { ...opts, screen: () => 'blocked' })).rejects.toThrow(/redline/);
    expect(calls).toHaveLength(0);
  });

  it('writes nothing when the snapshot fails', async () => {
    const { db, calls } = fakeDb([row], { snapshotError: true });
    await expect(correctHeadline(db, { id: ID, headline: NEW, apply: true }, { screen: noScreen, log: () => {} })).rejects.toThrow(/snapshot failed/);
    expect(calls.some((c) => c.table === 'current_item' && c.op === 'update')).toBe(false);
  });
});

describe('main', () => {
  it('fails on its own args before touching any import or client', async () => {
    await expect(main([])).rejects.toThrow(/uuid/);
  });
});

describe('workflow', () => {
  it('is main-only, passes inputs through env, never interpolates them in run', async () => {
    const text = await readFile(new URL('../../.github/workflows/correct-current-item.yml', import.meta.url), 'utf8');
    expect(text).toContain("github.ref == 'refs/heads/main'");
    const interpolated = text.split('\n').filter((l) => /\$\{\{\s*inputs\./.test(l));
    expect(interpolated.length).toBeGreaterThan(0);
    for (const line of interpolated) expect(line).toMatch(/^\s+([A-Z_]+|group):\s/);
  });
});
