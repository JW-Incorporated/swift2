import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { evaluateCrossposts, readInstagramRecords } from './check-facebook-crosspost.mjs';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fb-crosspost-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const FAIL = { facebookError: 'could not get a Page token, nothing was sent to the Page: Graph HTTP 400' };
const OK = { facebookPostId: 'fb-1' };

/** Writes one record per entry, oldest first, and returns the verdict. */
function verdict(entries: Record<string, unknown>[]) {
  entries.forEach((entry, i) =>
    writeFileSync(
      join(dir, `${i}.json`),
      JSON.stringify({ platform: 'instagram', postedAt: `2026-12-0${i + 1}T17:00:00Z`, ...entry }),
    ),
  );
  return evaluateCrossposts(readInstagramRecords(dir));
}

describe('facebook cross-post watchdog', () => {
  it('alarms when the newest two Instagram posts both failed, quoting the newest error', () => {
    const result = verdict([OK, FAIL, { platform: 'x' }, FAIL]);
    expect(result.exitCode).toBe(1);
    expect(result.body).toContain('3.json');
    expect(result.body).toContain(FAIL.facebookError);
  });

  it.each([
    ['one failure', [OK, FAIL]],
    ['a success after failures', [FAIL, FAIL, OK]],
    ['records without either field (cross-posting off, or older than the field)', [{}, {}, {}]],
    ['an empty ledger', []],
  ])('stays quiet on %s', (_label, entries) => {
    expect(verdict(entries).exitCode).toBe(0);
  });

  it('skips an unreadable record, and throws when the directory is missing', () => {
    writeFileSync(join(dir, 'bad.json'), '{');
    expect(verdict([FAIL, FAIL]).exitCode).toBe(1);
    expect(() => readInstagramRecords(join(dir, 'missing'))).toThrow();
  });
});
