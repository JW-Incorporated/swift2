import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { candidateLine, capped, pickForDay, reviewedIds, reviewedText, selectCandidates, urlKey, vaultIndex } from './current-tier-candidates.mjs';

const NOW = Date.parse('2026-12-13T00:00:00Z');
const item = (over = {}) => ({
  id: 'a',
  headline: 'h',
  observedOn: '2026-12-08',
  status: 'reported',
  sourceTier: 'established',
  heat: 1,
  redlineOk: true,
  expiresAt: '2027-01-01T00:00:00Z',
  sources: [{ url: 'https://variety.com/x/' }],
  ...over,
});
const ids = (items: object[], reviewed = new Set<string>()) =>
  selectCandidates(items as Parameters<typeof selectCandidates>[0], reviewed, NOW).candidates.map((c: { id: string }) => c.id);

describe('selectCandidates', () => {
  it('applies the charter filter: status, source tier, heat, still live', () => {
    expect(
      ids([
        item(),
        item({ id: 'rumor', status: 'rumor' }),
        item({ id: 'weak', sourceTier: 'unverified' }),
        item({ id: 'cold', heat: 0.4 }),
        item({ id: 'expired', expiresAt: '2026-12-01T00:00:00Z' }),
        item({ id: 'held', redlineOk: false }),
      ]),
    ).toEqual(['a']);
  });

  it('puts the hottest first, then the newest', () => {
    expect(ids([item(), item({ id: 'new', observedOn: '2026-12-10' }), item({ id: 'hot', heat: 5 })])).toEqual(['hot', 'new', 'a']);
  });

  it('never re-offers an item on the review list, whatever was decided', () => {
    const [x, y, z] = ['1', '2', '3'].map((n) => n.repeat(8) + '-0000-4000-8000-000000000000') as [string, string, string];
    const reviewed = reviewedIds(`# comment ${z}\n${x} rejected 2026-12-12 gossip\r\n${y} promoted 2026-12-12 t\n`);
    expect(ids([item({ id: x }), item({ id: y }), item({ id: z })], reviewed)).toEqual([z]);
  });

  it('keeps the committed review list readable: every line is a comment or a decision', () => {
    for (const line of reviewedText().split(/\r?\n/).filter(Boolean)) {
      expect(line).toMatch(/^(#|[0-9a-f-]{36} (promoted|covered|rejected) \d{4}-\d\d-\d\d \S)/);
    }
  });

  it('reads the old list and every file of the folder, so a new line is a new file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'reviewed-'));
    try {
      const [x, y, z] = ['1', '2', '3'].map((n) => n.repeat(8) + '-0000-4000-8000-000000000000') as [string, string, string];
      writeFileSync(join(dir, 'old.txt'), `${x} covered 2026-12-12 a`);
      mkdirSync(join(dir, 'days'));
      writeFileSync(join(dir, 'days', '2026-12-22-22222222.txt'), `${y} promoted 2026-12-22 b\n`);
      writeFileSync(join(dir, 'days', '2026-12-22-33333333.txt'), `${z} rejected 2026-12-23 c\n`);
      expect([...reviewedIds(reviewedText(join(dir, 'old.txt'), join(dir, 'days')))]).toEqual([x, y, z]);
      expect([...reviewedIds(reviewedText(join(dir, 'old.txt'), join(dir, 'none')))]).toEqual([x]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('pickForDay', () => {
  const pool = Array.from({ length: 32 }, (_, n) => item({ id: `i${String(n).padStart(2, '0')}`, heat: 100 - n }));
  it('always shows the hottest, and everything else in turn within three days', () => {
    const days = [0, 1, 2].map((d) => pickForDay(pool, NOW + d * 86_400_000).map((i: { id: string }) => i.id));
    for (const day of days) {
      expect(day).toHaveLength(15);
      expect(day.slice(0, 5)).toEqual(['i00', 'i01', 'i02', 'i03', 'i04']);
    }
    expect(new Set(days.flat()).size).toBe(32);
  });
  it('shows a short list whole, once each', () => {
    expect(pickForDay(pool.slice(0, 3), NOW)).toHaveLength(3);
    expect(new Set(pickForDay(pool.slice(0, 12), NOW)).size).toBe(12);
    expect(pickForDay([], NOW)).toEqual([]);
  });
});

describe('urlKey', () => {
  it('keeps the video id, drops tracking, rejects junk', () => {
    expect(urlKey('https://www.youtube.com/watch?v=AbC&t=3')).toBe('youtube.com/watch?v=abc');
    expect(urlKey('https://www.bbc.co.uk/news/articles/1?at_medium=RSS')).toBe('bbc.co.uk/news/articles/1');
    expect(urlKey('nope')).toBeNull();
  });
});

describe('vaultIndex', () => {
  const compare = vaultIndex([
    { year: 2026, month: 10, day: 17, title: 'Taylor closes the Academy Museum Gala', snippet: '' },
    { year: 2026, month: 11, day: 18, title: 'Taylor back on the CMA stage', snippet: '', sourceUrl: 'https://www.variety.com/cmas?utm=1' },
    { year: 2026, month: 10, day: 9, title: 'Taylor sees a football game', snippet: '' },
    { year: 2024, month: 10, day: 17, title: 'Taylor at the Academy Museum Gala, years ago', snippet: '' },
  ]);
  it('finds the same story under a date nine days away, and not one years away', () => {
    const { similar } = compare(item({ observedOn: '2026-10-08', headline: 'Taylor reported as closing the Academy Museum Gala' }));
    expect(similar).toEqual(['2026-10-17 Taylor closes the Academy Museum Gala']);
  });
  it('shows a shared link without treating the story as covered', () => {
    const win = item({ observedOn: '2026-11-18', headline: "Ella Langley's single wins over Taylor's", sources: [{ url: 'https://variety.com/cmas' }] });
    expect(compare(win).sameLink).toEqual(['2026-11-18 Taylor back on the CMA stage']);
    expect(ids([win])).toEqual(['a']);
  });
});

describe('size caps', () => {
  it('bounds a candidate line and keeps only citable links', () => {
    const line = candidateLine(
      item({
        headline: 'x'.repeat(5000),
        sources: [{ url: 'https://news.google.com/rss/articles/z' }, { url: `https://a.test/${'y'.repeat(900)}` }, ...Array.from({ length: 40 }, (_, n) => ({ url: `https://a.test/${n}` }))],
      }),
      () => ({ sameLink: [], similar: [] }),
    );
    const parsed = JSON.parse(line);
    expect(parsed.headline).toHaveLength(200);
    expect(parsed.sources).toEqual([0, 1, 2, 3, 4, 5].map((n) => `https://a.test/${n}`));
  });
  it('bounds every text and list of a full row', () => {
    const row = capped({ detail: 'd'.repeat(9000), facts: Array.from({ length: 90 }, () => ({ t: 'f'.repeat(9000) })), heat: 2 });
    expect(row.detail).toHaveLength(2000);
    expect(row.facts).toHaveLength(20);
    expect(row.facts[0].t).toHaveLength(2000);
    expect(row.heat).toBe(2);
  });
});
