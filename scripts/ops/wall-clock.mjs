// Counts the places where code under scripts/social, scripts/ops and scripts/watchdog reads the real
// clock with no way for a caller to hand it one. A test that reaches such a place passes today and
// fails on another day: main went red that way on 2026-12-21 (#7989, reel-lane-harness.ts).
// Used by wall-clock.test.ts only; it starts nothing.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const SCOPES = ['scripts/social', 'scripts/ops', 'scripts/watchdog'];
const READ = /\bDate\.now\(\)|\bnew Date\(\s*\)/g;
/** A clock the caller can replace: `now = new Date()` in a parameter list, `?? Date.now()`, `|| Date.now()`, `() => Date.now()`. */
const INJECTABLE = /(?:\?\?|\|\||=>|(?<!\b(?:const|let|var)\s+[\w$]+\s*)(?<![=!<>])=)\s*(?:\bDate\.now\(\)|\bnew Date\(\s*\))/g;

/** Test files and the helpers only tests load: there every read counts, a default included. */
export const isTestSide = (file) => /\.test\.ts$|\.ts$|harness|test-helper|test-item|sandbox|fixture/.test(file);

/** How many times `text` reads the real clock. In library code a read that a caller can replace is not counted. */
export function clockReads(text, { testSide = false } = {}) {
  let count = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('//') || line.startsWith('*') || line.startsWith('/*')) continue;
    count += (line.match(READ) ?? []).length - (testSide ? 0 : (line.match(INJECTABLE) ?? []).length);
  }
  return count;
}

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(path.join(dir, entry.name));
    return /\.(mjs|ts)$/.test(entry.name) ? [path.join(dir, entry.name)] : [];
  });

/** `{ 'scripts/social/x.mjs': 2, ... }` for every file in scope with one read or more. */
export function scan(root, { skip = [] } = {}) {
  const found = {};
  for (const scope of SCOPES) {
    for (const file of walk(path.join(root, scope))) {
      const rel = path.relative(root, file).split(path.sep).join('/');
      if (skip.includes(rel)) continue;
      const count = clockReads(readFileSync(file, 'utf8'), { testSide: isTestSide(rel) });
      if (count > 0) found[rel] = count;
    }
  }
  return found;
}
