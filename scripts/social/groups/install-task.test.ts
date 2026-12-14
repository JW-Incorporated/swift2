// A trial run of the installer on Windows: everything goes into a temporary folder, from a small
// repo made here, without the tasks. What it would register is read from the script only.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { exampleList } from './fixtures.test-helper';

const SCRIPT = fileURLToPath(new URL('./install-task.ps1', import.meta.url));
const REPO = path.resolve(path.dirname(SCRIPT), '..', '..', '..');
const TOOL = 'scripts/social/groups/comments/make.mjs';
const ready = process.platform === 'win32' && existsSync(path.join(homedir(), 'bin', 'hidden', 'run-hidden.exe'));

describe('the task', () => {
  it('starts hidden, for this user only, and takes the old task away', () => {
    const text = readFileSync(SCRIPT, 'utf8');
    expect(text).toMatch(/New-HiddenTaskAction -Execute \$node/);
    expect(text).not.toMatch(/New-ScheduledTaskAction|schtasks/);
    expect(text).toMatch(/-RunLevel Limited/);
    expect(text).toMatch(/Stop-Tool @\(\$oldTask, \$taskName\)/);
  });
});

describe.runIf(ready)('the installer', () => {
  let home: string;
  let origin: string;
  const root = () => path.join(home, 'page');
  const at = (...parts: string[]) => path.join(root(), ...parts);
  const git = (...args: string[]) => execFileSync('git', ['-C', origin, '-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const install = (...extra: string[]) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Root', root(), '-From', `file:///${origin.replaceAll('\\', '/')}`, '-WithoutTask', ...extra],
    { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GROUP_POSTS_DIR: path.join(home, 'groups') } });
  const commit = () => { git('add', '.'); git('commit', '--quiet', '-m', 'x'); };

  beforeAll(() => {
    home = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'group-install-')));
    origin = path.join(home, 'origin');
    mkdirSync(path.join(home, 'groups'));
    writeFileSync(path.join(home, 'groups', 'groups.json'), JSON.stringify({ groups: exampleList().groups }));
    for (const part of ['package.json', 'packages/shared/package.json', 'packages/shared/src', 'scripts']) cpSync(path.join(REPO, part), path.join(origin, part), { recursive: true });
    mkdirSync(path.join(origin, 'docs'));
    writeFileSync(path.join(origin, 'docs/a.md'), 'x');
    execFileSync('git', ['init', '--quiet', '-b', 'main', origin], { windowsHide: true });
    commit();
  }, 120_000);

  it('replaces the old page, repairs a run that broke off, and changes the code only when it runs', () => {
    for (const half of ['code', 'code.new', 'data.old', 'data']) { mkdirSync(at(half), { recursive: true }); writeFileSync(at(half, 'rest.txt'), 'x'); }
    for (const name of ['opened.json', 'health.json']) writeFileSync(at(name), '{}');
    expect(install()).toMatch(/\d groups may get comments/);
    expect(readdirSync(root())).toEqual(['code']);
    expect(existsSync(at('code', 'docs'))).toBe(false);

    const tool = path.join(origin, TOOL);
    writeFileSync(tool, `${readFileSync(tool, 'utf8')}\n// newer\n`);
    commit();
    expect(readFileSync(at('code', TOOL), 'utf8')).not.toContain('// newer');
    install();
    expect(readFileSync(at('code', TOOL), 'utf8')).toContain('// newer');
  }, 180_000);

  it('leaves a working copy alone when a new clone fails', () => {
    rmSync(path.join(origin, '.git'), { recursive: true, force: true });
    expect(() => install()).toThrow();
    expect(existsSync(at('code', TOOL))).toBe(true);
  }, 180_000);

  it('goes away without a word, and keeps the list of groups', () => {
    writeFileSync(at('log.txt'), 'x');
    expect(install('-Remove')).toBe('');
    expect(existsSync(root())).toBe(false);
    expect(readdirSync(path.join(home, 'groups'))).toEqual(['groups.json']);
    expect(install('-Remove')).toBe('');
  }, 180_000);
});
