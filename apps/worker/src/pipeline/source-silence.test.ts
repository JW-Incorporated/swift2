import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { runIngestStage } from './ingest-stage';
import { GroupHealth, silentDays, sourceGroup } from './source-silence';

const NOW = Date.parse('2026-12-12T12:00:00Z');
const DAY = 86_400_000;
const yt = { source_type: 'rss', config: { url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCa' } };
const press = { source_type: 'rss', config: { url: 'https://variety.com/t/taylor-swift/feed/' } };
const gnews = { source_type: 'google_news', config: { url: 'https://news.google.com/rss/search?q=x' } };
/** Items published the given number of days before `now`. */
const items = (daysAgo: number[], now = NOW) =>
  daysAgo.map((days, i) => ({ externalId: `e${i}`, url: `https://x.test/${i}`, title: 't', publishedAt: new Date(now - days * DAY).toISOString() }));

describe('sourceGroup', () => {
  it('groups by what the site would lose', () => {
    expect([yt, press, gnews, { source_type: 'site_diff', config: {} }, { source_type: 'rss', config: null }].map(sourceGroup))
      .toEqual(['youtube', 'press_feeds', 'google_news', null, 'press_feeds']);
  });
});

describe('silentDays', () => {
  it('flags a daily feed that stopped, and an empty feed as 0', () => {
    expect(silentDays(yt, items([12, 13, 14, 15, 16]), NOW)).toBe(12);
    expect(silentDays(press, [], NOW)).toBe(0);
  });

  it.each([
    ['a quiet feed inside 3x its own longest gap', press, [40, 42, 60, 80, 94]],
    ['a daily feed on a week off', yt, [9, 10, 11, 12, 13]],
    ['too few dated items to know its gap', yt, [90, 91, 92, 93]],
    ['many items sharing one date', yt, [90, 90, 90, 90, 90, 90]],
    ['a source that stands alone', { source_type: 'site_diff', config: {} }, []],
  ])('does not flag %s', (_name, source, days) => {
    expect(silentDays(source, items(days), NOW)).toBeNull();
  });

  it('judges the Google News search after 2 days and ignores future or unreadable dates', () => {
    const list = [...items([3, 3.1, 3.2, 3.3, 3.4, -5]), { externalId: 'bad', url: 'https://x.test/b', title: 't', publishedAt: 'soon' }];
    expect(silentDays(gnews, list, NOW)).toBe(3);
    expect(silentDays(press, list, NOW)).toBeNull();
  });
});

describe('GroupHealth', () => {
  const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
  const health = (sources: [typeof yt | typeof gnews, number | null, ('ok' | 'silent' | 'failed')][]) => {
    const groups = new GroupHealth();
    for (const [source, last, outcome] of sources) {
      const row = { ...source };
      groups.seen(row, last === null ? null : hoursAgo(last));
      if (outcome !== 'failed') groups.answered(row, outcome === 'silent', NOW);
    }
    return [groups.hours(NOW), groups.withoutNews()];
  };

  it.each([
    ['one source works', [[yt, 90, 'failed'], [yt, 30, 'ok']], { youtube: 0 }, {}],
    ['all failed: the best last success counts', [[yt, 90, 'failed'], [yt, 30, 'failed']], { youtube: 30 }, { youtube: 0 }],
    ['never worked', [[gnews, null, 'failed']], { google_news: -1 }, { google_news: 0 }],
    ['a silent source hides no outage of the others', [[yt, 1, 'silent'], [yt, 30, 'failed']], { youtube: 30 }, { youtube: 1 }],
    ['all silent', [[yt, 1, 'silent'], [yt, 1, 'silent']], {}, { youtube: 2 }],
  ] as [string, Parameters<typeof health>[0], object, object][])('%s', (_name, sources, hours, without) => {
    expect(health(sources)).toEqual([hours, without]);
  });
});

describe('runIngestStage', () => {
  const run = async (primary = false) => {
    const at = new Date(Date.now() - 30 * 3_600_000).toISOString();
    const row = (id: string, source: { source_type: string; config: object }) => ({ id, name: id, ...source, config: { ...source.config, primary: true }, last_polled_at: at, last_ok_at: at, consecutive_failures: 0 });
    const sources = [row('yt', yt), row('quiet', press), row('empty', press)];
    const db = {
      from: () => ({
        select: () => { const q = Promise.resolve({ data: sources, error: null }); return Object.assign(q, { eq: () => q }); },
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        upsert: () => Promise.resolve({ error: null }),
      }),
    } as unknown as SupabaseClient;
    const result: Parameters<typeof runIngestStage>[2] = { sourcesPolled: 0, itemsIngested: 0, errors: [], warnings: [], deadSources: {} };
    await runIngestStage(db, {
      primary,
      adapterFor: () => ({
        fetch: async (source) => {
          if (source.id === 'yt') throw new Error('Status code 500');
          return source.id === 'empty' ? [] : items([20, 21, 22, 23, 24], Date.now());
        },
      }),
    }, result);
    return result;
  };

  it('publishes both signals without failing or warning about a silent feed', async () => {
    const result = await run();
    expect(result.silentSources).toEqual({ quiet: 20, empty: 0 });
    expect(result.sourceGroupHours).toEqual({ youtube: 30 });
    expect(result.groupsWithoutNews).toEqual({ youtube: 0, press_feeds: 2 });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
  });

  it('leaves the groups out of the primary lane, which polls only some sources', async () => {
    expect((await run(true)).sourceGroupHours).toBeUndefined();
  });
});
