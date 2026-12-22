// Test files run side by side in one checkout, so a test that moves or deletes something the others read fails
// them at random. That is how one test took the published content bundle away for three seconds of every run and
// kept every daily content PR red from 2026-12-15 to 12-20 (#7821, #7948). This holds the line: no test file may
// name the published bundle folder and also move or delete files. A test that needs an empty bundle folder gets a
// temp folder of its own, or an injected reader.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SKIP = new Set(['node_modules', '.next', '.expo', '.turbo', 'dist', 'dist-ios', 'dist-android', 'build', 'coverage']);
const TEST_FILE = /\.test\.(?:ts|tsx|mts|mjs|js)$/;
const NAMES_BUNDLE_FOLDER = /public\/content|['"]public['"],\s*['"]content['"]/;
const MOVES_OR_DELETES = /\b(?:rename|renameSync|rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync|cp|cpSync)\s*\(/;
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

function testFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) testFiles(join(dir, entry.name), out);
    } else if (TEST_FILE.test(entry.name)) out.push(join(dir, entry.name));
  }
  return out;
}

/** Would this test source be able to take the published bundle from the others? */
export function touchesSharedBundle(source: string): boolean {
  const code = withoutComments(source);
  return NAMES_BUNDLE_FOLDER.test(code) && MOVES_OR_DELETES.test(code);
}

describe('test files share one checkout', () => {
  it('knows the old offender when it sees it', () => {
    const old = "const publishedRoot = path.join(process.cwd(), 'apps', 'web', 'public', 'content');\nawait rename(publishedRoot, backupRoot);";
    expect(touchesSharedBundle(old)).toBe(true);
    expect(touchesSharedBundle("// reads apps/web/public/content\nawait rm(tempDir, { recursive: true });")).toBe(false);
    expect(touchesSharedBundle("readFileSync('apps/web/public/content/current.json')")).toBe(false);
  });

  it('no test file moves or deletes the published content bundle', () => {
    const files = ['apps', 'packages', 'scripts'].flatMap((dir) => testFiles(join(ROOT, dir)));
    expect(files.length).toBeGreaterThan(500);
    const offenders = files.filter((file) => touchesSharedBundle(readFileSync(file, 'utf8'))).map((file) => relative(ROOT, file).split('\\').join('/'));
    // This file holds the old offender as an example, and nothing else.
    expect(offenders).toEqual(['scripts/shared-checkout.test.ts']);
  });
});
