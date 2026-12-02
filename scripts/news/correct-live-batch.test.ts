import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { correctLiveBatch, main } from './correct-live-batch.mjs';
import { fakeDb, item, NOW } from './live-batch.test-helpers';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const noScreen = () => null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Op = Record<string, any>;
const edit = (over: Op = {}): Op => ({ op: 'edit', id: A, field: 'summary', old: 'Lead sentence.', new: 'Corrected sentence.', ...over });

type Extra = { gate?: (cur: Record<string, unknown>) => string; fail?: (call: { table: string; op: string; payload?: Record<string, unknown> }) => boolean };

async function run(ops: Op[], rows: Record<string, Record<string, unknown>[]>, apply = false, screen: (text: string) => string | null = noScreen, extra: Extra = {}) {
  const fake = fakeDb(rows, { fail: extra.fail });
  const lines: string[] = [];
  const writesAtLine: number[] = [];
  const log = (line: string) => { lines.push(line); writesAtLine.push(fake.calls.length); };
  const summary = await correctLiveBatch(fake.db as never, ops, { apply, now: NOW, screen, log, gate: extra.gate ?? (() => 'ok') });
  return { ...fake, summary, lines, writesAtLine, text: lines.join('\n') };
}
const world = () => ({ current_item: [item(A), item(B), item(C)], knowledge_doc: [{ id: `current:${A}`, title: 't', text: 'x', sources: [], expires_at: '2027-02-01T00:00:00.000Z' }, { id: `current:${B}`, title: 't', text: 'x', sources: [], expires_at: '2027-02-01T00:00:00.000Z' }], current_item_copy_snapshot: [] });
const writes = (calls: { op: string }[]) => calls.filter((call) => call.op !== 'select');

describe('dry run', () => {
  it('writes nothing and prints the old and new text in full', async () => {
    const r = await run([edit(), edit({ id: B, field: 'headline', old: 'Headline', new: 'Better headline' }), { op: 'merge', id: B, into: A, reason: 'same event' }, { op: 'retire', id: B, reason: 'not news' }], world());
    expect(writes(r.calls)).toEqual([]);
    expect(r.summary.wouldApply).toHaveLength(3);
    expect(r.summary.refused).toEqual([expect.objectContaining({ n: 4, reason: expect.stringContaining('already') })]);
    expect(r.text).toContain('would apply #1 edit summary');
    expect(r.text).toContain('old: "Lead sentence."');
    expect(r.text).toContain('new: "Corrected sentence."');
    expect(r.text).toContain(`would apply #3 merge ${B}`);
    expect(r.text).toContain('dry run summary: applied 0, would apply 3, refused 1, failed 0');
  });
});

