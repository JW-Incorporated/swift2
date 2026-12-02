import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildClusterV2RarityTable,
  clusterBatchV2,
  clusterV2Rarity,
  clusterV2Tokens,
  explainClusterV2,
  CLUSTER_V2_MIN_DOCS,
  type ClusterV2Item,
  type ClusterV2RarityTable,
} from './cluster-v2';

interface Side {
  title: string;
  publishedAt: string;
  host: string;
}
interface FixtureRow {
  class: 'same-event' | 'known-miss' | 'hard-negative' | 'precision-gap' | 'current-false-join';
  expectJoin: boolean;
  reason: string;
  a: Side;
  b: Side;
}
const fixture = JSON.parse(
  readFileSync(new URL('./__fixtures__/cluster-v2-pairs.json', import.meta.url), 'utf8'),
) as { rarityTable: ClusterV2RarityTable; pairs: FixtureRow[] };

const H = 3_600_000;
const T0 = Date.parse('2026-12-01T00:00:00Z');
const at = (id: string, title: string, hours: number | undefined, url = ''): ClusterV2Item => ({
  id,
  title,
  url,
  publishedAtMs: hours === undefined ? undefined : T0 + hours * H,
});
// 30 unrelated titles so the made-up words below are rare (score >= 3).
const FILLER = Array.from({ length: 30 }, (_, i) => `fillerword${i} otherword${i}`);
const A = 'Zephyr quokka marimba';
const B = 'Zephyr quokka marimba obelisk tundra falcon';
const C = 'Obelisk tundra falcon';
const table = buildClusterV2RarityTable([...FILLER, A, B, C]);

describe('cluster v2 fixtures (pinned rarity table)', () => {
  it('has the expected classes and stays within 60 rows', () => {
    const counts: Record<string, number> = {};
    for (const p of fixture.pairs) counts[p.class] = (counts[p.class] ?? 0) + 1;
    expect(counts).toEqual({
      'same-event': 12,
      'known-miss': 6,
      'hard-negative': 11,
      'precision-gap': 3,
      'current-false-join': 8,
    });
    for (const p of fixture.pairs) expect(p.expectJoin).toBe(p.class === 'same-event' || p.class === 'precision-gap');
    expect(fixture.rarityTable.n).toBe(553);
  });

  it.each(fixture.pairs.map((p) => [p.reason, p] as const))('%s', (_reason, p) => {
    const side = (s: Side, id: string): ClusterV2Item => ({ id, title: s.title, url: '', publishedAtMs: Date.parse(s.publishedAt) });
    const r = explainClusterV2(side(p.a, 'a'), side(p.b, 'b'), fixture.rarityTable);
    expect(r.rule !== null).toBe(p.expectJoin);
  });
});

describe('clusterV2Tokens / buildClusterV2RarityTable', () => {
  it('drops artist names, generic words and labels, strips possessives and stems', () => {
    expect(clusterV2Tokens("EXCLUSIVE: Taylor Swift's CMAs look stuns fans")).toEqual(['cma', 'stun']);
    expect(clusterV2Tokens('Café parties')).toEqual(['cafe', 'party']);
  });

  it('counts each title once per word and floors n at 20', () => {
    const t = buildClusterV2RarityTable(['Grammy Grammy nominations', 'Grammy snub']);
    expect(t.df).toEqual({ grammy: 2, nomination: 1, snub: 1 });
    expect(t.n).toBe(CLUSTER_V2_MIN_DOCS);
    expect(clusterV2Rarity(t, 'snub')).toBeCloseTo(Math.log(21 / 2) + 1, 10);
  });

  it('is deterministic and independent of title order', () => {
    const titles = [...FILLER, A, B, C];
    expect(buildClusterV2RarityTable(titles)).toEqual(table);
    expect(buildClusterV2RarityTable([...titles].reverse())).toEqual(table);
  });
});

describe('explainClusterV2', () => {
  it('joins within 48h and not beyond, nor with an unknown time', () => {
    expect(explainClusterV2(at('a', A, 0), at('b', B, 47.9), table).rule).toBe('similarity');
    expect(explainClusterV2(at('a', A, 0), at('b', B, 48.1), table).rule).toBeNull();
    expect(explainClusterV2(at('a', A, 0), at('b', B, undefined), table).rule).toBeNull();
  });

  it('joins on an equal canonical URL first, with no time bound', () => {
    const r = explainClusterV2(at('a', 'Totally', 0, 'x.com/a'), at('b', 'Unrelated', 500, 'x.com/a'), table);
    expect(r.rule).toBe('url');
    expect(explainClusterV2(at('a', 'Totally', 0, 'x.com/a'), at('b', 'Unrelated', 1, 'x.com/b'), table).rule).toBeNull();
  });

  it('needs two shared rare words, not just cosine', () => {
    const r = explainClusterV2(at('a', 'Zephyr', 0), at('b', 'Zephyr', 1), table);
    expect(r.cosine).toBeCloseTo(1, 10);
    expect(r.rule).toBeNull();
  });
});

describe('clusterBatchV2', () => {
  it('first-item linkage prevents a chain (A~B, B~C, A!~C)', () => {
    expect(explainClusterV2(at('a', A, 0), at('c', C, 2), table).rule).toBeNull();
    expect(explainClusterV2(at('b', B, 1), at('c', C, 2), table).rule).toBe('similarity');
    const existing = [{ id: 's1', members: [at('a', A, 0), at('b', B, 1)] }];
    const res = clusterBatchV2([at('c', C, 2)], existing, table);
    expect(res.assignments[0]?.existingStoryId).toBeUndefined();
    expect(res.assignments[0]?.newStoryIndex).toBe(0);
    const onlyB = clusterBatchV2([at('c', C, 2)], [{ id: 's2', members: [at('b', B, 1)] }], table);
    expect(onlyB.assignments[0]?.existingStoryId).toBe('s2');
  });

  it('applies the same linkage inside a batch, earliest publish time first', () => {
    const res = clusterBatchV2([at('c', C, 2), at('b', B, 1), at('a', A, 0)], [], table);
    expect(res.assignments.map((x) => [x.item.id, x.newStoryIndex])).toEqual([
      ['a', 0],
      ['b', 0],
      ['c', 1],
    ]);
    expect(res.newStoryCount).toBe(2);
    expect(res.assignments[1]?.match?.rule).toBe('similarity');
  });

  it('picks the qualifying story with the most matching members, first on a tie', () => {
    const s1 = { id: 's1', members: [at('a1', A, 0)] };
    const s2 = { id: 's2', members: [at('a2', A, 0), at('a3', A, 1)] };
    expect(clusterBatchV2([at('n', A, 2)], [s1, s2], table).assignments[0]?.existingStoryId).toBe('s2');
    const s3 = { id: 's3', members: [at('a4', A, 0)] };
    expect(clusterBatchV2([at('n', A, 2)], [s1, s3], table).assignments[0]?.existingStoryId).toBe('s1');
  });
});
