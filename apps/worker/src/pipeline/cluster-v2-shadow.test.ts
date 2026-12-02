import { describe, expect, it, vi } from 'vitest';
import {
  buildClusterV2RarityTable,
  clusterBatch,
  CrossOutletSimilarityProvider,
  explainClusterV2,
  type ClusterableItem,
} from '@swift2/shared/news';
import {
  applyClusterV2,
  cleanClusterTitle,
  emptyClusterV2Stats,
  parseClusterV2Mode,
  type CandidateRow,
} from './cluster-v2-shadow';

const provider = new CrossOutletSimilarityProvider();
const SUBJECT = ['taylor swift', 'taylor', 'swift'];
const key = (i: ClusterableItem): string => provider.computeKey(i, SUBJECT);

// The inputs of the existing cluster-diagnostics "never drifts" test.
const INPUTS: ClusterableItem[] = [
  { id: 'i0', title: 'Vera Wang addresses rumors about a possible Taylor Swift wedding dress', publishedAt: '2026-08-20T10:00:00Z', url: 'https://www.vogue.com/a' },
  { id: 'i1', title: 'Vera Wang speaks out on the Taylor Swift wedding gown buzz', publishedAt: '2026-08-20T14:30:00Z', url: 'https://wwd.com/b' },
  { id: 'i2', title: 'Speculation grows that Vera Wang could design a wedding dress', publishedAt: '2026-08-20T19:00:00Z' },
  { id: 'i3', title: 'Taylor Swift Announces New Album at Midnight', publishedAt: '2026-08-20T10:00:00Z', snippet: 'The pop star surprised fans.' },
  { id: 'i4', title: 'Taylor Swift Spotted Courtside at Chiefs Game', publishedAt: '2026-08-20T10:05:00Z' },
  { id: 'i5', title: 'Taylor Swift Announces New Album at Midnight', publishedAt: '2026-08-23T10:00:00Z' },
  { id: 'i6', title: 'Some headline', url: 'https://www.forbes.com/sites/x/story/?utm=1' },
  { id: 'i7', title: 'A different headline', url: 'http://forbes.com/sites/x/story/' },
  { id: 'i8', title: 'Shaq and Vera Wang attend', publishedAt: '2026-08-20T11:00:00Z' },
  { id: 'i9', title: 'Shaq Jordan Attend', publishedAt: '2026-08-20T12:00:00Z' },
];
const rowOf = (storyId: string, i: ClusterableItem): CandidateRow => ({
  story_id: storyId,
  similarity_key: key(i),
  title: i.title,
  url: i.url ?? null,
});
const ROWS: CandidateRow[] = [
  rowOf('s-old', { id: 'o1', title: 'Vera Wang wedding dress rumors grow - Vogue', publishedAt: '2026-08-20T08:00:00Z' }),
  rowOf('s-old2', { id: 'o2', title: 'Chiefs Game Courtside Spotted | Yahoo Sports', publishedAt: '2026-08-20T09:00:00Z' }),
];
const currentFor = (items: ClusterableItem[], rows: CandidateRow[] = ROWS) =>
  clusterBatch(
    items,
    [...new Set(rows.map((r) => r.story_id))].map((id) => ({
      id,
      similarityKeys: rows.filter((r) => r.story_id === id).map((r) => r.similarity_key),
    })),
    provider,
    { threshold: 1, subjectTerms: SUBJECT },
  );
const run = (rawMode: string | undefined, items = INPUTS, extra: Partial<Parameters<typeof applyClusterV2>[0]> = {}) => {
  const lines: string[] = [];
  const warnings: string[] = [];
  const stats = emptyClusterV2Stats();
  const current = currentFor(items);
  const out = applyClusterV2({ rawMode, windowHours: 72, rows: ROWS, current, stats, log: (l) => lines.push(l), warn: (l) => warnings.push(l), ...extra });
  return { out, current, lines, warnings, stats };
};

describe('parseClusterV2Mode', () => {
  it.each([
    [undefined, 'shadow'],
    ['', 'shadow'],
    ['off', 'off'],
    ['shadow', 'shadow'],
    [' ON ', 'on'],
  ])('%j -> %s without a warning', (raw, mode) => {
    expect(parseClusterV2Mode(raw)).toEqual({ mode });
  });

  it('treats garbage as shadow and warns once', () => {
    const r = run('maybe');
    expect(parseClusterV2Mode('maybe').mode).toBe('shadow');
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('NEWS_CLUSTER_V2="maybe"');
    expect(r.out).toBe(r.current);
  });
});