describe('apply edits', () => {
  it('snapshots the old copy, updates one column plus updated_at, and mirrors the doc title', async () => {
    const r = await run([edit({ field: 'headline', old: 'Headline of', new: 'Fixed headline for' })], world(), true);
    expect(r.calls.map((call) => `${call.table}:${call.op}`)).toEqual(['current_item_copy_snapshot:insert', 'current_item:update', 'knowledge_doc:update']);
    expect(r.calls[0].payload).toMatchObject({ current_item_id: A, headline: `Headline of ${A}`, summary: 'Lead sentence. Second sentence.', reason: 'manual_correction', writing_score: 8 });
    expect(r.calls[1].payload).toEqual({ headline: `Fixed headline for ${A}`, updated_at: NOW.toISOString() });
    expect(r.calls[1].filters).toContainEqual(['eq', 'updated_at', '2026-12-01T00:00:00.000Z']);
    expect(r.calls[2].payload).toEqual({ title: `Fixed headline for ${A}`, updated_at: NOW.toISOString() });
    expect(r.calls[2].filters).toContainEqual(['eq', 'id', `current:${A}`]);
    expect(r.text).toContain(`node scripts/news/restore-copy-snapshot.mjs --id ${A} --no-dry-run`);
  });

  it('mirrors summary and detail into the doc text', async () => {
    const r = await run([edit(), edit({ field: 'detail', old: 'Another', new: 'A further' })], world(), true);
    const docs = r.calls.filter((call) => call.table === 'knowledge_doc');
    expect(docs[0].payload).toEqual({ text: 'Corrected sentence. Second sentence. Body paragraph. Another body paragraph.', updated_at: NOW.toISOString() });
    expect(docs[1].payload).toMatchObject({ text: 'Corrected sentence. Second sentence. Body paragraph. A further body paragraph.' });
  });

  it('applies two edits to one field in order against the running text, with one snapshot', async () => {
    const r = await run([edit(), edit({ old: 'Corrected sentence. Second', new: 'Final first. Second' })], world(), true);
    expect(r.summary.applied).toHaveLength(2);
    expect(r.calls.filter((call) => call.table === 'current_item_copy_snapshot')).toHaveLength(1);
    expect(r.rows.current_item[0].summary).toBe('Final first. Second sentence.');
    expect(r.calls.filter((call) => call.table === 'current_item')[1].filters).toContainEqual(['eq', 'updated_at', NOW.toISOString()]);
  });

  it('replaces only the claim of the named fact and does not mirror the doc', async () => {
    const r = await run([{ op: 'edit', id: A, field: 'facts', factId: 'f1', old: 'Original claim.', new: 'Fixed claim.' }], world(), true);
    expect(r.rows.current_item[0].facts).toEqual([{ id: 'f1', claim: 'Fixed claim.', confidence: 'reported' }, { id: 'f2', claim: 'Other claim.' }]);
    expect(r.calls.some((call) => call.table === 'knowledge_doc')).toBe(false);
    expect(r.calls[0].payload).toMatchObject({ facts: [{ id: 'f1', claim: 'Original claim.', confidence: 'reported' }, { id: 'f2', claim: 'Other claim.' }] });
  });

  it('does not overwrite a row that changed under the run', async () => {
    const rows = world();
    const fake = fakeDb(rows);
    const original = fake.db.from.bind(fake.db);
    let raced = false;
    fake.db.from = ((table: string) => {
      if (table === 'current_item_copy_snapshot' && !raced) { raced = true; rows.current_item[0].updated_at = '2026-12-02T11:59:00.000Z'; }
      return original(table);
    }) as never;
    const lines: string[] = [];
    const summary = await correctLiveBatch(fake.db as never, [edit()], { apply: true, now: NOW, screen: noScreen, log: (l: string) => lines.push(l), gate: () => 'ok' });
    expect(summary.refused[0].reason).toContain('changed during the run');
    expect(rows.current_item[0].summary).toBe('Lead sentence. Second sentence.');
  });
});

describe('edit refusals never stop the other ops', () => {
  const cases: [string, Op, Record<string, unknown>, string][] = [
    ['not live', edit(), { expires_at: '2026-01-01T00:00:00.000Z' }, 'not a published live item'],
    ['retracted', edit(), { retracted_at: '2026-12-01T00:00:00.000Z' }, 'not a published live item'],
    ['old missing', edit({ old: 'Never there.' }), {}, 'text changed since the audit'],
    ['old twice', edit({ old: 'sentence' }), {}, 'not unique (2 occurrences'],
    ['fact id missing', { op: 'edit', id: A, field: 'facts', factId: 'f9', claim: 'x' }, {}, 'fact "f9" not found'],
    ['fact claim moved', { op: 'edit', id: A, field: 'facts', factId: 'f1', old: 'Stale.', claim: 'x' }, {}, 'fact claim changed'],
    ['headline too long', edit({ field: 'headline', old: 'Headline', new: 'H'.repeat(141) }), {}, 'the pipeline cap is 140'],
    ['unverified', edit({ verified: false }), {}, 'verified:false'],
  ];
  for (const [name, op, over, reason] of cases) {
    it(`${name}: refused, and the next op still applies`, async () => {
      const rows = world();
      Object.assign(rows.current_item[0], over);
      const r = await run([op, edit({ id: B })], rows, true);
      expect(r.summary.refused).toEqual([expect.objectContaining({ n: 1, reason: expect.stringContaining(reason) })]);
      expect(r.summary.applied).toEqual([expect.objectContaining({ n: 2, id: B })]);
      expect(r.rows.current_item[1].summary).toBe('Corrected sentence. Second sentence.');
      expect(r.rows.current_item[0].summary).not.toContain('Corrected');
    });
  }

  it('refuses text that fails the redline screen', async () => {
    const r = await run([edit()], world(), true, () => 'hit');
    expect(r.summary.refused[0].reason).toContain('redline screen');
    expect(writes(r.calls)).toEqual([]);
  });

  it('refuses an item that does not exist', async () => {
    const r = await run([edit({ id: '44444444-4444-4444-8444-444444444444' })], world());
    expect(r.summary.refused[0].reason).toBe('no such current_item');
  });
});

