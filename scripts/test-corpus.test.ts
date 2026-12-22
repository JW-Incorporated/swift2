import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs CLI module, no type declarations
import { blame, checkReport, discoverRoots, failedFiles, failuresOnBase, stillFailingAfter, testsWith, verdictLine, vitestArgs } from './test-corpus.mjs';

const root = mkdtempSync(join(tmpdir(), 'test-corpus-'));
function put(rel: string, text: string) {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

put('apps/web/lib/longlive/content-vault.generated.ts', 'export const X = 1;');
put('apps/web/lib/longlive/content.ts', "import { X } from './content-vault.generated';");
put('scripts/lib/loader.mjs', "readFileSync(join(ROOT, 'supabase', 'seed', 'tracks'));");
put('scripts/lib/mentions-only.mjs', '// reads nothing; see supabase/seed/README');
put('scripts/lib/reads-other.mjs', "readFileSync('package.json');");
put('scripts/seed-path.test.ts', "const p = 'supabase/seed/content/x.json';");
put('scripts/plain.test.ts', "expect(1).toBe(1);");
put('scripts/parity/fixture/web/content-vault.generated.ts', 'export const X = 0;');
put('apps/web/node_modules/pkg/a.generated.ts', '');

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('test-corpus zero-file guard', () => {
  it('never lets vitest pass with no tests', () => {
    expect(vitestArgs(['a.generated.ts'], [], 'r.json')).not.toContain('--passWithNoTests');
    expect(vitestArgs(['a.generated.ts'], [], 'r.json')).toContain('--outputFile.json=r.json');
  });

  it('fails a run that resolved zero test files, or left no report', () => {
    expect(checkReport({ testResults: [] })).toMatch(/zero test files/);
    expect(checkReport(null)).toMatch(/zero test files/);
    expect(checkReport({})).toMatch(/zero test files/);
  });

  it('accepts a run that executed at least one test file', () => {
    expect(checkReport({ testResults: [{ name: 'x.test.ts' }] })).toBeNull();
  });
});

describe('test-corpus discoverRoots', () => {
  const roots: string[] = discoverRoots(root);

  it('takes every generated content module as a root, except frozen fixtures and node_modules', () => {
    expect(roots).toContain('apps/web/lib/longlive/content-vault.generated.ts');
    expect(roots).not.toContain('scripts/parity/fixture/web/content-vault.generated.ts');
    expect(roots).not.toContain('apps/web/node_modules/pkg/a.generated.ts');
  });

  it('takes a source module that reads the seed through fs, not one that only mentions it', () => {
    expect(roots).toContain('scripts/lib/loader.mjs');
    expect(roots).not.toContain('scripts/lib/mentions-only.mjs');
    expect(roots).not.toContain('scripts/lib/reads-other.mjs');
  });

  it('takes a test that names the seed path itself, and leaves importers to vitest related', () => {
    expect(roots).toContain('scripts/seed-path.test.ts');
    expect(roots).not.toContain('scripts/plain.test.ts');
    expect(roots).not.toContain('apps/web/lib/longlive/content.ts');
  });
});

// A content PR is stopped by its own content only (#7821: one test that failed beside another kept a week of them red).
describe('test-corpus blame', () => {
  const test = (fullName: string, status: string) => ({ fullName, status });
  const file = (name: string, status: string, tests: ReturnType<typeof test>[]) => ({ name: join(process.cwd(), name), status, assertionResults: tests });
  const A1 = 'scripts/a.test.ts > one';
  const A2 = 'scripts/a.test.ts > two';
  const B = 'scripts/b.test.ts > (the whole file)';

  it('names every failed test, and a file that did not load as a whole', () => {
    const report = { testResults: [file('scripts/a.test.ts', 'failed', [test('one', 'failed'), test('two', 'passed')]), file('scripts/b.test.ts', 'failed', [])] };
    expect(testsWith(report, 'failed')).toEqual([A1, B]);
    expect(testsWith(report, 'passed')).toEqual([A2]);
    expect(testsWith(null, 'failed')).toEqual([]);
    expect(failedFiles(report)).toHaveLength(2);
  });

  it('keeps two tests with one name apart, by their place in the file', () => {
    const twice = (first: string, second: string) => ({ testResults: [file('scripts/a.test.ts', 'failed', [test('one', first), test('one', second)])] });
    expect(testsWith(twice('passed', 'failed'), 'failed')).toEqual(['scripts/a.test.ts > one (2)']);
    expect(testsWith(twice('failed', 'passed'), 'failed')).toEqual([A1]);
    // The first is red on main, the second is broken by the content: the second still blocks.
    const onBase = failuresOnBase(1, twice('failed', 'passed'));
    expect(blame({ failed: testsWith(twice('failed', 'failed'), 'failed'), stillFailing: testsWith(twice('failed', 'failed'), 'failed'), failingOnBase: onBase }).blockers).toEqual(['scripts/a.test.ts > one (2)']);
  });

  it('a test passes on its own only when the rerun shows it passing', () => {
    const rerun = { testResults: [file('scripts/a.test.ts', 'failed', [test('one', 'passed'), test('two', 'failed')])] };
    expect(stillFailingAfter([A1, A2], rerun)).toEqual([A2]);
    // The rerun died: nothing is shown passing, so nothing is called flaky.
    expect(stillFailingAfter([A1, A2], null)).toEqual([A1, A2]);
  });

  it('does not block on tests that pass on their own', () => {
    expect(blame({ failed: [A1, A2], stillFailing: [], failingOnBase: undefined })).toEqual({ verdict: 'flaky', blockers: [] });
  });

  it('does not block on a test that is red on the base commit too', () => {
    expect(blame({ failed: [A1], stillFailing: [A1], failingOnBase: [A1] })).toEqual({ verdict: 'not-this-content', blockers: [] });
  });

  it('blocks when the test passes on the base and fails here', () => {
    expect(blame({ failed: [A1], stillFailing: [A1], failingOnBase: failuresOnBase(0, null) })).toEqual({ verdict: 'this-content', blockers: [A1] });
  });

  it('a test that is red on main does not hide another test of the same file that this content breaks', () => {
    const onBase = failuresOnBase(1, { testResults: [file('scripts/a.test.ts', 'failed', [test('one', 'failed'), test('two', 'passed')])] });
    expect(blame({ failed: [A1, A2], stillFailing: [A1, A2], failingOnBase: onBase })).toEqual({ verdict: 'this-content', blockers: [A2] });
  });

  it('blocks when the base run dies: crashed, killed, or no report that names a failed test', () => {
    for (const [status, report] of [[1, null], [null, null], [137, { testResults: [] }], [1, { testResults: [file('scripts/a.test.ts', 'passed', [test('one', 'passed')])] }]] as const) {
      const onBase = failuresOnBase(status, report);
      expect(onBase).toBeUndefined();
      expect(blame({ failed: [A1, B], stillFailing: [A1, B], failingOnBase: onBase })).toEqual({ verdict: 'this-content', blockers: [A1, B] });
    }
  });

  it('blocks when there is no base to ask, and when no failed test was named at all', () => {
    expect(blame({ failed: [A1], stillFailing: [A1], failingOnBase: undefined })).toEqual({ verdict: 'this-content', blockers: [A1] });
    expect(blame({ failed: [], stillFailing: [], failingOnBase: [] }).verdict).toBe('unknown');
  });

  it('says it as a warning when it lets the PR through and as an error when it does not', () => {
    expect(verdictLine({ verdict: 'flaky', blockers: [] }, [A1])).toMatch(/^::warning title=Corpus tests flaky::/);
    expect(verdictLine({ verdict: 'not-this-content', blockers: [] }, [A1])).toMatch(/^::warning /);
    expect(verdictLine({ verdict: 'this-content', blockers: [A2] }, [A1, A2])).toMatch(/^::error title=This content breaks a test::scripts\/a\.test\.ts > two$/);
    expect(verdictLine({ verdict: 'unknown', blockers: [] }, [])).toMatch(/^::error /);
  });
});