describe('applyClusterV2', () => {
  it('shadow leaves the real assignment byte-identical to the current rule', () => {
    const before = JSON.stringify(currentFor(INPUTS));
    for (const mode of [undefined, 'shadow', 'off', 'junk']) {
      const r = run(mode);
      expect(r.out).toBe(r.current);
      expect(JSON.stringify(r.out)).toBe(before);
    }
  });

  it('shadow survives a throwing v2: counted, one line, current decision kept', () => {
    const before = JSON.stringify(currentFor(INPUTS));
    for (const mode of ['shadow', 'on']) {
      const r = run(mode, INPUTS, { v2: () => { throw new Error('boom'); } });
      expect(JSON.stringify(r.out)).toBe(before);
      expect(r.stats.clusterShadowErrors).toBe(1);
      expect(r.lines.filter((l) => l.includes('v2_error'))).toEqual([`news-worker: cluster: v2_error mode=${mode} boom`]);
    }
  });

  it('off does not compute v2', () => {
    const v2 = vi.fn();
    const r = run('off', INPUTS, { v2 });
    expect(v2).not.toHaveBeenCalled();
    expect(r.lines).toEqual(['news-worker: cluster: candidates=2 window_h=72 stories=2']);
  });

  it('shadow logs each disagreement and counts every item', () => {
    const r = run('shadow');
    const s = r.stats;
    expect(s.clusterCandidates).toBe(2);
    const counted = s.clusterShadowAgree + s.clusterShadowJoinOnly + s.clusterShadowSplitOnly + s.clusterShadowDifferentStory;
    expect(counted).toBe(INPUTS.length);
    const shadow = r.lines.filter((l) => l.includes('cluster: shadow '));
    expect(shadow).toHaveLength(counted - s.clusterShadowAgree);
    expect(shadow.length).toBeGreaterThan(0);
    for (const l of shadow) {
      expect(l).toMatch(/^news-worker: cluster: shadow host=\S+ title=".*" current=(new_story|story=\S+|batch_story=\d+) v2=(new_story|story=\S+|batch_story=\d+)( rule=(url|similarity) hours_apart=(\d+\.\d|unknown) cosine=\d\.\d\d shared_rare=\d+ words=\[[^\]]*\])?$/);
      expect(l.length).toBeLessThan(400);
    }
    for (const v of Object.values(s)) expect(typeof v).toBe('number');
  });

  it('on assigns by v2 and logs each join', () => {
    const items: ClusterableItem[] = [
      { id: 'a', title: 'Zephyr quokka marimba falls', publishedAt: '2026-08-20T10:00:00Z', url: 'https://a.com/1' },
      { id: 'b', title: 'Zephyr quokka marimba obelisk', publishedAt: '2026-08-20T11:00:00Z', url: 'https://b.com/2' },
    ];
    const filler = Array.from({ length: 30 }, (_, i) =>
      rowOf(`f${i}`, { id: `f${i}`, title: `Fillerword${i} otherword${i}`, publishedAt: '2026-08-19T00:00:00Z' }),
    );
    const r = run('on', items, { rows: [...ROWS, ...filler] });
    expect(r.current.assignments.map((a) => a.newStoryIndex)).toEqual([0, 1]);
    expect(r.out.assignments.map((a) => [a.item.id, a.newStoryIndex, a.score])).toEqual([
      ['a', 0, 0],
      ['b', 0, 1],
    ]);
    expect(r.out.newStoryCount).toBe(1);
    expect(r.out.assignments[1]?.similarityKey).toBe(r.current.assignments[1]?.similarityKey);
    const joins = r.lines.filter((l) => l.includes('cluster: join '));
    expect(joins).toHaveLength(1);
    expect(joins[0]).toMatch(/^news-worker: cluster: join host=b\.com title="Zephyr quokka marimba obelisk" batch_story=0 rule=similarity hours_apart=1\.0 cosine=\d\.\d\d shared_rare=3 words=\[zephyr,quokka,marimba\]$/);
  });

  it('warns when the candidate query returns exactly 1000 rows', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ ...ROWS[0]!, story_id: `s${i}` }));
    const r = run('off', INPUTS, { rows });
    expect(r.stats.clusterCandidates).toBe(1000);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('may be truncated');
  });
});

describe('cleanClusterTitle', () => {
  it('strips the outlet suffix so outlet names never count as shared words', () => {
    expect(cleanClusterTitle('Swift sings - Parade Magazine')).toBe('Swift sings');
    expect(cleanClusterTitle(null)).toBe('');
    const raw = ['Alpha - Parade Magazine', 'Beta - Parade Magazine'];
    const fillerTitles = Array.from({ length: 30 }, (_, i) => `Fillerword${i} otherword${i}`);
    const dirty = buildClusterV2RarityTable([...fillerTitles, ...raw]);
    const item = (id: string, title: string) => ({ id, title, url: '', publishedAtMs: 0 });
    expect(explainClusterV2(item('a', raw[0]!), item('b', raw[1]!), dirty).rule).toBe('similarity');
    const filler = fillerTitles.map((title, i) => rowOf(`f${i}`, { id: `f${i}`, title, publishedAt: '2026-08-19T00:00:00Z' }));
    const items: ClusterableItem[] = [
      { id: 'a', title: raw[0]!, publishedAt: '2026-08-20T10:00:00Z' },
      { id: 'b', title: raw[1]!, publishedAt: '2026-08-20T11:00:00Z' },
    ];
    const r = run('on', items, { rows: [...ROWS, ...filler] });
    expect(r.out.newStoryCount).toBe(2);
  });
});
