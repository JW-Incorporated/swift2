import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { w1 } from './assertions.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { collectAll, startupFailures } from './collect.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const wf = (over: Record<string, unknown> = {}) => {
  const b = { id: 1, file: 'auto-merge-content.yml', failures: 12, firstAt: iso(74.4 * H), lastAt: iso(2 * H), lastStartedAt: iso(80 * H) as string | null, startUnknown: false, ...over };
  const { lastStartedAt, ...rest } = b;
  return { ...rest, events: over.events ?? [{ event: 'pull_request_target', failures: b.failures, firstAt: b.firstAt, lastAt: b.lastAt, lastStartedAt }] };
};
const ev = (event: string, failures: number, firstH: number, lastH: number, startedH: number | null) => ({
  event, failures, firstAt: iso(firstH * H), lastAt: iso(lastH * H), lastStartedAt: startedH === null ? null : iso(startedH * H),
});
const one = (over: Record<string, unknown> = {}) => w1({ capped: false, total: 1, workflows: [wf(over)] }, NOW);

describe('W1 workflows start', () => {
  it('is green with no startup failures', () => {
    expect(w1({ capped: false, total: 0, workflows: [] }, NOW)).toMatchObject({ id: 'W1', stage: 'Workflows', level: 'green' });
  });
  it('is red for 2+ failures with nothing started since, naming file, count, event and both ages', () => {
    const r = one();
    expect(r.level).toBe('red');
    expect(r.line).toBe('Workflows: 1 workflow cannot start: auto-merge-content.yml (12 startup failures in 7d, pull_request_target, first 3.1d ago, latest 2.0h ago)');
  });
  it('is red for a once-a-day workflow with failures on two different days and nothing started', () => {
    expect(one({ file: 'social-draft-judge.yml', failures: 2, firstAt: iso(30 * H), lastAt: iso(6 * H), lastStartedAt: null }).level).toBe('red');
  });
  it('stays red after 3 quiet days following 5 failures', () => {
    expect(one({ failures: 5, firstAt: iso(80 * H), lastAt: iso(72 * H), lastStartedAt: iso(100 * H) }).level).toBe('red');
  });
  it('is yellow for a single failure with nothing started since', () => {
    expect(one({ failures: 1, firstAt: iso(H), lastAt: iso(H), lastStartedAt: null }).level).toBe('yellow');
  });
  it('is yellow when it recovered and the latest failure is under 24h old', () => {
    const r = one({ lastAt: iso(3 * H), lastStartedAt: iso(2 * H) });
    expect(r.level).toBe('yellow');
    expect(r.line).toContain(', ran since');
  });
  it('drops a workflow that recovered and whose latest failure is over 24h old', () => {
    const r = one({ lastAt: iso(30 * H), lastStartedAt: iso(29 * H) });
    expect(r.level).toBe('green');
    expect(r.line).not.toContain('auto-merge-content');
  });
  it('lists the yellow ones after the broken ones and flags a capped count as 500+', () => {
    const r = w1({ capped: true, total: 500, workflows: [wf({ file: 'b.yml', lastStartedAt: iso(0.1 * H) }), wf()] }, NOW);
    expect(r.level).toBe('red');
    expect(r.line).toMatch(/cannot start: auto-merge-content\.yml .*; also failed to start: b\.yml/);
    expect(r.line).toContain('500+ startup failures in 7d');
  });
  it('is red when one event is still broken even though another event recovered, naming only the broken event', () => {
    const r = one({ file: 'x.yml', failures: 3, firstAt: iso(10 * H), lastAt: iso(2 * H), events: [ev('pull_request', 2, 10, 5, null), ev('push', 1, 2, 2, 1)] });
    expect(r.level).toBe('red');
    expect(r.line).toContain('x.yml (3 startup failures in 7d, pull_request, first');
    expect(r.line).not.toContain('push');
  });
  it('is yellow when every failing event started again and the latest failure is under 24h old', () => {
    const r = one({ failures: 3, firstAt: iso(10 * H), lastAt: iso(2 * H), events: [ev('pull_request', 2, 10, 5, 4), ev('push', 1, 2, 2, 1)] });
    expect(r.level).toBe('yellow');
    expect(r.line).toContain('pull_request/push');
    expect(r.line).toContain(', ran since');
  });
  it('drops a workflow whose every failing event started again more than 24h ago', () => {
    expect(one({ failures: 3, firstAt: iso(40 * H), lastAt: iso(30 * H), events: [ev('pull_request', 2, 40, 35, 34), ev('push', 1, 30, 30, 29)] }).level).toBe('green');
  });
  it('is yellow, never green, when the list was capped and nothing listed is red or yellow', () => {
    const recovered = wf({ lastAt: iso(30 * H), lastStartedAt: iso(29 * H) });
    for (const flags of [{ capped: true }, { lookupsCapped: true }]) {
      const r = w1({ total: 500, workflows: [recovered], ...flags }, NOW);
      expect(r.level).toBe('yellow');
      expect(r.line).toContain('cut at the cap, so this check is partial');
    }
  });
  it('falls back to the workflow id when the file name is empty', () => {
    expect(one({ file: '', id: 4242 }).line).toContain('cannot start: workflow 4242 (');
  });
  it('is unknown when the runs could not be read', () => {
    expect(w1(null, NOW)).toMatchObject({ level: 'unknown', line: 'Workflows: Workflow runs could not be read this run' });
    expect(w1(undefined, NOW).level).toBe('unknown');
    expect(w1({}, NOW).level).toBe('unknown');
  });
});