describe('merge', () => {
  it('uses the worker merge: unions sources into the survivor, hides the duplicate and its doc', async () => {
    const r = await run([{ op: 'merge', id: B, into: A, reason: 'same event' }], world(), true);
    expect(r.rows.current_item[0].sources).toEqual([
      { name: 'Billboard', url: `https://b.example/${A}`, tier: 'established' },
      { name: 'Billboard', url: `https://b.example/${B}`, tier: 'established' },
    ]);
    expect(r.rows.current_item[0].heat).toBe(2);
    expect(r.rows.current_item[1]).toMatchObject({ merged_into: A, headline: `Headline of ${B}` });
    expect(new Date(String(r.rows.current_item[1].expires_at)).getTime()).toBeGreaterThan(0);
    expect(r.rows.knowledge_doc[1].expires_at).toBe(NOW.toISOString());
    expect(r.rows.knowledge_doc[0].sources).toHaveLength(2);
    expect(r.text).toContain(`UNDO merge ${B} into ${A}: on ${B} set merged_into = null, expires_at = "2027-02-01T00:00:00.000Z"`);
    expect(r.text).toMatch(new RegExp(`on ${A} set updated_at = "[^"]+", sources = `));
  });

  const refusals: [string, Op[], Record<string, unknown>, string][] = [
    ['into itself', [{ op: 'merge', id: A, into: A, reason: 'r' }], {}, 'into itself'],
    ['into a non-live survivor', [{ op: 'merge', id: B, into: C, reason: 'r' }], { 2: { redline_ok: false } }, 'survivor: not a published live item'],
    ['into a survivor merged earlier in the batch', [{ op: 'merge', id: A, into: B, reason: 'r' }, { op: 'merge', id: C, into: A, reason: 'r' }], {}, 'survivor was already merged'],
    ['into a survivor retired earlier in the batch', [{ op: 'retire', id: A, reason: 'r' }, { op: 'merge', id: C, into: A, reason: 'r' }], {}, 'survivor was already retired'],
    ['of an item that already absorbed another', [{ op: 'merge', id: B, into: A, reason: 'r' }, { op: 'merge', id: A, into: C, reason: 'r' }], {}, 'already absorbed'],
    ['across eras', [{ op: 'merge', id: B, into: A, reason: 'r' }], { 1: { era_id: 'era-2' } }, 'different eras'],
  ];
  for (const [name, ops, patches, reason] of refusals) {
    it(`refuses a merge ${name}`, async () => {
      const rows = world();
      for (const [index, patch] of Object.entries(patches)) Object.assign(rows.current_item[Number(index)], patch);
      for (const apply of [false, true]) {
        const r = await run(ops, structuredClone(rows), apply);
        expect(r.summary.refused.map((entry) => entry.reason).join('|')).toContain(reason);
      }
    });
  }
});

describe('retire', () => {
  it('sets expires_at to now, hides the doc, and prints the previous values for the undo', async () => {
    const r = await run([{ op: 'retire', id: A, reason: 'not news' }], world(), true);
    expect(r.rows.current_item[0]).toMatchObject({ expires_at: NOW.toISOString(), updated_at: NOW.toISOString(), redline_ok: true });
    expect(r.rows.knowledge_doc[0].expires_at).toBe(NOW.toISOString());
    expect(r.text).toContain('expires_at: "2027-02-01T00:00:00.000Z" ->');
    expect(r.text).toContain(`UNDO retire ${A}: set expires_at = "2027-02-01T00:00:00.000Z"`);
    expect(r.calls.map((call) => `${call.table}:${call.op}`)).toEqual(['current_item:update', 'knowledge_doc:update']);
  });
});

