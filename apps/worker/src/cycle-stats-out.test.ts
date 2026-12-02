import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeCycleStats } from './cycle-stats-out';

const dir = mkdtempSync(join(tmpdir(), 'cycle-stats-out-'));
const NOW = new Date('2026-12-02T01:10:00Z');

afterEach(() => vi.restoreAllMocks());

describe('writeCycleStats', () => {
  it('writes ok:true with sanitized counts only', () => {
    const path = join(dir, 'nested', 'ok.json');
    const stats = { extracted: 3, v2Held: 2, heldPassReasons: { a: 1 }, mode: 'all', headline: 'Taylor engaged', list: [1] };
    expect(writeCycleStats(path, { ok: true, stats }, NOW)).toBe(true);
    const doc = JSON.parse(readFileSync(path, 'utf8'));
    expect(doc).toEqual({
      at: '2026-12-02T01:10:00.000Z',
      ok: true,
      stats: { extracted: 3, v2Held: 2, heldPassReasons: { a: 1 } },
    });
  });

  it('writes ok:false with empty stats for a crashed cycle', () => {
    const path = join(dir, 'crash.json');
    expect(writeCycleStats(path, { ok: false, stats: {} }, NOW)).toBe(true);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ at: '2026-12-02T01:10:00.000Z', ok: false, stats: {} });
  });

  it('does not throw for an unwritable path and logs one line without the error text', () => {
    const blocker = join(dir, 'blocker');
    writeFileSync(blocker, 'x');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(writeCycleStats(join(blocker, 'child', 'out.json'), { ok: true, stats: { a: 1 } }, NOW)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain(dir);
  });

  it('writes nothing when the path is unset', () => {
    expect(writeCycleStats(undefined, { ok: true, stats: { a: 1 } }, NOW)).toBe(false);
    expect(writeCycleStats('', { ok: true, stats: { a: 1 } }, NOW)).toBe(false);
    expect(existsSync(join(dir, 'undefined'))).toBe(false);
  });
});
