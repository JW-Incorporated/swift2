import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { ALLOWED, readRequest, run } from './start-build-desk.mjs';

function fileWith(content: string) {
  const f = join(mkdtempSync(join(tmpdir(), 'sbd-')), 'start-build-desk.json');
  writeFileSync(f, content);
  return f;
}
const ok = (reason = 'stuck') => JSON.stringify({ v: 1, workflow: 'routine-austin-build.yml', reason });

describe('start-build-desk', () => {
  it('allowlists only the build desk', () => {
    expect(ALLOWED).toEqual(['routine-austin-build.yml']);
  });

  it('dispatches the allowlisted workflow on main with fixed args', () => {
    const gh = vi.fn();
    expect(run({ file: fileWith(ok()), repo: 'o/r', gh, log: () => {} })).toBe(0);
    expect(gh).toHaveBeenCalledWith(['workflow', 'run', 'routine-austin-build.yml', '--ref', 'main', '--repo', 'o/r']);
  });

  it('refuses an unknown workflow and never dispatches it', () => {
    const gh = vi.fn();
    const f = fileWith(JSON.stringify({ v: 1, workflow: 'social-poster.yml', reason: 'x' }));
    expect(run({ file: f, gh, log: () => {} })).toBe(0);
    expect(gh).not.toHaveBeenCalled();
  });

  it('refuses a near-miss or path-shaped workflow name', () => {
    for (const workflow of ['routine-austin-build.yml ', '../routine-austin-build.yml', 'ROUTINE-AUSTIN-BUILD.YML', ['routine-austin-build.yml']]) {
      expect(readRequest(fileWith(JSON.stringify({ v: 1, workflow }))).workflow).toBeNull();
    }
  });

  it('is a no-op for a missing, garbled or wrong-version file', () => {
    const gh = vi.fn();
    expect(run({ file: join(tmpdir(), 'sbd-does-not-exist.json'), gh, log: () => {} })).toBe(0);
    expect(run({ file: fileWith('{not json'), gh, log: () => {} })).toBe(0);
    expect(run({ file: fileWith(JSON.stringify({ v: 2, workflow: 'routine-austin-build.yml' })), gh, log: () => {} })).toBe(0);
    expect(run({ file: fileWith('null'), gh, log: () => {} })).toBe(0);
    expect(gh).not.toHaveBeenCalled();
  });

  it('never puts the reason into a command or the log', () => {
    const gh = vi.fn();
    const log = vi.fn();
    const reason = '$(curl evil) ::set-output name=x::y';
    run({ file: fileWith(ok(reason)), repo: 'o/r', gh, log });
    expect(JSON.stringify(gh.mock.calls)).not.toContain('evil');
    expect(JSON.stringify(log.mock.calls)).not.toContain('evil');
  });

  it('fails loudly when a valid request cannot be dispatched', () => {
    const log = vi.fn();
    const gh = vi.fn(() => {
      throw new Error('HTTP 403\nsecond line');
    });
    expect(run({ file: fileWith(ok()), gh, log })).toBe(1);
    expect(log.mock.calls[0][0]).toMatch(/^::error::/);
  });
});
