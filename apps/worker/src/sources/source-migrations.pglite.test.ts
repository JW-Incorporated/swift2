import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const MIGRATIONS = [
  '20261015000000_news_sources_primary.sql',
  '20261202000000_news_source_retire_umg.sql',
].map((name) =>
  readFileSync(
    path.resolve(import.meta.dirname, '..', '..', '..', '..', 'supabase', 'migrations', name),
    'utf8',
  ),
);

const UMG = 'Universal Music Group — press feed';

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
  it('retires the UMG press feed from the normal cycle and the primary lane', async () => {
    await migrate();
    const umg = await source(UMG);
    expect(umg?.is_enabled).toBe(false);
    expect(umg?.config.primary).toBe(false);
    expect(umg?.config.url).toBe('https://www.universalmusic.com/feed/');

    const republic = await source('Republic Records — press feed');
    expect(republic?.is_enabled).toBe(true);
    expect(republic?.config.primary).toBe(true);
  });

  it('never resets an operator who re-enables the UMG feed later', async () => {
    await migrate();
    await db.query(
      `update public.news_source set is_enabled = true, config = config || '{"primary":true}'::jsonb where name = $1`,
      [UMG],
    );
    await migrate();
    const umg = await source(UMG);
    expect(umg?.is_enabled).toBe(true);
    expect(umg?.config.primary).toBe(true);
  });
});
