import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs module
import { readUsage, runNote } from './ops-fix-run-note.mjs';

describe('runNote', () => {
  it('names the turn budget on error_max_turns', () => {
    const note = runNote({ numTurns: 121, maxTurns: 120, durationMs: 900000, diagnostic: { resultSubtype: 'error_max_turns' } }, 'failure');
    expect(note).toContain('hit its turn budget');
    expect(note).toContain('121 of 120 turns');
    expect(note).toContain('15.0 min');
  });
  it('treats turns over the cap as the budget even without a subtype', () => {
    expect(runNote({ numTurns: 90, maxTurns: 80 }, 'failure')).toContain('hit its turn budget');
  });
  it('reports a non-budget failure with its turn count', () => {
    const note = runNote({ numTurns: 12, maxTurns: 120, diagnostic: { resultSubtype: 'error_during_execution' } }, 'failure');
    expect(note).toContain('ended failure after 12 of 120 turns');
    expect(note).not.toContain('budget');
  });
  it('degrades when telemetry is missing', () => {
    expect(runNote(null, 'cancelled')).toContain('ended cancelled');
    expect(runNote({}, 'failure')).toContain('no turn telemetry');
  });
});

describe('readUsage', () => {
  it('returns null for a missing or malformed file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'opsfix-note-'));
    expect(readUsage(join(dir, 'absent.json'))).toBeNull();
    writeFileSync(join(dir, 'bad.json'), 'not json');
    expect(readUsage(join(dir, 'bad.json'))).toBeNull();
    writeFileSync(join(dir, 'ok.json'), '{"numTurns":5}');
    expect(readUsage(join(dir, 'ok.json'))).toEqual({ numTurns: 5 });
  });
});
