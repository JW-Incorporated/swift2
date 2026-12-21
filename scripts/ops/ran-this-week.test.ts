import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs module
import { decide, weekStart } from './ran-this-week.mjs';

const root = path.resolve(__dirname, '../..');
const MON_LATE = Date.parse('2026-12-21T15:00:00Z');
const run = (createdAt: string, event = 'workflow_dispatch', displayTitle = 'p (plan)', databaseId = 1) => ({ createdAt, event, displayTitle, databaseId });

describe('ran-this-week', () => {
  it('weeks start Monday 00:00 UTC, Sunday belongs to the week before', () => {
    expect(weekStart(MON_LATE)).toBe('2026-12-21T00:00:00.000Z');
    expect(weekStart(Date.parse('2026-12-27T23:59:00Z'))).toBe('2026-12-21T00:00:00.000Z');
  });
  it('holds a late cron start when the clock already ran it this week, never its own run', () => {
    const base = { event: 'schedule', now: MON_LATE, runId: 9, title: 'p (plan)' };
    expect(decide({ ...base, runs: [run('2026-12-21T10:02:00Z')] })).toBe(false);
    expect(decide({ ...base, runs: [run('2026-12-21T15:00:00Z', 'schedule', 'p (plan)', 9)] })).toBe(true);
  });
  it('lets the cron go when the last start was last week or a replan', () => {
    const base = { event: 'schedule', now: MON_LATE, runId: 9, title: 'p (plan)' };
    expect(decide({ ...base, runs: [run('2026-12-14T10:02:00Z')] })).toBe(true);
    expect(decide({ ...base, runs: [run('2026-12-21T10:02:00Z', 'workflow_dispatch', 'p (replan)')] })).toBe(true);
    expect(decide({ ...base, runs: [run('2026-12-21T10:02:00Z', 'workflow_run')] })).toBe(true);
  });
  it('never holds a dispatch', () => {
    expect(decide({ event: 'workflow_dispatch', now: MON_LATE, runId: 9, runs: [run('2026-12-21T10:02:00Z')] })).toBe(true);
  });
  it('is wired in front of the weekly plan and the Thursday loop', () => {
    const plan = readFileSync(path.join(root, '.github/workflows/routine-tree-weekly-plan.yml'), 'utf8');
    expect(plan).toContain("run-name: routine-tree-weekly-plan (${{ inputs.mode || 'plan' }})");
    expect(plan).toMatch(/prepare:\n {4}needs: once\n {4}if: needs\.once\.outputs\.go == 'true'/);
    const thu = readFileSync(path.join(root, '.github/workflows/routine-fable-thursday-learning.yml'), 'utf8');
    expect(thu).toMatch(/when:\n {4}needs: once\n {4}if: github\.ref == 'refs\/heads\/main' && needs\.once\.outputs\.go == 'true'/);
    for (const src of [plan, thu]) expect(src).toContain('node scripts/ops/ran-this-week.mjs');
  });
});
