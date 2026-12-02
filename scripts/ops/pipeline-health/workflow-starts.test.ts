import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { w1 } from './assertions.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { collectAll, startupFailures } from './collect.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const wf = (over: Record<string, unknown> = {}) => ({
  file: 'auto-merge-content.yml', failures: 12, events: ['pull_request_target'], firstAt: iso(5 * H), lastAt: iso(1 * H), lastStartedAt: iso(30 * H), ...over,
});

describe('W1 workflows start', () => {
  it('is green with no startup failures', () => {
    const r = w1({ capped: false, total: 0, workflows: [] }, NOW);
    expect(r).toMatchObject({ id: 'W1', stage: 'Workflows', level: 'green' });
  });
  it('is red for 2+ failures with no run started since the latest one, naming file, count, event and first age', () => {
    const r = w1({ capped: false, total: 12, workflows: [wf()] }, NOW);
    expect(r.level).toBe('red');
    expect(r.line).toBe('Workflows: 1 workflow cannot start: auto-merge-content.yml (12 startup failures in 24h, pull_request_target, first 5.0h ago)');
    expect(w1({ capped: false, total: 3, workflows: [wf({ failures: 3, lastStartedAt: null })] }, NOW).level).toBe('red');
  });
  it('is yellow when failures were followed by a run that started', () => {
    const r = w1({ capped: false, total: 12, workflows: [wf({ lastStartedAt: iso(0.5 * H) })] }, NOW);
    expect(r.level).toBe('yellow');
    expect(r.line).toContain('ran since');
  });
  it('is yellow, not red, for a single failure', () => {
    expect(w1({ capped: false, total: 1, workflows: [wf({ failures: 1, firstAt: iso(H), lastStartedAt: null })] }, NOW).level).toBe('yellow');
  });
  it('lists recovered workflows after the broken ones and flags a capped count as 500+', () => {
    const r = w1({ capped: true, total: 500, workflows: [wf({ file: 'b.yml', lastStartedAt: iso(0.1 * H) }), wf()] }, NOW);
    expect(r.level).toBe('red');
    expect(r.line).toMatch(/cannot start: auto-merge-content\.yml .*; also failed to start: b\.yml/);
    expect(r.line).toContain('500+ startup failures in 24h');
  });
  it('is unknown when the runs could not be read', () => {
    expect(w1(null, NOW)).toMatchObject({ level: 'unknown', line: 'Workflows: Workflow runs could not be read this run' });
    expect(w1(undefined, NOW).level).toBe('unknown');
    expect(w1({}, NOW).level).toBe('unknown');
  });
});

describe('startupFailures collector', () => {
  const run = (over: Record<string, unknown>) => ({ workflow_id: 7, path: '.github/workflows/a.yml', event: 'pull_request_target', conclusion: 'startup_failure', created_at: iso(H), ...over });
  const fake = (pages: unknown[][], recent: unknown[]) => {
    const calls: string[] = [];
    const gh = async (args: string[]) => {
      calls.push(args[1]);
      const body = args[1].includes('/actions/workflows/') ? { workflow_runs: recent } : { workflow_runs: pages[calls.filter((c) => c.includes('/actions/runs?')).length - 1] ?? [] };
      return { stdout: JSON.stringify(body) };
    };
    return { gh, calls };
  };
  it('filters by status and window, groups per workflow, and finds the newest started run', async () => {
    const { gh, calls } = fake([[run({ created_at: iso(3 * H) }), run({ created_at: iso(H), event: 'push' })]], [run({}), { event: 'push', conclusion: 'success', created_at: iso(10 * H) }]);
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(calls[0]).toBe('repos/o/r/actions/runs?status=startup_failure&created=%3E%3D2026-12-01T12:00:00Z&per_page=100&page=1');
    expect(calls[1]).toBe('repos/o/r/actions/workflows/7/runs?per_page=30');
    expect(out).toEqual({ capped: false, total: 2, workflows: [{ file: 'a.yml', failures: 2, events: ['pull_request_target', 'push'], firstAt: iso(3 * H), lastAt: iso(H), lastStartedAt: iso(10 * H) }] });
  });
  it('is red when only a different event started since: a later schedule run does not clear a dead pull_request_target', async () => {
    const fails = [run({ created_at: iso(3 * H) }), run({ created_at: iso(2 * H) })];
    const { gh } = fake([fails], [{ event: 'schedule', conclusion: 'success', created_at: iso(0.5 * H) }, ...fails, { event: 'pull_request_target', conclusion: 'success', created_at: iso(30 * H) }]);
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(out.workflows[0].lastStartedAt).toBe(iso(30 * H));
    expect(w1(out, NOW).level).toBe('red');
  });
  it('is yellow with ", ran since" when the failing event itself started again', async () => {
    const fails = [run({ created_at: iso(3 * H) }), run({ created_at: iso(2 * H) })];
    const { gh } = fake([fails], [{ event: 'pull_request_target', conclusion: 'success', created_at: iso(0.5 * H) }, ...fails]);
    const r = w1(await startupFailures(gh, 'o/r', NOW), NOW);
    expect(r.level).toBe('yellow');
    expect(r.line).toContain(', ran since');
  });
  it('pages while a page is full and stops at 5 pages, marking the result capped', async () => {
    const full = Array.from({ length: 100 }, () => run({}));
    const { gh, calls } = fake([full, full, full, full, full, full], []);
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(calls.filter((c) => c.includes('/actions/runs?'))).toHaveLength(5);
    expect(out.capped).toBe(true);
    expect(out.total).toBe(500);
    expect(out.workflows[0].lastStartedAt).toBeNull();
  });
  it('makes W1 unknown, not green, when the API call fails', async () => {
    const out = await collectAll({ workflowRuns: () => startupFailures(async () => { throw new Error('HTTP 403'); }, 'o/r', NOW) });
    expect(out.workflowRuns).toBeNull();
    expect(w1(out.workflowRuns, NOW).level).toBe('unknown');
    const bad = await collectAll({ workflowRuns: () => startupFailures(async () => ({ stdout: '{"message":"nope"}' }), 'o/r', NOW) });
    expect(w1(bad.workflowRuns, NOW).level).toBe('unknown');
  });
});
