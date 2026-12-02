import { readFile } from 'node:fs/promises';
import { screenTopicOutput } from '@swift2/shared/redline';
import { describe, expect, it } from 'vitest';
import { correctLiveBatch, main } from './correct-live-batch.mjs';
import { gateVerdict } from './live-batch-gate.mjs';
import { loadBatch, parseBatch } from './live-batch-file.mjs';
import { fakeDb, item, NOW, rowsFromPublicItems } from './live-batch.test-helpers';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const noScreen = () => null;
const FIRST = 'A first sentence that carries real information about the story in front of readers today.';
const SECOND = 'A second sentence adds enough extra context to keep the summary well above the length floor.';
const DETAIL = `${'Body words keep the detail long enough for the floor. '.repeat(8)}`.trim();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Op = Record<string, any>;
type Rows = Record<string, Record<string, unknown>[]>;
const good = (id: string, over: Record<string, unknown> = {}) => item(id, { summary: `${FIRST} ${SECOND}`, detail: DETAIL, facts: null, ...over });
const world = (): Rows => ({
  current_item: [good(A), good(B), good(C)],
  knowledge_doc: [A, B, C].map((id) => ({ id: `current:${id}`, title: 't', text: 'x', sources: [], expires_at: '2027-02-01T00:00:00.000Z' })),
  current_item_copy_snapshot: [],
});
const writes = (calls: { op: string }[]) => calls.filter((call) => call.op !== 'select');
const summaryEdit = (id: string, over: Op = {}): Op => ({ op: 'edit', id, field: 'summary', old: SECOND, new: 'Short.', ...over });

async function run(ops: Op[], rows: Rows, apply: boolean, gate: (cur: Record<string, unknown>) => string = gateVerdict, fail?: (call: { payload?: Record<string, unknown> }) => boolean) {
  const fake = fakeDb(rows, { fail: fail as never });
  const lines: string[] = [];
  const writesAtLine: number[] = [];
  const log = (line: string) => { lines.push(line); writesAtLine.push(fake.calls.length); };
  const summary = await correctLiveBatch(fake.db as never, ops, { apply, now: NOW, screen: noScreen, log, gate });
  return { ...fake, summary, lines, writesAtLine, text: lines.join('\n') };
}

describe('publish gate on edits', () => {
  it('refuses EVERY edit to an item that would fall under the gate, writes nothing for it, and still applies other items', async () => {
    const ops = [summaryEdit(A), { op: 'edit', id: A, field: 'headline', old: 'Headline', new: 'Better headline' }, { op: 'edit', id: B, field: 'headline', old: 'Headline', new: 'Better headline' }];
    const r = await run(ops, world(), true);
    expect(r.summary.refused.map((entry) => entry.n)).toEqual([1, 2]);
    expect(r.summary.refused[0].reason).toContain('summary_too_short');
    expect(r.summary.refused[1].reason).toContain('summary_too_short');
    expect(r.summary.applied.map((entry) => entry.id)).toEqual([B]);
    expect(r.calls.every((call) => !JSON.stringify(call.filters).includes(A))).toBe(true);
    expect(r.rows.current_item[0].headline).toBe(`Headline of ${A}`);
    expect(r.text).toContain(`gate ${A}: before ok, after summary_too_short`);
    expect(r.text).toContain(`gate ${B}: before ok, after ok`);
  });

  it('dry run prints the gate result per edited item and writes nothing', async () => {
    const r = await run([summaryEdit(A, { new: 'Another full sentence that keeps this summary comfortably above the one hundred sixty character floor with room to spare.' }), summaryEdit(B)], world(), false);
    expect(writes(r.calls)).toEqual([]);
    expect(r.text).toContain(`gate ${A}: before ok, after ok`);
    expect(r.text).toContain(`gate ${B}: before ok, after summary_too_short`);
    expect(r.text).toContain('gate: ok');
    expect(r.summary.wouldApply).toHaveLength(1);
  });

  it('applies a passing multi-edit item in order', async () => {
    const lengthy = 'A reworked second sentence that is long enough to keep the summary above the floor even after the follow-up edit lands.';
    const r = await run([summaryEdit(A, { new: lengthy }), summaryEdit(A, { old: 'reworked', new: 'rewritten' })], world(), true);
    expect(r.summary.refused).toEqual([]);
    expect(r.rows.current_item[0].summary).toBe(`${FIRST} ${lengthy.replace('reworked', 'rewritten')}`);
  });

  it('refuses an item that already fails the gate today', async () => {
    const rows = world();
    rows.current_item[0] = good(A, { summary: 'Too short.' });
    const r = await run([{ op: 'edit', id: A, field: 'headline', old: 'Headline', new: 'Better headline' }], rows, true);
    expect(r.summary.refused[0].reason).toContain('already fails the publish gate today (summary_too_short)');
    expect(writes(r.calls)).toEqual([]);
  });

  it('refuses a merge whose combined sources would drop the survivor under the gate', async () => {
    const gate = (cur: Record<string, unknown>) => ((cur.sources as unknown[]).length > 1 ? 'writing_quality' : 'ok');
    const r = await run([{ op: 'merge', id: B, into: A, reason: 'same event' }], world(), true, gate);
    expect(r.summary.refused[0].reason).toContain('survivor would fail the publish gate (writing_quality)');
    expect(writes(r.calls)).toEqual([]);
  });
});