describe('startupFailures collector', () => {
  const run = (over: Record<string, unknown>) => ({ workflow_id: 7, path: '.github/workflows/a.yml', event: 'pull_request_target', conclusion: 'startup_failure', created_at: iso(H), ...over });
  type Recent = (id: string, event: string) => unknown[];
  const fake = (pages: unknown[][], recent: Recent) => {
    const calls: string[] = [];
    const gh = async (args: string[]) => {
      calls.push(args[1]);
      const m = /\/actions\/workflows\/(\d+)\/runs\?event=([a-z_]+)/.exec(args[1]);
      const body = m ? { workflow_runs: recent(m[1], m[2]) } : { workflow_runs: pages[calls.filter((c) => c.includes('/actions/runs?')).length - 1] ?? [] };
      return { stdout: JSON.stringify(body) };
    };
    return { gh, calls };
  };
  it('filters by status and the 7-day window, groups per workflow, and looks up starts per failing event', async () => {
    const { gh, calls } = fake([[run({ created_at: iso(3 * H) }), run({ created_at: iso(H), event: 'push' })]], (_id, event) => (event === 'push' ? [{ event: 'push', conclusion: 'success', created_at: iso(10 * H) }] : []));
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(calls[0]).toBe('repos/o/r/actions/runs?status=startup_failure&created=%3E%3D2026-11-25T12:00:00Z&per_page=100&page=1');
    expect(calls.slice(1)).toEqual(['repos/o/r/actions/workflows/7/runs?event=pull_request_target&per_page=30', 'repos/o/r/actions/workflows/7/runs?event=push&per_page=30']);
    expect(out).toEqual({ capped: false, lookupsCapped: false, total: 2, workflows: [{
      id: 7, file: 'a.yml', failures: 2, firstAt: iso(3 * H), lastAt: iso(H), startUnknown: false, events: [
        { event: 'pull_request_target', failures: 1, firstAt: iso(3 * H), lastAt: iso(3 * H), lastStartedAt: null },
        { event: 'push', failures: 1, firstAt: iso(H), lastAt: iso(H), lastStartedAt: iso(10 * H) },
      ],
    }] });
    expect(w1(out, NOW).level).toBe('red');
  });
  it('is red when only a different event started since: a later schedule run does not clear a dead pull_request_target', async () => {
    const fails = [run({ created_at: iso(3 * H) }), run({ created_at: iso(2 * H) })];
    const all = [{ event: 'schedule', conclusion: 'success', created_at: iso(0.5 * H) }, ...fails, { event: 'pull_request_target', conclusion: 'success', created_at: iso(30 * H) }];
    const { gh } = fake([fails], (_id, event) => all.filter((r) => r.event === event));
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(out.workflows[0].events[0].lastStartedAt).toBe(iso(30 * H));
    expect(w1(out, NOW).level).toBe('red');
  });
  it('is yellow with ", ran since" when the failing event itself started again', async () => {
    const fails = [run({ created_at: iso(3 * H) }), run({ created_at: iso(2 * H) })];
    const { gh } = fake([fails], () => [{ event: 'pull_request_target', conclusion: 'success', created_at: iso(0.5 * H) }, ...fails]);
    const r = w1(await startupFailures(gh, 'o/r', NOW), NOW);
    expect(r.level).toBe('yellow');
    expect(r.line).toContain(', ran since');
  });
  it('pages while a page is full and stops at 5 pages, marking the result capped', async () => {
    const full = Array.from({ length: 100 }, () => run({}));
    const { gh, calls } = fake([full, full, full, full, full, full], () => []);
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(calls.filter((c) => c.includes('/actions/runs?'))).toHaveLength(5);
    expect(out.capped).toBe(true);
    expect(out.total).toBe(500);
    expect(out.workflows[0].events[0].lastStartedAt).toBeNull();
  });
  it('handles a failed start lookup for that workflow only: broken at 2+ failures, yellow at 1, others unaffected', async () => {
    const rows = [run({ workflow_id: 1, path: '.github/workflows/x.yml' }), run({ workflow_id: 1, path: '.github/workflows/x.yml' }), run({ workflow_id: 2, path: '.github/workflows/y.yml' }), run({ workflow_id: 3, path: '.github/workflows/z.yml', created_at: iso(3 * H) })];
    const gh = async (args: string[]) => {
      if (/workflows\/[12]\/runs/.test(args[1])) throw new Error('HTTP 502');
      if (/workflows\/3\/runs/.test(args[1])) return { stdout: JSON.stringify({ workflow_runs: [{ event: 'pull_request_target', conclusion: 'success', created_at: iso(H) }] }) };
      return { stdout: JSON.stringify({ workflow_runs: rows }) };
    };
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(out.workflows.map((w: { file: string; startUnknown: boolean }) => [w.file, w.startUnknown])).toEqual([['x.yml', true], ['y.yml', true], ['z.yml', false]]);
    const r = w1(out, NOW);
    expect(r.level).toBe('red');
    expect(r.line).toMatch(/cannot start: x\.yml \([^)]*start check unavailable\); also failed to start: y\.yml \([^)]*start check unavailable\); z\.yml \([^)]*ran since\)/);
  });
  it('looks up starts for at most 20 workflows, most failures first, and marks the rest', async () => {
    const rows = Array.from({ length: 22 }, (_, i) => Array.from({ length: i === 21 ? 3 : 1 }, () => run({ workflow_id: i + 1, path: `.github/workflows/w${i + 1}.yml` }))).flat();
    const { gh, calls } = fake([rows], () => []);
    const out = await startupFailures(gh, 'o/r', NOW);
    expect(calls.filter((c) => c.includes('/actions/workflows/'))).toHaveLength(20);
    expect(out.lookupsCapped).toBe(true);
    expect(out.workflows[0]).toMatchObject({ file: 'w22.yml', startUnknown: false });
    expect(out.workflows.filter((w: { startUnknown: boolean }) => w.startUnknown)).toHaveLength(2);
    expect(w1(out, NOW).line).toContain('start checked for the 20 workflows with most failures only');
  });
  it('makes W1 unknown, not green, when the runs list fails or has no workflow_runs', async () => {
    const out = await collectAll({ workflowRuns: () => startupFailures(async () => { throw new Error('HTTP 403'); }, 'o/r', NOW) });
    expect(out.workflowRuns).toBeNull();
    expect(w1(out.workflowRuns, NOW).level).toBe('unknown');
    const bad = await collectAll({ workflowRuns: () => startupFailures(async () => ({ stdout: '{"message":"nope"}' }), 'o/r', NOW) });
    expect(w1(bad.workflowRuns, NOW).level).toBe('unknown');
  });
});
