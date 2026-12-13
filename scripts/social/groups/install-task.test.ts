// A trial run of the installer on Windows: everything goes into a temporary folder, from a small
// repo made here, without the task. What it would register is read from the script only.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('./install-task.ps1', import.meta.url));
const REPO = path.resolve(path.dirname(SCRIPT), '..', '..', '..');
const ready = process.platform === 'win32' && existsSync(path.join(homedir(), 'bin', 'hidden', 'run-hidden.exe'));

describe('the task', () => {
  it('starts hidden, for this user only, and needs a node that can shut the stories in', () => {
    const text = readFileSync(SCRIPT, 'utf8');
    expect(text).toMatch(/New-HiddenTaskAction -Execute \$node/);
    expect(text).not.toMatch(/New-ScheduledTaskAction|schtasks/);
    expect(text).toMatch(/-RunLevel Limited/);
    expect(text).toMatch(/\[version\]\$version -lt \[version\]'24\.0\.0'/);
  });
});

describe.runIf(ready)('the installer', () => {
  let home: string;
  let origin: string;
  const root = () => path.join(home, 'page');
  const at = (...parts: string[]) => path.join(root(), ...parts);
  const git = (...args: string[]) => execFileSync('git', ['-C', origin, '-c', 'user.name=x', '-c', 'user.email=x@example.com', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const install = (...extra: string[]) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Root', root(), '-From', `file:///${origin.replaceAll('\\', '/')}`, '-ShortcutFolder', home, '-WithoutTask', ...extra],
    { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GROUP_POSTS_DIR: path.join(home, 'groups') } });
  const story = (title: string) => writeFileSync(path.join(origin, 'supabase/seed/content/a.mjs'), `export default { items: [{ title: '${title}' }] };`);
  const commit = () => { git('add', '.'); git('commit', '--quiet', '-m', 'x'); };

  beforeAll(() => {
    home = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'group-install-')));
    origin = path.join(home, 'origin');
    for (const part of ['package.json', 'packages/shared/package.json', 'packages/shared/src', 'scripts']) cpSync(path.join(REPO, part), path.join(origin, part), { recursive: true });
    for (const part of ['content', 'videos']) mkdirSync(path.join(origin, 'supabase/seed', part), { recursive: true });
    writeFileSync(path.join(origin, 'supabase/seed/story-ledger.mjs'), 'export default { aliases: {}, gone: {} };');
    writeFileSync(path.join(origin, 'supabase/seed/videos/a.mjs'), 'export default { videos: [] };');
    story('first');
    execFileSync('git', ['init', '--quiet', '-b', 'main', origin], { windowsHide: true });
    commit();
  }, 120_000);

  it('repairs a run that broke off, can run twice, and changes the code only then', () => {
    for (const half of ['code', 'code.new', 'data.old', 'data']) { mkdirSync(at(half, '.git'), { recursive: true }); writeFileSync(at(half, 'rest.txt'), 'x'); }
    expect(install()).toMatch(/1 stories can be read/);
    expect(existsSync(path.join(home, 'Long Live group post.lnk'))).toBe(true);
    expect(readdirSync(root()).sort()).toEqual(['code', 'data', 'data.updated']);
    expect(existsSync(at('code', 'supabase'))).toBe(false);
    expect(readdirSync(at('data')).sort()).toEqual(['.git', 'supabase']);

    const tool = path.join(origin, 'scripts/social/groups/daily.mjs');
    writeFileSync(tool, `${readFileSync(tool, 'utf8')}\n// newer\n`);
    story('second');
    commit();
    execFileSync(process.execPath, [at('code/scripts/social/groups/daily.mjs'), '--check'], { windowsHide: true, stdio: 'ignore' });
    expect(readFileSync(at('data/supabase/seed/content/a.mjs'), 'utf8')).toContain('second');
    expect(readFileSync(at('code/scripts/social/groups/daily.mjs'), 'utf8')).not.toContain('// newer');
    install();
    expect(readFileSync(at('code/scripts/social/groups/daily.mjs'), 'utf8')).toContain('// newer');
  }, 180_000);

  it('leaves a working copy alone when a new clone fails', () => {
    const moved = `${origin}-away`;
    cpSync(origin, moved, { recursive: true });
    rmSync(path.join(origin, '.git'), { recursive: true, force: true });
    expect(() => install()).toThrow();
    expect(existsSync(at('code/scripts/social/groups/daily.mjs'))).toBe(true);
    cpSync(path.join(moved, '.git'), path.join(origin, '.git'), { recursive: true });
  }, 180_000);

  it('goes away without a word, and keeps the ledger and the list of groups', () => {
    writeFileSync(path.join(home, 'groups', 'groups.json'), '{}');
    for (const name of ['opened.json', 'health.json', 'log.txt']) writeFileSync(at(name), '{}');
    expect(install('-Remove')).toBe('');
    expect(existsSync(root())).toBe(false);
    expect(existsSync(path.join(home, 'Long Live group post.lnk'))).toBe(false);
    expect(readdirSync(path.join(home, 'groups')).sort()).toEqual(['groups.json', 'ledger.head', 'ledger.jsonl']);
    expect(existsSync(path.join(home, 'groups.started'))).toBe(true);
    expect(install('-Remove')).toBe('');
  }, 180_000);
});
