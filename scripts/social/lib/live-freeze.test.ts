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
    ['an answer without a value', () => Response.json({})],
  ])('%s is never "not frozen"', async (_n, res) => {
    answer(res());
    await expect(read()).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  describe('when the variable is not found', () => {
    const vars = (names: string[], total = names.length) => Response.json({ total_count: total, variables: names.map((name) => ({ name, value: 'x' })) });
    const many = Array.from({ length: 30 }, (_, i) => `V${i}`);
    /** 404 for the variable itself, then these pages of the list. */
    const pages = (...list: Response[]) => {
      const next = [new Response('', { status: 404 }), ...list];
      vi.stubGlobal('fetch', vi.fn(async () => next.shift() ?? vars([], 99)));
    };
    it('is not frozen once the whole list is read and it is not in it', async () => {
      pages(vars(many, 31), vars(['LAST'], 31));
      expect(await read()).toBe(false);
      expect(fetch).toHaveBeenLastCalledWith('https://api.github.com/repos/o/r/actions/variables?per_page=30&page=2', expect.objectContaining({ redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer t' }) }));
    });
    it.each([
      ['the list is refused', () => [new Response('', { status: 403 })]],
      ['the list is not found either', () => [new Response('', { status: 404 })]],
      ['the second page is refused', () => [vars(many, 31), new Response('', { status: 500 })]],
      ['the list is empty, which a token without the right may also get', () => [vars([])]],
      ['the list ends too early', () => [vars(many, 31), vars([], 31)]],
      ['the list has no total', () => [Response.json({ variables: [] })]],
      ['the list is empty of everything', () => [Response.json({})]],
      ['the name is in the list', () => [vars(['A', 'SOCIAL_FREEZE'])]],
      ['the name is on the second page', () => [vars(many, 31), vars(['SOCIAL_FREEZE'], 31)]],
    ])('throws when %s', async (_n, list) => {
      pages(...list());
      await expect(read()).rejects.toThrow(/404/);
    });
  });
});
