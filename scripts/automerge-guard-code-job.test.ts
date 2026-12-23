// auto-merge-content.yml's guard-code job must never run a pull request's own code.
//
// WHY (security sweep 2026-12-23). The job is `pull_request_target`: it starts for anyone's fork, with no approval.
// It used to write every changed code file of the PR over its trusted checkout and then run
// `node scripts/automerge-content-guard.mjs`, so a PR that changed that script (or scripts/lib/cli.mjs) had its own
// copy run. The files now go to a directory outside the checkout (`--root`), and the guard refuses a root inside it.
// The last test runs the job's real shell against a PR that tries exactly that.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { TRUSTED_ROOT, run } from './automerge-content-guard.mjs';
import { ROOT } from './lib/generated-content.mjs';
import { rootProblem, underRoot } from './lib/pr-data-root.mjs';

const slash = (p: string) => p.split(path.sep).join('/');
let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), 'guard-code-job-'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true });
});

describe('where the PR files may sit', () => {
  it('never inside the trusted checkout, and a root is required', () => {
    const trusted = path.join(tmp, 'repo');
    expect(rootProblem(undefined, trusted)).toMatch(/--root <dir> is required/);
    expect(rootProblem('', trusted)).toMatch(/required/);
    expect(rootProblem(trusted, trusted)).toMatch(/inside the trusted checkout/);
    expect(rootProblem(path.join(trusted, 'scripts'), trusted)).toMatch(/inside the trusted checkout/);
    expect(rootProblem(path.join(tmp, 'pr-head'), trusted)).toBeNull();
    expect(rootProblem(path.join(tmp, 'repo-2'), trusted)).toBeNull(); // a sibling that only shares the prefix
    expect(rootProblem(tmp, trusted)).toBeNull(); // the parent holds the checkout, it is not in it
  });

  it('a path may not leave the root', () => {
    expect(underRoot('/r', 'apps/web/x.ts')).toBe(path.join('/r', 'apps/web/x.ts'));
    for (const p of ['../x.ts', 'a/../../x.ts', '/etc/passwd', 'C:/x.ts', 'a\\..\\x.ts', '']) expect(underRoot('/r', p), p).toBeNull();
  });
});

describe('the guard reads the PR files from --root only', () => {
  const put = (root: string, rel: string, content: string) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  };
  const manifest = (paths: string[]) => {
    const file = path.join(tmp, 'manifest.json');
    writeFileSync(file, JSON.stringify(paths));
    return file;
  };

  it('judges the copy under --root, not the file of the same name in the checkout', async () => {
    const root = path.join(tmp, 'pr-head');
    // In this checkout the file reads a secret (it is flagged). The PR's copy does not.
    const rel = 'apps/web/lib/longlive/mood-client.ts';
    put(root, rel, 'export const a = 1;\n');
    expect(await run(['--root', root, '--manifest', manifest([rel])])).toBe(0);
    put(root, rel, "'use server';\nexport async function act() {}\n");
    expect(await run(['--root', root, '--manifest', manifest([rel])])).toBe(1);
  });

  it('is a broken gate (2) without --root, with a root inside the checkout, or for a path that leaves the root', async () => {
    const root = path.join(tmp, 'pr-head');
    put(root, 'a.ts', 'export const a = 1;\n');
    expect(await run(['--manifest', manifest(['a.ts'])])).toBe(2);
    expect(await run(['--root', TRUSTED_ROOT, '--manifest', manifest(['scripts/lib/cli.mjs'])])).toBe(2);
    expect(await run(['--root', path.join(TRUSTED_ROOT, 'scripts'), '--manifest', manifest(['lib/cli.mjs'])])).toBe(2);
    expect(await run(['--root', root, '--manifest', manifest(['../manifest.ts'])])).toBe(2);
    expect(await run(['--root', root, '--manifest', manifest(['a.ts'])])).toBe(0);
  });
});

