import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
// @ts-expect-error — plain .mjs module, no type declarations
import { tidewatchProblems } from './tidewatch-check.mjs';

const now = Date.parse('2026-12-12T12:00:00Z');
const run = (hoursAgo: number, conclusion = 'success') => ({ createdAt: new Date(now - hoursAgo * 3_600_000).toISOString(), conclusion });

describe('tidewatch collector check', () => {
  it('is quiet on hourly sweeps, with one or two failures', () => {
    expect(tidewatchProblems([run(0.2, ''), run(1), run(2), run(3)], now)).toEqual([]);
    expect(tidewatchProblems([run(1, 'failure'), run(2), run(3, 'failure')], now)).toEqual([]);
  });
  it('alerts when nothing started, whether or not the last run passed', () => {
    expect(tidewatchProblems([run(2.1)], now)[0]).toMatch(/no collector run started/);
    expect(tidewatchProblems([], now)[0]).toMatch(/none on record/);
  });
  it('alerts when runs start on time but keep failing, even with successes between', () => {
    const runs = [run(0.5), run(1.5, 'failure'), run(2.5), run(3.5, 'timed_out'), run(4.5, 'failure')];
    expect(tidewatchProblems(runs, now)).toEqual(['3 collector runs failed in the last 6 hours']);
    expect(tidewatchProblems([run(0.5), run(7, 'failure'), run(8, 'failure'), run(9, 'failure')], now)).toEqual([]);
  });
  it('runs on every watchdog trigger and does not depend on a lane switch', () => {
    const wf = parse(readFileSync('.github/workflows/watchdog.yml', 'utf8'));
    type Step = { run?: string; if?: string; env?: Record<string, string> };
    const step = (Object.values(wf.jobs) as { steps: Step[] }[]).flatMap((j) => j.steps).find((s) => s.run?.includes('tidewatch-check.mjs'))!;
    expect(step.if).toBe('(!cancelled())');
    expect(step.env).not.toHaveProperty('LANE_SWITCHES');
  });
});
