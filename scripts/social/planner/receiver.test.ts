// Nothing is filmed, and nothing remembered as made, while no finished reel could become a draft.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { PLANNER, mayOpen } from '../lib/made-by.mjs';
import { RECEIVER_SWITCHES, noReceiver } from './receiver.mjs';

const ROOT = path.resolve(__dirname, '../../..');
const ON = { SOCIAL_FORMAT_PLANNER_ENABLED: 'true', SOCIAL_VIDEO_ENABLED: 'true' };
const params = { media: { allowedKinds: ['photo', 'reel'] } };
// mayOpen itself, as it is once the plan is accepted.
const may = (kind: string, p: typeof params, env: Record<string, string>) => p.media.allowedKinds.includes(kind) && env.SOCIAL_VIDEO_ENABLED === 'true';
const ask = (over: object = {}) => noReceiver({ params, env: ON, accepted: true, may, ...over } as never);

describe('who takes a finished reel', () => {
  it('is there when the plan, the kind, the lane and the format planner are all on', () => {
    expect(ask()).toBeNull();
    expect(RECEIVER_SWITCHES).toEqual(Object.keys(ON));
    expect(PLANNER).toBe('planner');
  });
  it.each([
    ['the format planner', { env: { ...ON, SOCIAL_FORMAT_PLANNER_ENABLED: 'false' } }, /SOCIAL_FORMAT_PLANNER_ENABLED/],
    ['a switch that is only nearly "true"', { env: { ...ON, SOCIAL_FORMAT_PLANNER_ENABLED: 'True' } }, /SOCIAL_FORMAT_PLANNER_ENABLED/],
    ['the reel lane', { env: { SOCIAL_FORMAT_PLANNER_ENABLED: 'true' } }, /SOCIAL_VIDEO_ENABLED is off/],
    ['the kind', { params: { media: { allowedKinds: ['photo'] } } }, /media\.allowedKinds/],
    ['the plan', { accepted: false, may: () => false }, /not accepted the plan/],
    ['something mayOpen learns later', { may: () => false }, /may not become a draft/],
  ])('is missing without %s, and that is named', (_, over, why) => expect(ask(over)).toMatch(why));
  it('asks the real rule, not a copy of it', () => {
    // The plan is not accepted today, so with everything else on the answer is the rule's own.
    expect(noReceiver({ params, env: ON } as never) === null).toBe(mayOpen('reel', params as never, ON as never));
  });
});

describe('without a receiver', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'receiver-'));
  // `gh` cannot answer here: whoever gets as far as reading the memory fails.
  const run = (script: string, ...args: string[]) => {
    const output = path.join(dir, `out-${Math.random()}`);
    writeFileSync(output, '');
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/social/planner', script), ...args], { encoding: 'utf8', env: { ...process.env, SOCIAL_FORMAT_PLANNER_ENABLED: '', SOCIAL_VIDEO_ENABLED: '', PATH: dir, Path: dir, GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: output } });
    return { status: r.status, said: r.stdout, output: readFileSync(output, 'utf8') };
  };
  it('due.mjs says no before it reads or remembers anything; a rehearsal goes on', () => {
    const memory = path.join(dir, 'memory.json');
    const real = run('due.mjs', '--memory', memory);
    expect(real).toMatchObject({ status: 0, output: 'due=false\n', said: expect.stringContaining('no reel can become a draft now') });
    expect(existsSync(memory)).toBe(false);
    expect(run('due.mjs', '--memory', memory, '--always')).toMatchObject({ status: 1, output: '' });
  });
  it('make.mjs makes nothing either, and a rehearsal goes on', () => {
    expect(run('make.mjs', '--look')).toMatchObject({ status: 0, output: 'due=false\n' });
    expect(run('make.mjs', '--out', path.join(dir, 'reels'))).toMatchObject({ status: 0, output: '', said: expect.stringContaining('Nothing is made') });
    expect(existsSync(path.join(dir, 'reels'))).toBe(false);
    expect(run('make.mjs', '--look', '--must')).toMatchObject({ status: 1, output: '' });
  }, 60_000);
});

describe('the workflow', () => {
  it('can ask before anything is installed: due.mjs needs no package and no file that is not in git', () => {
    const seen = new Set<string>();
    const walk = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      // TypeScript's own reader, so an import over several lines or inside a function counts too.
      for (const { fileName: from } of ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles) {
        if (from.startsWith('node:')) continue;
        expect(from, file).toMatch(/^\./);
        const next = path.resolve(path.dirname(file), from);
        walk(next);
      }
    };
    walk(path.join(ROOT, 'scripts/social/planner/due.mjs'));
    const files = [...seen].map((file) => path.relative(ROOT, file).replaceAll(path.sep, '/'));
    const tracked = spawnSync('git', ['ls-files', '--', ...files], { cwd: ROOT, encoding: 'utf8' }).stdout.trim().split('\n');
    expect([...tracked].sort()).toEqual([...files].sort());
    expect(files.map((file) => path.basename(file))).toEqual(expect.arrayContaining(['receiver.mjs', 'made-by.mjs', 'piece-memory.mjs', 'outlet-label.ts']));
  });
  it('passes both switches to the job that films, and marks only a rehearsal as one', () => {
    const { jobs } = parse(readFileSync(path.join(ROOT, '.github/workflows/social-reel-planner.yml'), 'utf8'));
    for (const name of RECEIVER_SWITCHES) expect(jobs.make.env[name]).toBe(`\${{ vars.${name} }}`);
    const runs: string[] = jobs.make.steps.map(({ run: code = '' }: { run?: string }) => code).filter((code: string) => /planner\/(due|make)\.mjs/.test(code));
    expect(runs).toHaveLength(3);
    for (const code of runs) for (const flag of ['--always', '--must']) if (code.includes(flag)) expect(code.split(flag)[0]).toMatch(/if \[ "\$MODE" = rehearse \]; then\s+args\+=\($/);
  });
});
