import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../lib/generated-content.mjs';
import { decide, guard } from './run-guard.mjs';
import { isNoop, loadRuns } from './run-history.mjs';

const NOW = Date.parse('2026-12-13T08:10:00Z');
const row = (createdAt: string, conclusion = 'success', extra = {}) => ({
  id: 1,
  createdAt,
  event: 'workflow_dispatch',
  conclusion,
  url: '',
  noop: false,
  ...extra,
});
const start = (event: string, actor: string, runs: object[], now = NOW) =>
  decide({ event, actor, runId: 99, runs, now } as Parameters<typeof decide>[0]).run;
const CLOCK = 'github-actions[bot]';

describe('decide', () => {
  it('skips the late cron when the clock already did the day, even past midnight', () => {
    expect(start('schedule', 'owner', [row('2026-12-12T16:10:00Z')])).toBe(false);
    expect(start('schedule', 'owner', [row('2026-12-13T08:00:00Z', '')])).toBe(false);
  });

  it('lets the cron run when the clock missed the day or its run failed', () => {
    expect(start('schedule', 'owner', [])).toBe(true);
    expect(start('schedule', 'owner', [row('2026-12-11T16:10:00Z')])).toBe(true);
    expect(start('schedule', 'owner', [row('2026-12-12T16:10:00Z', 'failure')])).toBe(true);
  });

  it('never counts a no-op run, or itself, as work done', () => {
    expect(start('schedule', 'owner', [row('2026-12-13T02:00:00Z', 'success', { noop: true })])).toBe(true);
    expect(start('schedule', 'owner', [row('2026-12-13T08:10:00Z', '', { id: 99 })])).toBe(true);
  });

  it('gives the clock one run per UTC day', () => {
    const clockTime = Date.parse('2026-12-13T16:08:00Z');
    expect(start('workflow_dispatch', CLOCK, [row('2026-12-12T22:00:00Z')], clockTime)).toBe(true);
    expect(start('workflow_dispatch', CLOCK, [row('2026-12-13T08:10:00Z')], clockTime)).toBe(false);
  });

  it('always runs for a person', () => {
    expect(start('workflow_dispatch', 'owner', [row('2026-12-13T08:00:00Z')])).toBe(true);
  });
});

describe('guard when the run history is unreadable', () => {
  const load = vi.fn(async () => {
    throw new Error('HTTP 502');
  });
  const env = (EVENT_NAME: string) => ({ EVENT_NAME, ACTOR: CLOCK, RUN_ID: '99' });
  it('fails the backup cron, runs the clock dispatch', async () => {
    await expect(guard({ env: env('schedule'), load, log: () => {} })).rejects.toThrow('502');
    expect((await guard({ env: env('workflow_dispatch'), load, log: () => {} })).run).toBe(true);
  });
});

describe('run history', () => {
  it('marks a green run with a skipped publish job as a no-op', async () => {
    const jobs = [{ name: 'guard', conclusion: 'success' }, { name: 'publish', conclusion: 'skipped' }];
    const gh = async (args: string[]) => ({
      stdout: JSON.stringify(
        args[1] === 'list'
          ? [{ databaseId: 5, conclusion: 'success', createdAt: '2026-12-13T08:00:00Z', event: 'schedule', url: 'u' }]
          : { jobs },
      ),
    });
    expect((await loadRuns({ gh } as unknown as Parameters<typeof loadRuns>[0]))[0]).toMatchObject({ id: 5, noop: true });
    expect(isNoop({ conclusion: 'failure' }, jobs)).toBe(false);
  });
});

describe('routine-vault-run.yml', () => {
  const src = readFileSync(join(ROOT, '.github', 'workflows', 'routine-vault-run.yml'), 'utf8');
  const wf = parse(src) as { jobs: Record<string, { needs?: string[] | string; if?: string; with?: Record<string, unknown> }> };
  it('gates every working job on the guard and accepts the clock as a starter', () => {
    for (const name of ['judgment', 'craft', 'publish']) {
      expect([wf.jobs[name]?.needs].flat()).toContain('guard');
      expect(wf.jobs[name]?.if).toContain("needs.guard.outputs.run == 'true'");
    }
    expect(wf.jobs.judgment?.with?.allowed_bots).toBe('github-actions');
    expect(wf.jobs.craft?.with?.allowed_bots).toBe('github-actions');
  });
  it('keeps the cron, and one run at a time', () => {
    expect(src).toContain('cron: "7 16 * * *"');
    expect(src).toMatch(/group: routine-vault-run\n {2}cancel-in-progress: false/);
  });
});
