import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { loadStories } from './cli.mjs';
import { readSeedAway, runAway, storiesAway } from './seed-away.mjs';

describe('reading the archive without trusting it', () => {
  let seed: string;
  let outside: string;
  const put = (code: string, name = 'content/a.mjs') => writeFileSync(path.join(seed, name), code);
  beforeEach(() => {
    const home = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'group-seed-')));
    seed = path.join(home, 'seed');
    outside = path.join(home, 'private.txt');
    for (const folder of ['content', 'videos']) mkdirSync(path.join(seed, folder), { recursive: true });
    writeFileSync(outside, 'private');
    put('export default { aliases: {}, gone: {} };', 'story-ledger.mjs');
    put("export default { items: [{ title: 'A day' }] };");
  });

  it('gives the same stories as the plain way', async () => {
    expect(await storiesAway(SEED_ROOT)).toEqual(await loadStories());
  }, 60_000);

  // The outer wall: what the process may do, even when code gets out of its empty world.
  it('lets the process read its folder and nothing else', async () => {
    process.env.GROUP_TEST_PRIVATE = 'private';
    const code = `import { readFileSync, writeFileSync, appendFileSync } from 'node:fs'; import { execFileSync, spawnSync } from 'node:child_process'; import { Worker } from 'node:worker_threads';
      const [,, folder] = process.argv; const out = {};
      const attempt = (name, work) => { try { const r = work(); if (r?.error) throw r.error; out[name] = 'done'; } catch (error) { out[name] = error.code ?? error.name; } };
      attempt('own', () => readFileSync(folder + '/content/a.mjs'));
      attempt('read', () => readFileSync(${JSON.stringify(outside)}));
      attempt('write', () => writeFileSync(folder + '/new.txt', 'x'));
      attempt('change', () => appendFileSync(folder + '/content/a.mjs', 'x'));
      attempt('start', () => execFileSync(process.execPath, ['-v']));
      attempt('spawn', () => spawnSync('git', ['--version']));
      attempt('worker', () => new Worker('1', { eval: true }));
      attempt('eval', () => Function('return 1')());
      out.env = process.env.GROUP_TEST_PRIVATE ?? 'none';
      process.stdout.write(JSON.stringify(out));`;
    const no = 'ERR_ACCESS_DENIED';
    try {
      expect(JSON.parse(await runAway(code, seed))).toEqual({ own: 'done', read: no, write: no, change: no, start: no, spawn: no, worker: no, eval: 'EvalError', env: 'none' });
    } finally { delete process.env.GROUP_TEST_PRIVATE; }
    expect(existsSync(path.join(seed, 'new.txt'))).toBe(false);
  });

  // The inner wall: a file of the archive sees no way to do anything at all.
  it.each([
    ['reads another file', "import { readFileSync } from 'node:fs'; export default { items: [{ title: readFileSync('x', 'utf8') }] };", /may not import "node:fs"/],
    ['leaves the folder', "import x from '../../private.mjs'; export default x;", /may not import/],
    ['starts a program', "import { execSync } from 'child_process'; execSync('x'); export default {};", /may not import "child_process"/],
    ['imports later', "const fs = await import('node:fs'); export default { items: [{ title: typeof fs }] };", /dynamic import callback/],
    ['uses the process', "export default { items: [{ title: process.env.PATH }] };", /process is not defined/],
    ['uses the network', "await fetch('https://example.com'); export default {};", /fetch is not defined/],
    ['makes code from text', "export default { items: [{ title: [].constructor.constructor('return 1')() }] };", /EvalError/],
    ['climbs out through an error', "let up; try { await import('node:fs'); } catch (error) { up = error.constructor.constructor('return this')(); } export default { items: [{ title: typeof up.fetch }] };", /EvalError/],
  ])('refuses a file that %s', async (_what, code, words) => {
    put(code);
    await expect(storiesAway(seed)).rejects.toThrow(words);
  });

  it('has no network in the world around the files either', async () => {
    const child = (await import('node:fs')).readFileSync(new URL('./seed-child.mjs', import.meta.url), 'utf8');
    const text = await runAway(`${child.replace('stdout.write(', 'void (')}\nstdout.write(JSON.stringify(['process', 'fetch', 'WebSocket', 'EventSource'].filter((name) => name in globalThis)));`, seed);
    expect(JSON.parse(text)).toEqual([]);
  });

  it('stops a file that never ends', async () => {
    put('while (true) {} export default {};');
    await expect(readSeedAway(seed, { timeoutMs: 1_500 })).rejects.toThrow(/took too long/);
  });

  it('checks the shape of what comes back', async () => {
    for (const bad of ['[]', '{ items: [] }', '{ items: [{}] }', "{ items: [{ title: 'x', moment: { context: {} } }] }", "{ items: [{ title: 'x', moment: { photos: 'x' } }] }", "{ items: [{ title: 'x', moment: { sources: [{ url: {} }] } }] }"]) {
      put(`export default ${bad};`);
      await expect(readSeedAway(seed)).rejects.toThrow(/content\/a\.mjs/);
    }
    put(`export default { items: [{ title: 'x', ['__proto__']: { y: 1 } }] };`);
    await expect(readSeedAway(seed)).rejects.toThrow(/forbidden name/);
    put("export default { items: [{ title: 'x' }] };");
    put('export default { aliases: {} };', 'story-ledger.mjs');
    await expect(readSeedAway(seed)).rejects.toThrow(/withdrawn/);
  });
});