describe('main', () => {
  const noDb = { from() { throw new Error('a query ran'); } };
  const dirWith = async (content: string) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'batch-'));
    await writeFile(path.join(dir, 'ok.json'), content);
    return dir;
  };
  const env = (extra: Record<string, string> = {}) => ({ BATCH: 'ok.json', ...extra });

  it('fails the whole run on a malformed file before any query', async () => {
    const bad = [
      'not json', '[]', '{}', JSON.stringify([{ op: 'edit', id: 'nope', field: 'summary', old: 'a', new: 'b' }]),
      JSON.stringify([edit(), { op: 'zap', id: A }]), JSON.stringify([edit({ field: 'body' })]), JSON.stringify([edit({ old: '' })]),
      JSON.stringify([{ op: 'merge', id: A, into: 'x', reason: 'r' }]), JSON.stringify([{ op: 'retire', id: A, reason: ' ' }]),
      JSON.stringify([edit(), { op: 'retire', id: B, reason: 'r', verfied: true }]),
    ];
    for (const content of bad) {
      await expect(main([], { env: env(), client: noDb, batchDir: await dirWith(content), screen: noScreen, log: () => {} })).rejects.toThrow(/malformed batch/);
    }
  });

  it('rejects bad batch names without touching the filesystem or database', async () => {
    for (const name of ['../x.json', 'a/b.json', 'A.json', 'x.txt', '.json', '-a.json', `${'a'.repeat(90)}.json`, 'a b.json']) {
      await expect(main([], { env: { BATCH: name }, client: noDb })).rejects.toThrow(/BATCH must be a file name/);
    }
  });

  it('refuses to combine with the video or headline modes', async () => {
    for (const extra of [{ PAIRS: `${A}:abcdefghijk` }, { ITEM_ID: A }, { NEW_HEADLINE: 'x' }]) {
      await expect(main([], { env: env(extra), client: noDb, batchDir: await dirWith(JSON.stringify([edit()])) })).rejects.toThrow(/cannot combine/);
    }
  });

  it('names the missing env', async () => {
    await expect(main([], { env: {} })).rejects.toThrow(/missing env: BATCH/);
    await expect(main([], { env: env(), batchDir: await dirWith(JSON.stringify([edit()])) })).rejects.toThrow(/missing env: SUPABASE_URL/);
    await expect(main(['--x'], { env: env() })).rejects.toThrow(/takes no arguments/);
  });

  it('runs a dry run by default and applies only on APPLY_BATCH=true', async () => {
    const dir = await dirWith(JSON.stringify([edit()]));
    const dry = fakeDb(world());
    await main([], { env: env(), client: dry.db, batchDir: dir, now: NOW, screen: noScreen, log: () => {}, gate: () => 'ok' });
    expect(writes(dry.calls)).toEqual([]);
    const live = fakeDb(world());
    await main([], { env: env({ APPLY_BATCH: 'true' }), client: live.db, batchDir: dir, now: NOW, screen: noScreen, log: () => {}, gate: () => 'ok' });
    expect(writes(live.calls).length).toBeGreaterThan(0);
  });

  it('the committed 2026-12-02 batch is well formed and edits come before merges and retires', async () => {
    const { loadBatch } = await import('./live-batch-file.mjs');
    const ops = await loadBatch('2026-12-02-feed-audit.json');
    const lastEdit = ops.map((op: Op) => op.op).lastIndexOf('edit');
    const firstOther = ops.findIndex((op: Op) => op.op !== 'edit');
    expect(lastEdit).toBeLessThan(firstOther);
    expect(ops.some((op: Op) => op.verified === false)).toBe(false);
  });
});