describe('merge parity and partial failure', () => {
  it('sets the survivor columns the worker merge sets: sources, heat, source_tier, last_checked_on, updated_at', async () => {
    const rows = world();
    rows.current_item[1].sources = [{ name: 'Official', url: 'https://o.example/b', tier: 'official' }];
    const r = await run([{ op: 'merge', id: B, into: A, reason: 'same event' }], rows, true, () => 'ok');
    expect(r.rows.current_item[0]).toMatchObject({ heat: 2, source_tier: 'official', last_checked_on: '2026-12-02', updated_at: NOW.toISOString() });
    expect(r.rows.current_item[1]).toMatchObject({ merged_into: A });
  });

  it('prints UNDO before the first write of every op kind', async () => {
    const r = await run([summaryEdit(A, { new: `${SECOND} Plus more.` }), { op: 'merge', id: B, into: C, reason: 'r' }, { op: 'retire', id: A, reason: 'r' }], world(), true, () => 'ok');
    const undo = r.lines.map((line, index) => ({ line, index })).filter(({ line }) => line.startsWith('UNDO'));
    expect(undo.map(({ line }) => line.split(' ')[1])).toEqual(['edit', 'merge', 'retire']);
    expect(undo[0].line).toContain('snapshot row');
    expect(r.writesAtLine[undo[0].index]).toBe(0);
    for (const { index } of undo) {
      expect(r.writesAtLine[index]).toBe(r.writesAtLine[index - 1]);
      expect(r.writesAtLine[index + 1]).toBeGreaterThan(r.writesAtLine[index]);
    }
  });

  it('refuses the merge when the duplicate changed after the run read it, writing nothing', async () => {
    const rows = world();
    const fake = fakeDb(rows);
    const original = fake.db.from.bind(fake.db);
    let raced = false;
    fake.db.from = ((table: string) => {
      if (table === 'knowledge_doc' && !raced) { raced = true; rows.current_item[1].updated_at = '2026-12-02T11:59:00.000Z'; }
      return original(table);
    }) as never;
    const summary = await correctLiveBatch(fake.db as never, [{ op: 'merge', id: B, into: A, reason: 'r' }], { apply: true, now: NOW, screen: noScreen, log: () => {}, gate: () => 'ok' });
    expect(summary.refused[0].reason).toContain('changed');
    expect(fake.calls).toEqual([]);
    expect(rows.current_item[1].merged_into).toBeNull();
  });

  it('marks a mid-op database error failed with the completed steps, runs the remaining ops, and exits non-zero', async () => {
    const fail = (call: { payload?: Record<string, unknown> }) => call.payload !== undefined && 'merged_into' in call.payload;
    const ops: Op[] = [{ op: 'merge', id: B, into: A, reason: 'r' }, { op: 'retire', id: C, reason: 'r' }];
    const r = await run(ops, world(), true, () => 'ok', fail);
    expect(r.summary.failed).toEqual([expect.objectContaining({ n: 1, op: 'merge', completed: ['survivor sources, heat, source_tier, last_checked_on', 'survivor knowledge_doc sources'] })]);
    expect(r.summary.applied.map((entry) => entry.id)).toEqual([C]);
    expect(r.text).toContain('failed #1 merge');
    expect(r.text).toContain('UNDO merge');

    const client = fakeDb(world(), { fail });
    const dir = await import('node:fs/promises').then(async (fs) => {
      const path = await import('node:path');
      const os = await import('node:os');
      const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'batch-'));
      await fs.writeFile(path.join(tmp, 'ok.json'), JSON.stringify(ops));
      return tmp;
    });
    await expect(main([], { env: { BATCH: 'ok.json', APPLY_BATCH: 'true' }, client: client.db, batchDir: dir, now: NOW, screen: noScreen, log: () => {}, gate: () => 'ok' })).rejects.toThrow(/1 op\(s\) failed/);
  });
});

describe('batch file', () => {
  it('rejects an unknown key, such as a misspelt verified, naming the key', () => {
    const op = { op: 'retire', id: A, reason: 'r', verfied: true };
    expect(() => parseBatch(JSON.stringify([op]))).toThrow(/unknown key "verfied"/);
  });

  it('rejects a carry key with a clear message', () => {
    const op = { op: 'merge', id: A, into: B, reason: 'r', carry: ['x'] };
    expect(() => parseBatch(JSON.stringify([op]))).toThrow(/carry is not supported; put carried facts in an edit on the survivor/);
  });

  it('keeps every edited item of the committed 2026-12-02 batch above the publish gate against the committed live-item fixture', async () => {
    const fixture = JSON.parse(await readFile(new URL('./fixtures/live-items-2026-12-02.json', import.meta.url), 'utf8'));
    const ops = await loadBatch('2026-12-02-feed-audit.json');
    expect(ops.some((op: Op) => 'carry' in op)).toBe(false);
    const fake = fakeDb({ current_item: rowsFromPublicItems(fixture), knowledge_doc: [], current_item_copy_snapshot: [] });
    const lines: string[] = [];
    const summary = await correctLiveBatch(fake.db as never, ops, { apply: false, now: NOW, screen: (text: string) => screenTopicOutput([text]), log: (line: string) => lines.push(line) });
    expect(summary.refused).toEqual([]);
    expect(summary.wouldApply).toHaveLength(ops.length);
    const edited = [...new Set(ops.filter((op: Op) => op.op === 'edit').map((op: Op) => op.id))];
    for (const id of edited) expect(lines).toContain(`gate ${id}: before ok, after ok`);
    expect(writes(fake.calls)).toEqual([]);
  });
});
