// A test that depends on the real date is a bug that waits: reel-lane-harness.ts built "a little later"
// from the real clock against items with fixed dates, and main went red on 2026-12-21 (#7989).
// This sweep counts every place under scripts/social, scripts/ops and scripts/watchdog that reads the
// real clock with no way to hand it one, and holds each file to the number it had on 2026-12-22
// (wall-clock-allowlist.json). The numbers only go down: new code takes `now` from its caller.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { clockReads, isTestSide, scan } from './wall-clock.mjs';

const root = path.join(__dirname, '../..');
const SELF = 'scripts/ops/wall-clock.test.ts';
const allowed: Record<string, number> = JSON.parse(readFileSync(path.join(__dirname, 'wall-clock-allowlist.json'), 'utf8'));

describe('clockReads', () => {
  it('counts a read nobody can replace', () => {
    expect(clockReads('const now = new Date();')).toBe(1);
    expect(clockReads('const t = Date.now();\nreturn { at: new Date( ) };')).toBe(2);
    expect(clockReads('export const later = (m) => ({ now: new Date(Date.now() + m * 60_000) });')).toBe(1);
  });
  it('does not count a clock the caller can replace, in library code', () => {
    expect(clockReads('export function due({ now = new Date() } = {}) {}')).toBe(0);
    expect(clockReads('function f(now = Date.now()) {}')).toBe(0);
    expect(clockReads('const t = opts.now ?? Date.now();')).toBe(0);
    expect(clockReads('const clock = deps.clock || (() => new Date());')).toBe(0);
  });
  it('counts even those in a test or a test helper: there the default IS the real clock', () => {
    expect(clockReads('export const item = ({ now = new Date() } = {}) => ({})', { testSide: true })).toBe(1);
    expect(isTestSide('scripts/social/lib/reel-lane-harness.ts')).toBe(true);
    expect(isTestSide('scripts/social/x.test.ts')).toBe(true);
    expect(isTestSide('scripts/social/check-drafts.mjs')).toBe(false);
  });
  it('does not count a date that is given, or a comment', () => {
    expect(clockReads("const d = new Date('2026-12-21T00:00:00Z'); const e = new Date(ms);")).toBe(0);
    expect(clockReads('// was: new Date()\n * Date.now() is read once')).toBe(0);
  });
});

describe('no new read of the real clock', () => {
  const found = scan(root, { skip: [SELF] });

  it('finds the code', () => {
    expect(Object.keys(found).length).toBeGreaterThan(20);
  });

  it('no file reads the real clock more often than it did (take `now` from the caller; in a test, pass a fixed date)', () => {
    const more = Object.entries(found)
      .filter(([file, count]) => count > (allowed[file] ?? 0))
      .map(([file, count]) => `${file}: ${count} read(s) of the real clock, ${allowed[file] ?? 0} allowed`);
    expect(more).toEqual([]);
  });

  it('the list is lowered when a file gets better, so the old number cannot be used up again', () => {
    const stale = Object.entries(allowed)
      .filter(([file, count]) => (found[file] ?? 0) < count)
      .map(([file, count]) => `${file}: now ${found[file] ?? 0}, the list says ${count}: lower it in wall-clock-allowlist.json`);
    expect(stale).toEqual([]);
  });
});
