import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { searchAwinIndex } from './awin-index-search.mjs';
import { runMatcherAuthoring } from './match-moments-authoring.mjs';

const descriptors = { brand: 'Acme', kind: 'dress' };
const failingOpen = (error: Error) => async () => {
  throw error;
};
const sqliteError = (message: string) => Object.assign(new Error(message), { code: 'ERR_SQLITE_ERROR' });

let dir = '';
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = '';
});

describe('searchAwinIndex: an index that cannot be opened is "no index"', () => {
  it('returns [] for a path that does not exist, through the real node:sqlite open', async () => {
    dir = await mkdtemp(join(tmpdir(), 'awin-index-'));
    await expect(searchAwinIndex({ descriptors, indexPath: join(dir, 'absent.sqlite') })).resolves.toEqual([]);
  });

  it.each([
    ['ENOENT', Object.assign(new Error('gone'), { code: 'ENOENT' })],
    ['SQLITE_CANTOPEN', Object.assign(new Error('cannot open'), { code: 'SQLITE_CANTOPEN' })],
    ['ERR_SQLITE_ERROR unable to open database file', sqliteError('unable to open database file')],
  ])('returns [] on %s', async (_name, error) => {
    await expect(searchAwinIndex({ descriptors, indexPath: 'x', openDatabase: failingOpen(error) })).resolves.toEqual([]);
  });

  it('still throws on a corrupt index or any other open failure', async () => {
    await expect(
      searchAwinIndex({ descriptors, indexPath: 'x', openDatabase: failingOpen(sqliteError('file is not a database')) }),
    ).rejects.toThrow('file is not a database');
    await expect(
      searchAwinIndex({ descriptors, indexPath: 'x', openDatabase: failingOpen(new Error('boom')) }),
    ).rejects.toThrow('boom');
  });

  it('still throws a query error after a successful open', async () => {
    const openDatabase = async () => ({
      prepare: () => ({
        all: () => {
          throw sqliteError('no such table: products_fts');
        },
      }),
      close: () => undefined,
    });
    await expect(searchAwinIndex({ descriptors, indexPath: 'x', openDatabase })).rejects.toThrow('no such table');
  });
});

describe('E6 authoring with the Awin index absent completes degraded', () => {
  it('runMatcherAuthoring reaches the later tiers instead of throwing', async () => {
    dir = await mkdtemp(join(tmpdir(), 'awin-index-'));
    const result = await runMatcherAuthoring({
      moment: { id: 'm1', title: 'Look' },
      momentImageUrl: 'https://img.example/m.jpg',
      extractImpl: async () => descriptors,
      indexPath: join(dir, 'absent.sqlite'),
      brandDirectSearch: async () => [],
      paidSearchImpl: async () => [],
      searchApiKey: 'k',
      judge: async () => ({ score: 0 }),
      cap: 5,
    });
    expect(result.products).toEqual([]);
    expect(result.paidSearchCalls).toBeGreaterThan(0);
  });

  it('the CLI exits 0 and writes its output with a missing --index', async () => {
    dir = await mkdtemp(join(tmpdir(), 'awin-index-'));
    const input = join(dir, 'plan.json');
    const output = join(dir, 'result.json');
    await writeFile(input, JSON.stringify({ moments: [], paidSearch: { cap: 1 } }));
    const run = spawnSync(
      process.execPath,
      ['scripts/merch-engine/match-moments-authoring.mjs', '--input', input, '--output', output, '--index', join(dir, 'absent.sqlite')],
      { encoding: 'utf8', env: { ...process.env, SEARCH_API_KEY: 'fake' } },
    );
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('unavailable');
    expect(JSON.parse(await readFile(output, 'utf8')).matches).toEqual([]);
  });
});
