import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { answerFreezeQuestions, liveFreeze, readFreeze } from './live-freeze.mjs';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'freeze-'));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

/** Runs `fn` while a reader answers. */
async function withReader<T>(read: () => Promise<boolean>, fn: () => Promise<T>) {
  let done = false;
  const reader = answerFreezeQuestions({ dir, read, stop: () => done });
  try {
    return await fn();
  } finally {
    done = true;
    await reader;
  }
}

describe('asking the reader', () => {
  it('gets a fresh answer to every question', async () => {
    const read = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const ask = liveFreeze({ FREEZE_READER_DIR: dir });
    expect(await withReader(read, async () => [await ask(), await ask()])).toEqual([false, true]);
  });
  it('throws when the reader cannot read it, is silent, or was never started', async () => {
    const ask = liveFreeze({ FREEZE_READER_DIR: dir }, { answerMs: 600 });
    await expect(withReader(async () => { throw new Error('GitHub answered 403'); }, ask)).rejects.toThrow(/403/);
    await expect(ask()).rejects.toThrow(/did not answer/);
    await expect(liveFreeze({})()).rejects.toThrow(/no freeze reader/);
  });
  it('needs no reader when the step already started frozen', async () => {
    expect(await liveFreeze({ SOCIAL_FREEZE: 'true' })()).toBe(true);
  });
});

describe('the read itself', () => {
  const answer = (res: Response) => vi.stubGlobal('fetch', vi.fn(async () => res));
  const read = () => readFreeze({ token: 't', repo: 'o/r' });
  it.each([['true', true], ['1', true], ['false', false], ['', false]])('the value "%s" means frozen: %s', async (value, frozen) => {
    answer(Response.json({ name: 'SOCIAL_FREEZE', value }));
    expect(await read()).toBe(frozen);
    expect(fetch).toHaveBeenCalledWith('https://api.github.com/repos/o/r/actions/variables/SOCIAL_FREEZE', expect.objectContaining({ redirect: 'error' }));
  });
  it.each([
    ['no right to see it', () => new Response('', { status: 403 })],
    ['not found, which may also mean no right', () => new Response('', { status: 404 })],
    ['an answer without a value', () => Response.json({})],
  ])('%s is never "not frozen"', async (_n, res) => {
    answer(res());
    await expect(read()).rejects.toThrow();
  });
});
