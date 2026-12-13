import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getAdapter, PRIMARY_SOURCES } from './registry';

const MIGRATION = readFileSync(
  'supabase/migrations/20261015000000_news_sources_primary.sql',
  'utf8',
);

const retirement = (file: string) => readFileSync(`supabase/migrations/${file}`, 'utf8');

describe('primary source registry', () => {
  it('contains the four keyless fast-lane sources and no GNews calls', () => {
    expect(PRIMARY_SOURCES.map((source) => source.name)).toEqual([
      'Taylor Swift — official YouTube channel',
      'Taylor Swift — official site',
      'Taylor Swift — official store',
      'Google News — "Taylor Swift" fast lane',
    ]);
    expect(PRIMARY_SOURCES.map((source) => source.sourceType)).not.toContain('gnews');
  });

  it('has an adapter for every primary source and leaves GDELT unregistered', () => {
    for (const source of PRIMARY_SOURCES) expect(getAdapter(source.sourceType)).toBeDefined();
    expect(getAdapter('gdelt')).toBeUndefined();
  });

  it('uses newest-first Google News and no label press feed', () => {
    const google = PRIMARY_SOURCES.find((source) => source.sourceType === 'google_news');
    expect(google?.name).toContain('fast lane');
    expect(google?.url).toContain('scoring=n');

    expect(PRIMARY_SOURCES.filter((source) => source.name.includes('press feed'))).toEqual([]);
  });

  it('seeds a distinct fast source and never resets an explicit primary setting', () => {
    expect(MIGRATION).toContain('Google News — "Taylor Swift" fast lane');
    expect(MIGRATION).toContain('&scoring=n');
    expect(MIGRATION).toMatch(
      /Google News — "Taylor Swift" fast lane'[\s\S]*?"newestFirst":true}', false\)/,
    );
    expect(MIGRATION).toContain("and not (config ? 'primary')");
    expect(MIGRATION).toMatch(/Republic Records[^\n]+rss[^\n]+established/);
    expect(MIGRATION).toMatch(/Universal Music Group[^\n]+rss[^\n]+established/);
    expect(MIGRATION.match(/requiredMention/g)).toHaveLength(2);
  });

  it.each([
    ['Universal Music Group', '20261202000000_news_source_retire_umg.sql'],
    ['Republic Records', '20261212110000_news_source_retire_republic.sql'],
  ])('retires the %s press feed from both lanes, once', (label, file) => {
    const sql = retirement(file);
    expect(sql).toContain(`where name = '${label} — press feed'`);
    expect(sql).toContain('set is_enabled = false');
    expect(sql).toContain('"primary":false');
    expect(sql).toContain("and not (config ? 'retiredAt')");
  });
});
