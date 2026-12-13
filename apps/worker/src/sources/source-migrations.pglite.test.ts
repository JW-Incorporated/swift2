import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { CHANNELS, feedUrl } from '@swift2/shared/youtube-channels';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = [
  '20261015000000_news_sources_primary.sql',
  '20261202000000_news_source_retire_umg.sql',
  '20261202010000_news_sources_video_channels.sql',
  '20261212100000_news_source_hollywood_reporter_video.sql',
  '20261212110000_news_source_retire_republic.sql',
].map((name) =>
  readFileSync(
    path.resolve(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations', name),
    'utf8',
  ),
);

const UMG = 'Universal Music Group — press feed';
const REPUBLIC = 'Republic Records — press feed';

interface SourceRow {
  name: string;
  source_type: string;
  tier: string;
  config: Record<string, unknown>;
  is_enabled: boolean;
}

let db: PGlite;

/** scripts/migrate.mjs applies every migration, in order, on every run. */
async function migrate(): Promise<void> {
  for (const sql of MIGRATIONS) await db.exec(sql);
}

async function source(name: string): Promise<SourceRow | undefined> {
  const { rows } = await db.query<SourceRow>(
    'select name, source_type, tier, config, is_enabled from public.news_source where name = $1',
    [name],
  );
  return rows[0];
}

beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    create table public.news_source (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      source_type text not null,
      tier text not null,
      config jsonb not null default '{}'::jsonb,
      is_enabled boolean not null default true,
      last_polled_at timestamptz
    );
  `);
});

afterEach(async () => {
  await db.close();
});

describe('news_source data migrations', () => {
  it('retires the UMG and Republic press feeds from the normal cycle and the primary lane', async () => {
    await migrate();
    const umg = await source(UMG);
    expect(umg?.is_enabled).toBe(false);
    expect(umg?.config.primary).toBe(false);
    expect(umg?.config.url).toBe('https://www.universalmusic.com/feed/');

    const republic = await source(REPUBLIC);
    expect(republic?.is_enabled).toBe(false);
    expect(republic?.config.primary).toBe(false);
  });

  it.each([UMG, REPUBLIC])('never resets an operator who re-enables %s later', async (name) => {
    await migrate();
    await db.query(
      `update public.news_source set is_enabled = true, config = config || '{"primary":true}'::jsonb where name = $1`,
      [name],
    );
    await migrate();
    const umg = await source(name);
    expect(umg?.is_enabled).toBe(true);
    expect(umg?.config.primary).toBe(true);
  });
});

describe('video-first slice 6: YouTube channel sources', () => {
  /** Left out of the worker lane pending an owner tier call (docs/decisions.md 2026-12-02). */
  const NOT_SOURCES = ['Apple Music', 'New Heights'];

  async function channelSources(): Promise<SourceRow[]> {
    const { rows } = await db.query<SourceRow>(
      `select name, source_type, tier, config, is_enabled from public.news_source
       where config ? 'channelId' order by name`,
    );
    return rows;
  }

  it('seeds one established, title-filtered, normal-cycle source per allowlisted channel', async () => {
    await migrate();
    const rows = await channelSources();
    const expected = CHANNELS.filter(
      (channel) => !channel.allUploads && !NOT_SOURCES.includes(channel.name),
    );
    expect(expected).toHaveLength(12);
    expect(rows.map((row) => row.name).sort()).toEqual(
      expected.map((channel) => `${channel.name} — YouTube channel`).sort(),
    );
    for (const row of rows) {
      const channel = CHANNELS.find((entry) => entry.channelId === row.config.channelId);
      expect(channel, row.name).toBeDefined();
      expect(channel?.allUploads).toBeFalsy();
      expect(row).toMatchObject({ source_type: 'rss', tier: 'established', is_enabled: true });
      expect(row.config).toEqual({
        url: feedUrl(channel!.channelId),
        channelId: channel!.channelId,
        requiredMention: 'Taylor Swift',
        mentionScope: 'title',
      });
    }
  });

  it('starts each row inside the 48h no-success window', async () => {
    await migrate();
    const { rows } = await db.query<{ fresh: boolean }>(
      `select bool_and(last_polled_at > now() - interval '1 hour') as fresh
       from public.news_source where config ? 'channelId'`,
    );
    expect(rows[0]?.fresh).toBe(true);
  });

  it('inserts nothing on a re-run and keeps an operator edit', async () => {
    await migrate();
    await db.exec(`
      update public.news_source set is_enabled = false, tier = 'unverified'
      where config ->> 'channelId' = 'UChDKyKQ59fYz3JO2fl0Z6sg';
      update public.news_source set name = 'SNL (renamed)'
      where config ->> 'channelId' = 'UCqFzWxSCi39LnW1JKFR3efg';
    `);
    await migrate();
    const rows = await channelSources();
    expect(rows).toHaveLength(12);
    expect(rows.find((row) => row.config.channelId === 'UChDKyKQ59fYz3JO2fl0Z6sg')).toMatchObject({
      is_enabled: false,
      tier: 'unverified',
    });
    expect(rows.some((row) => row.name === 'SNL (renamed)')).toBe(true);
  });
});
