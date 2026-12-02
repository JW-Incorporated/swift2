import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_CYCLES, main, rollCycles, serializeRolling } from './roll-cycle-stats.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const cycle = (at: string, stats: unknown = { a: 1 }, ok = true) => ({ at, ok, stats });

describe('rollCycles', () => {
  it('appends to an existing list, sorted by at', () => {
    const existing = { version: 1, cycles: [cycle('2026-12-02T09:00:00.000Z')] };
    const out = rollCycles(existing, cycle('2026-12-02T05:00:00Z'), NOW);
    expect(out.version).toBe(1);
    expect(out.cycles.map((c) => c.at)).toEqual(['2026-12-02T05:00:00.000Z', '2026-12-02T09:00:00.000Z']);
  });

  it('drops cycles older than 7 days against a fixed clock', () => {
    const existing = {
      version: 1,
      cycles: [cycle('2026-11-25T11:59:59.000Z'), cycle('2026-11-25T12:00:00.000Z'), cycle('2026-11-20T00:00:00.000Z')],
    };
    const out = rollCycles(existing, cycle('2026-12-02T11:00:00Z'), NOW);
    expect(out.cycles.map((c) => c.at)).toEqual(['2026-11-25T12:00:00.000Z', '2026-12-02T11:00:00.000Z']);
  });

  it('caps at 400, keeping the newest', () => {
    const many = Array.from({ length: 450 }, (_, i) => cycle(new Date(NOW - (450 - i) * 60_000).toISOString(), { i }));
    const out = rollCycles({ version: 1, cycles: many }, cycle(new Date(NOW).toISOString(), { i: 999 }), NOW);
    expect(out.cycles).toHaveLength(MAX_CYCLES);
    expect(out.cycles.at(-1)?.stats).toEqual({ i: 999 });
    expect(out.cycles[0]?.stats).toEqual({ i: 51 });
  });

  it('starts fresh from a corrupt or missing existing file', () => {
    for (const bad of [undefined, null, 'garbage', { version: 1 }, { cycles: 'x' }, []]) {
      expect(rollCycles(bad, cycle('2026-12-02T11:00:00Z'), NOW).cycles).toHaveLength(1);
    }
  });

  it('re-sanitizes a poisoned new cycle and poisoned history', () => {
    const poisoned = cycle('2026-12-02T11:00:00Z', { n: 2, headline: 'Secret headline', list: ['x'], map: { u: 'http://x', k: 1 } });
    const existing = { version: 1, cycles: [cycle('2026-12-02T10:00:00Z', { title: 'Old headline', c: 1 }), { bogus: true }] };
    const out = rollCycles(existing, { ...poisoned, extra: 'leak' }, NOW);
    expect(JSON.stringify(out)).not.toMatch(/headline|http|leak|Secret/);
    expect(out.cycles.map((c) => c.stats)).toEqual([{ c: 1 }, { n: 2, map: { k: 1 } }]);
  });
});

describe('serializeRolling', () => {
  it('emits parseable JSON with one cycle per line', () => {
    const rolled = rollCycles(undefined, cycle('2026-12-02T11:00:00Z'), NOW);
    const text = serializeRolling(rolled);
    expect(JSON.parse(text)).toEqual(rolled);
    expect(text.trimEnd().split('\n')).toHaveLength(3);
  });
});

describe('main', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roll-cycle-stats-'));
  const p = (name: string) => join(dir, name);

  it('writes the rolled file and keeps history from the existing file', () => {
    writeFileSync(p('existing.json'), serializeRolling(rollCycles(undefined, cycle('2026-12-02T08:00:00Z'), NOW)));
    writeFileSync(p('new.json'), JSON.stringify(cycle('2026-12-02T11:00:00Z', { z: 1 })));
    expect(main([p('existing.json'), p('new.json'), p('out.json')], NOW)).toBe(0);
    expect(JSON.parse(readFileSync(p('out.json'), 'utf8')).cycles).toHaveLength(2);
  });

  it('exits 0 and writes nothing when the new cycle file is missing or unusable', () => {
    expect(main([p('existing.json'), p('absent.json'), p('out2.json')], NOW)).toBe(0);
    writeFileSync(p('bad.json'), 'not json');
    expect(main([p('existing.json'), p('bad.json'), p('out2.json')], NOW)).toBe(0);
    expect(existsSync(p('out2.json'))).toBe(false);
  });

  it('starts fresh when the existing file is corrupt', () => {
    writeFileSync(p('corrupt.json'), '{{{');
    expect(main([p('corrupt.json'), p('new.json'), p('out3.json')], NOW)).toBe(0);
    expect(JSON.parse(readFileSync(p('out3.json'), 'utf8')).cycles).toHaveLength(1);
  });

  it('returns a usage error without enough arguments', () => {
    expect(main(['only-one'], NOW)).toBe(2);
  });
});

describe('plain node entry (how the workflow runs it)', () => {
  const script = join(__dirname, 'roll-cycle-stats.mjs');

  it('prints usage and exits non-zero with no args', () => {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/usage: node scripts\/news\/roll-cycle-stats\.mjs/);
  });

  it('rolls a cycle end to end', () => {
    const dir = mkdtempSync(join(tmpdir(), 'roll-cycle-stats-e2e-'));
    const now = new Date().toISOString();
    writeFileSync(join(dir, 'new.json'), JSON.stringify({ at: now, ok: false, stats: {} }));
    const r = spawnSync(process.execPath, [script, join(dir, 'none.json'), join(dir, 'new.json'), join(dir, 'out.json')], {
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')).cycles[0].ok).toBe(false);
  });
});
