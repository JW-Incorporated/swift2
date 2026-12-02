// Video-first slice 6: the allowlisted YouTube channels as worker sources.
// Ingest keeps only Taylor-titled uploads, never one the curated seed already
// carries, and a YouTube feed outage across all of them cannot fail the run.
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { readCuratedVideoIds } from '../sources/curated-videos';
import { candidateFromRaw, type RawItemRow } from './story-source-store';
import { runIngestStage } from './ingest-stage';

const recent = new Date(Date.now() - 3_600_000).toISOString();
const FALLON = {
  id: 'fallon',
  name: 'The Tonight Show Starring Jimmy Fallon — YouTube channel',
  source_type: 'rss',
  config: {
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC8-Th83bH_thdKZDJCrn88g',
    requiredMention: 'Taylor Swift',
    mentionScope: 'title',
  },
  last_polled_at: recent,
  consecutive_failures: 0,
  last_ok_at: recent,
};

type Row = { source_id: string; external_id: string; url: string; title: string };

function fakeDb(sources: unknown[], stored: Map<string, Row> = new Map()) {
  return {
    from: (table: string) =>
      table === 'news_source'
        ? {
            select: () => {
              const q = Promise.resolve({ data: sources, error: null });
              return Object.assign(q, { eq: () => q });
            },
            update: () => ({ eq: () => Promise.resolve({ error: null }) }),
          }
        : {
            upsert: (rows: Row[], options: { onConflict: string; ignoreDuplicates: boolean }) => {
              expect(options).toEqual({
                onConflict: 'source_id,external_id',
                ignoreDuplicates: true,
              });
              for (const row of rows) {
                const key = `${row.source_id}::${row.external_id}`;
                if (!stored.has(key)) stored.set(key, row);
              }
              return Promise.resolve({ error: null });
            },
          },
  } as unknown as SupabaseClient;
}

const fresh = () => ({
  sourcesPolled: 0,
  itemsIngested: 0,
  errors: [] as string[],
  warnings: [] as string[],
});
const upload = (videoId: string, title: string, snippet = '') => ({
  externalId: `https://www.youtube.com/watch?v=${videoId}`,
  url: `https://www.youtube.com/watch?v=${videoId}`,
  title,
  snippet,
});

describe('YouTube channel sources at ingest', () => {
  it('stores only the Taylor-titled upload, once, and it clears the tier floor as an established source', async () => {
    const stored = new Map<string, Row>();
    const feed = [
      upload('AbCdEfGhIjK', 'Taylor Swift Announces a Toronto Date | The Tonight Show'),
      upload('LmNoPqRsTuV', 'Jimmy Reads Thank You Notes'),
      upload(
        'WxYz0123456',
        'Pop News Roundup',
        'Segments: Rod Stewart, then Taylor Swift at the Hall of Fame',
      ),
    ];
    const adapterFor = () => ({ fetch: async () => feed });

    for (let cycle = 0; cycle < 2; cycle++) {
      const result = fresh();
      await runIngestStage(fakeDb([FALLON], stored), { adapterFor }, result);
      expect(result.errors).toEqual([]);
    }

    expect([...stored.values()].map((row) => row.url)).toEqual([
      'https://www.youtube.com/watch?v=AbCdEfGhIjK',
    ]);

    const [row] = [...stored.values()];
    const candidate = candidateFromRaw('story-1', {
      id: 'raw-1',
      external_id: row!.external_id,
      url: row!.url,
      title: row!.title,
      snippet: '',
      author: null,
      publisher: null,
      publisher_url: null,
      resolved_tier: null,
      news_source: { name: FALLON.name, tier: 'established', source_type: 'rss' },
    } satisfies RawItemRow);
    expect(candidate).toMatchObject({
      tier: 'established',
      outletName: FALLON.name,
      url: row!.url,
    });
  });

  it('never ingests an upload the curated seed already carries', async () => {
    const curated = readCuratedVideoIds();
    expect(curated.size).toBeGreaterThan(100);
    const curatedId = [...curated][0]!;
    const stored = new Map<string, Row>();
    const feed = [
      upload(curatedId, 'Taylor Swift - A Video The Vault Already Has'),
      upload('AbCdEfGhIjK', 'Taylor Swift Announces a Toronto Date | The Tonight Show'),
    ];
    expect(curated.has('AbCdEfGhIjK')).toBe(false);

    const result = fresh();
    await runIngestStage(
      fakeDb([FALLON], stored),
      { adapterFor: () => ({ fetch: async () => feed }) },
      result,
    );

    expect(result.itemsIngested).toBe(1);
    expect([...stored.values()].map((row) => row.url)).toEqual([
      'https://www.youtube.com/watch?v=AbCdEfGhIjK',
    ]);
  });

  it('reads curated ids from both video records and moments in the real seed', () => {
    const curated = readCuratedVideoIds();
    const idIn = (file: string) =>
      /youtubeId:\s*'([A-Za-z0-9_-]{11})'/.exec(
        readFileSync(new URL(`../../../../supabase/seed/${file}`, import.meta.url), 'utf8'),
      )?.[1];
    const fromVideos = idIn('videos/the-life-of-a-showgirl.mjs');
    const fromMoments = idIn('content/the-life-of-a-showgirl.mjs');
    expect(fromVideos && curated.has(fromVideos)).toBe(true);
    expect(fromMoments && curated.has(fromMoments)).toBe(true);
  });
});

describe('a YouTube feed outage across every channel source', () => {
  const channel = (n: number) => ({
    ...FALLON,
    id: `yt-${n}`,
    name: `yt-${n}`,
    config: {
      ...FALLON.config,
      url: `https://www.youtube.com/feeds/videos.xml?channel_id=UC${String(n).padStart(22, '0')}`,
    },
  });
  const other = (n: number) => ({
    ...FALLON,
    id: `rss-${n}`,
    name: `rss-${n}`,
    config: { url: `https://outlet-${n}.example/feed` },
  });
  // The production shape after the migration: 12 YouTube feeds among 26 enabled sources.
  const sources = [
    ...Array.from({ length: 12 }, (_, n) => channel(n)),
    ...Array.from({ length: 14 }, (_, n) => other(n)),
  ];
  const failing = (ids: (id: string) => boolean) => () => ({
    fetch: async (source: { id: string }) => {
      if (ids(source.id)) throw new Error('Status code 404');
      return [];
    },
  });

  it('plus two unrelated misses stays a set of warnings', async () => {
    const result = fresh();
    await runIngestStage(
      fakeDb(sources),
      { adapterFor: failing((id) => id.startsWith('yt-') || id === 'rss-0' || id === 'rss-1') },
      result,
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(14);
  });

  it('does not hide a majority of the other sources failing', async () => {
    const result = fresh();
    await runIngestStage(
      fakeDb(sources),
      { adapterFor: failing((id) => id.startsWith('yt-') || Number(id.slice(4)) < 8) },
      result,
    );
    expect(result.errors.join()).toMatch(/8 of 14 source\(s\) failed to fetch this run/);
  });
});
