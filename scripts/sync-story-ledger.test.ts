import { describe, expect, it } from 'vitest';
import { addItem, buildLedgerSource, buildOutputSource } from './sync-longlive-content.mjs';

describe('buildLedgerSource: the withdrawn names the request proxy reads', () => {
  it('writes an empty map while the ledger withdraws nothing', () => {
    const source = buildLedgerSource({});
    expect(source).toContain(
      'export const STORY_GONE: Record<string, { on: string; reason: string; era?: string }> = {\n};',
    );
    expect(source.startsWith('// AUTO-GENERATED')).toBe(true);
  });

  it('writes each name with its day, its reason and its era when it has one, in a stable order', () => {
    const source = buildLedgerSource({
      'the-scarf': { on: '2026-12-13', reason: "It repeated another story's text.", era: 'red' },
      'a-first-draft': { on: '2026-12-01', reason: 'Published in error.' },
    });
    const body = source.slice(source.indexOf('= {'));
    expect(body.indexOf('a-first-draft')).toBeLessThan(body.indexOf('the-scarf'));
    expect(body).toMatch(/a-first-draft.: \{ on: .2026-12-01., reason: .Published in error\.. \},/);
    expect(body).toMatch(
      /the-scarf.: \{ on: .2026-12-13., reason: .*another story.*, era: .red. \},/,
    );
  });
});

describe('coveredBy survives the sync (spec §4.4)', () => {
  const row = (extra: Record<string, unknown>) => {
    const byEra: Record<string, { coveredBy?: string }[]> = {};
    addItem(byEra, {}, 'red', {
      year: 2012,
      month: 10,
      day: 22,
      category: 'music',
      title: 'Another write-up',
      snippet: 'The same night, told again.',
      slug: 'another-write-up',
      ...extra,
    });
    return { item: byEra.red![0]!, source: buildOutputSource(byEra) };
  };

  it('carries the covering story’s slug into the reader data', () => {
    const { item, source } = row({ coveredBy: 'the-story' });
    expect(item.coveredBy).toBe('the-story');
    expect(source).toMatch(/coveredBy: .the-story.,/);
    expect(source).toContain('  coveredBy?: string;');
  });

  it('writes nothing for a row no story covers, or a value that is not a slug', () => {
    for (const extra of [{}, { coveredBy: '' }, { coveredBy: 42 }]) {
      const { item, source } = row(extra);
      expect(item.coveredBy).toBeUndefined();
      expect(source).not.toMatch(/coveredBy: ./);
    }
  });
});
