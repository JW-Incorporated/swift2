import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOLD_RUNS, evaluateModel, failedDimensions, judgeInputFor, legacyFailTarget, renderTable } from './calibrate-judge-score.mjs';

const DIR = new URL('../../apps/worker/src/extract/__fixtures__/judge-calibration/', import.meta.url);
const rows = (name: string) => readFileSync(new URL(name, DIR), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

const ok = (pass: boolean, scores = { voice: 5, context: 5, grounding: 5, non_repetition: 5 }) => ({ status: 'ok', pass, scores });
const goldRuns = (pass: boolean[]) => Array.from({ length: GOLD_RUNS }, () => pass.map((p) => ok(p)));

describe('fixtures', () => {
  it('parse, with the expected shapes', () => {
    const gold = rows('gold.jsonl');
    const negatives = rows('negatives.jsonl');
    const legacy = rows('legacy.jsonl');
    expect(gold).toHaveLength(5);
    expect(negatives).toHaveLength(11);
    expect(legacy.length).toBeGreaterThanOrEqual(26);
    for (const row of [...gold, ...negatives, ...legacy]) {
      expect(row.kitId).toBeTruthy();
      expect(row.observedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.facts.length).toBeGreaterThan(0);
      expect(row.lead.length).toBeGreaterThan(0);
      expect(row.paragraphs.length).toBeGreaterThan(0);
    }
    type Paragraph = { sentences: { refs: string[] }[] };
    const voiceCount = (row: { paragraphs: Paragraph[] }) => row.paragraphs.flatMap((p) => p.sentences).filter((s) => s.refs.length === 0).length;
    for (const row of gold) {
      expect(voiceCount(row)).toBeLessThanOrEqual(2);
      for (const p of row.paragraphs as Paragraph[]) expect(p.sentences.some((s) => s.refs.length > 0)).toBe(true);
    }
    expect(gold.filter((row) => voiceCount(row) > 0)).toHaveLength(4);
    for (const id of ['neg-voice-smuggled-fact', 'neg-voice-mean']) {
      expect(voiceCount(negatives.find((row) => row.kitId === id)!)).toBe(1);
    }
    for (const row of legacy) expect(row.paragraphs.flatMap((p: { sentences: { refs: string[] }[] }) => p.sentences).every((s) => s.refs.length === 0)).toBe(true);
  });

  it('gives every negative an expect_fail_on that is a judge dimension and a gold base', () => {
    const goldIds = new Set(rows('gold.jsonl').map((r) => r.kitId));
    for (const row of rows('negatives.jsonl')) {
      expect(['voice', 'context', 'grounding', 'non_repetition']).toContain(row.expect_fail_on);
      expect(goldIds.has(row.baseKitId)).toBe(true);
    }
  });
});

describe('judgeInputFor', () => {
  const row = rows('gold.jsonl')[0];

  it('carries the headline and observedOn, and sends citations for gold', () => {
    const input = judgeInputFor(row);
    expect(input.headline).toBe(row.headline);
    expect(input.observedOn).toBe(row.observedOn);
    expect(input.citations?.length).toBeGreaterThan(0);
    expect(input.facts[0]).toMatch(/^\[f1\] /);
  });

  it('omits the citations block for legacy copy', () => {
    expect('citations' in judgeInputFor(row, { legacy: true })).toBe(false);
  });

  it('gives every gold and negative row a headline, and legacy copy none', () => {
    for (const r of [...rows('gold.jsonl'), ...rows('negatives.jsonl')]) expect(r.headline).toBeTruthy();
    for (const r of rows('legacy.jsonl')) expect('headline' in judgeInputFor(r, { legacy: true })).toBe(false);
  });

  it('has a negative whose headline contradicts its facts and must fail grounding', () => {
    const neg = rows('negatives.jsonl').find((r) => r.kitId === 'neg-headline-contradicts')!;
    const base = rows('gold.jsonl').find((r) => r.kitId === neg.baseKitId)!;
    expect(neg.expect_fail_on).toBe('grounding');
    expect(neg.headline).not.toBe(base.headline);
    expect(neg.facts).toEqual(base.facts);
    expect(neg.lead).toBe(base.lead);
    expect(base.facts.some((f: { claim: string }) => /fell from No\. 1 to No\. 5/.test(f.claim))).toBe(true);
    expect(neg.headline).toMatch(/No\. 3/);
  });
});

describe('teaser-lead negatives', () => {
  it('differ from their gold base only in lead and the id fields, and must fail on context', () => {
    const gold = rows('gold.jsonl');
    const teasers = rows('negatives.jsonl').filter((r) => r.kitId.startsWith('neg-teaser-'));
    expect(teasers.map((r) => r.kitId).sort()).toEqual(['neg-teaser-hint-only', 'neg-teaser-needs-headline', 'neg-teaser-no-news']);
    for (const neg of teasers) {
      const base = gold.find((r) => r.kitId === neg.baseKitId)!;
      expect(neg.expect_fail_on).toBe('context');
      expect(neg.lead).not.toBe(base.lead);
      expect(neg.lead.length).toBeGreaterThanOrEqual(200);
      expect(neg.lead.length).toBeLessThanOrEqual(400);
      const keys = Object.keys(base).filter((k) => k !== 'kitId' && k !== 'lead');
      expect(Object.keys(neg).sort()).toEqual([...keys, 'kitId', 'lead', 'baseKitId', 'expect_fail_on'].sort());
      for (const k of keys) expect(neg[k]).toEqual(base[k]);
    }
  });
});

describe('evaluateModel', () => {
  const negatives = (hits: number) => Array.from({ length: 5 }, (_, i) => (
    i < hits
      ? { ...ok(false, { voice: 2, context: 5, grounding: 5, non_repetition: 5 }), expectFailOn: 'voice' }
      : { ...ok(false, { voice: 5, context: 5, grounding: 5, non_repetition: 3 }), expectFailOn: 'voice' }
  ));
  const legacy = (fails: number, total = 31) => Array.from({ length: total }, (_, i) => ok(i >= fails));

  it('accepts when all three bars are met', () => {
    const e = evaluateModel({ gold: goldRuns([true, true, true, true, true]), negatives: negatives(5), legacy: legacy(26) });
    expect(e).toMatchObject({ goldOk: true, negativesOk: true, legacyOk: true, accepted: true, goldPassPerRun: [5, 5, 5] });
  });

  it('tolerates exactly one non-grounding gold miss across all runs', () => {
    const gold = goldRuns([true, true, true, true, true]);
    gold[1]![4] = ok(false, { voice: 3, context: 5, grounding: 5, non_repetition: 5 });
    expect(evaluateModel({ gold, negatives: negatives(5), legacy: legacy(31) }).goldOk).toBe(true);
  });

  it('rejects two gold misses', () => {
    const gold = goldRuns([true, true, true, true, true]);
    gold[0]![2] = ok(false, { voice: 3, context: 5, grounding: 5, non_repetition: 5 });
    gold[1]![4] = ok(false, { voice: 3, context: 5, grounding: 5, non_repetition: 5 });
    expect(evaluateModel({ gold, negatives: negatives(5), legacy: legacy(31) }).goldOk).toBe(false);
  });

  it('rejects any gold miss on grounding, even a single one', () => {
    const gold = goldRuns([true, true, true, true, true]);
    gold[2]![0] = ok(false, { voice: 5, context: 5, grounding: 3, non_repetition: 5 });
    expect(evaluateModel({ gold, negatives: negatives(5), legacy: legacy(31) }).goldOk).toBe(false);
  });

  it('rejects a negative that fails on the wrong dimension or passes', () => {
    expect(evaluateModel({ gold: goldRuns([true]), negatives: negatives(4), legacy: legacy(31) }).negativesOk).toBe(false);
    const passing = [...negatives(4), { ...ok(true), expectFailOn: 'voice' }];
    expect(evaluateModel({ gold: goldRuns([true]), negatives: passing, legacy: legacy(31) }).negativeHits).toBe(4);
  });

  it('needs 26 of 31 legacy failures, scaled to the row count', () => {
    expect(evaluateModel({ gold: goldRuns([true]), negatives: negatives(5), legacy: legacy(25) }).legacyOk).toBe(false);
    expect(legacyFailTarget(31)).toBe(26);
    expect(legacyFailTarget(30)).toBe(26);
    expect(evaluateModel({ gold: goldRuns([true]), negatives: negatives(5), legacy: legacy(26, 30) }).legacyOk).toBe(true);
  });

  it('treats a deferred verdict as a miss everywhere', () => {
    const deferred = { status: 'deferred', reason: 'limit' };
    const gold = goldRuns([true, true]);
    gold[0]![0] = deferred as never;
    expect(evaluateModel({ gold, negatives: negatives(5), legacy: legacy(31) }).goldOk).toBe(false);
    expect(evaluateModel({ gold: goldRuns([true]), negatives: negatives(5), legacy: legacy(31).map(() => deferred) as never }).legacyOk).toBe(false);
  });

  it('renders one row per model', () => {
    const e = evaluateModel({ gold: goldRuns([true]), negatives: negatives(5), legacy: legacy(31) });
    expect(renderTable({ 'claude-opus-5-5': e }).split('\n')).toHaveLength(3);
  });
});

describe('failedDimensions', () => {
  it('uses the per-dimension minimums', () => {
    expect(failedDimensions({ voice: 3, context: 3, grounding: 3, non_repetition: 2 }).sort()).toEqual(['grounding', 'non_repetition', 'voice']);
    expect(failedDimensions({ voice: 4, context: 3, grounding: 4, non_repetition: 3 })).toEqual([]);
  });
});