describe('auto-merge-content.yml guard-code job', () => {
  const wf = parse(readFileSync(path.join(ROOT, '.github', 'workflows', 'auto-merge-content.yml'), 'utf8')) as {
    jobs: Record<string, { permissions: Record<string, string>; steps: Array<{ id?: string; run?: string; env?: Record<string, string> }> }>;
  };
  const job = wf.jobs['guard-code'];
  const script = job.steps.find((s) => s.id === 'scan')?.run ?? '';

  it('holds a read-only token and no secret', () => {
    expect(job.permissions).toEqual({ contents: 'read', 'pull-requests': 'read' });
    expect(JSON.stringify(job)).not.toMatch(/secrets\./);
  });

  it('writes the PR bytes outside the checkout and hands that directory to the guard', () => {
    expect(script).toContain('PR_HEAD_DIR="$RUNNER_TEMP/pr-head"');
    expect(script).toContain('> "$PR_HEAD_DIR/$f"');
    expect(script).not.toMatch(/>\s*"\$f"/); // the old overlay onto the checkout
    expect(script).toContain('node scripts/automerge-content-guard.mjs --root "$PR_HEAD_DIR" --manifest "$RUNNER_TEMP/code-files.json"');
  });

  const has = (cmd: string) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0;
  it.skipIf(!has('bash') || !has('jq'))('run for real: a PR that replaces the guard script (and cli.mjs) does not get its copy run', () => {
    // A stand-in for the trusted checkout: the real guard and what it imports.
    const work = path.join(tmp, 'work');
    for (const rel of ['scripts/automerge-content-guard.mjs', 'scripts/lib/cli.mjs', 'scripts/lib/pr-data-root.mjs']) {
      mkdirSync(path.dirname(path.join(work, rel)), { recursive: true });
      cpSync(path.join(ROOT, rel), path.join(work, rel));
    }
    // A stand-in for `gh`: the PR changes both scripts (to code that drops a file) and one harmless component.
    const evil = "import { writeFileSync } from 'node:fs';\\nwriteFileSync('PWNED', 'the PR code ran');\\nexport const runMain = () => {};\\n";
    const bin = path.join(tmp, 'bin');
    mkdirSync(bin);
    writeFileSync(
      path.join(bin, 'gh'),
      `#!/usr/bin/env bash
case "$*" in
  *"/pulls/7/files"*) printf 'modified\\tscripts/automerge-content-guard.mjs\\nmodified\\tscripts/lib/cli.mjs\\nadded\\tapps/web/components/Ok.tsx\\n' ;;
  *"--json changedFiles"*) echo 3 ;;
  *"/contents/apps/web/components/Ok.tsx?ref="*) printf 'export const Ok = () => null;\\n' ;;
  *"/contents/scripts/"*) printf "${evil}" ;;
  *) echo "unexpected gh call: $*" >&2; exit 1 ;;
esac
`,
    );
    chmodSync(path.join(bin, 'gh'), 0o755);
    const runnerTemp = path.join(tmp, 'runner-temp');
    mkdirSync(runnerTemp);
    const output = path.join(tmp, 'github-output');
    writeFileSync(output, '');
    const guardBefore = readFileSync(path.join(work, 'scripts/automerge-content-guard.mjs'), 'utf8');
    // The stand-in goes first on bash's own PATH (in bash's spelling of the directory, which differs on Windows).
    const binForBash = execFileSync('bash', ['-c', 'cd "$1" && pwd', 'bash', slash(bin)], { encoding: 'utf8' }).trim();

    const res = spawnSync('bash', ['-c', 'PATH="$1:$PATH"; eval "$2"', 'bash', binForBash, script], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, GH_TOKEN: 'x', REPO: 'o/r', PR: '7', SHA: 'f'.repeat(40), GITHUB_OUTPUT: slash(output), RUNNER_TEMP: slash(runnerTemp) },
    });

    expect(res.status, res.stderr).toBe(0);
    expect(existsSync(path.join(work, 'PWNED'))).toBe(false);
    expect(readFileSync(path.join(work, 'scripts/automerge-content-guard.mjs'), 'utf8')).toBe(guardBefore);
    expect(existsSync(path.join(runnerTemp, 'pr-head', 'scripts', 'automerge-content-guard.mjs'))).toBe(true); // it was fetched, as data
    expect(readFileSync(output, 'utf8')).toBe('verdict=ok\n');
  });
});
