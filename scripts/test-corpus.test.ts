import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs CLI module, no type declarations
import { blame, checkReport, discoverRoots, failedFiles, verdictLine, vitestArgs } from './test-corpus.mjs';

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
  const a = '/repo/scripts/a.test.ts';
  const b = '/repo/scripts/b.test.ts';

  it('reads the failed files out of the vitest report', () => {
    expect(failedFiles({ testResults: [{ name: 'a.test.ts', status: 'failed' }, { name: 'b.test.ts', status: 'passed' }] })).toEqual(['a.test.ts']);
    expect(failedFiles(null)).toEqual([]);
  });

  it('does not block on tests that pass on their own', () => {
    expect(blame({ failed: [a, b], stillFailing: [], failingOnBase: undefined })).toEqual({ verdict: 'flaky', blockers: [] });
  });

  it('does not block on a test that is red on the base commit too', () => {
    expect(blame({ failed: [a], stillFailing: [a], failingOnBase: [a] })).toEqual({ verdict: 'not-this-content', blockers: [] });
  });

  it('blocks when the test passes on the base and fails here', () => {
    expect(blame({ failed: [a], stillFailing: [a], failingOnBase: [] })).toEqual({ verdict: 'this-content', blockers: [a] });
  });

  it('a test that is red on main does not hide one that this content breaks', () => {
    expect(blame({ failed: [a, b], stillFailing: [a, b], failingOnBase: [a] })).toEqual({ verdict: 'this-content', blockers: [b] });
  });

  it('blocks when it cannot tell: no base, a base run that broke, or no failed file named', () => {
    expect(blame({ failed: [a], stillFailing: [a], failingOnBase: undefined })).toEqual({ verdict: 'this-content', blockers: [a] });
    expect(blame({ failed: [], stillFailing: [], failingOnBase: [] }).verdict).toBe('unknown');
  });

  it('says it as a warning when it lets the PR through and as an error when it does not', () => {
    expect(verdictLine({ verdict: 'flaky', blockers: [] }, [a])).toMatch(/^::warning title=Corpus tests flaky::/);
    expect(verdictLine({ verdict: 'not-this-content', blockers: [] }, [a])).toMatch(/^::warning /);
    expect(verdictLine({ verdict: 'this-content', blockers: [b] }, [a, b])).toMatch(/^::error title=This content breaks a test::.*b\.test\.ts$/);
    expect(verdictLine({ verdict: 'this-content', blockers: [b] }, [a, b])).not.toContain('a.test.ts');
    expect(verdictLine({ verdict: 'unknown', blockers: [] }, [])).toMatch(/^::error /);
  });
});
