// `main` CI must run on every merged commit. A shared `main` concurrency group
// silently drops queued runs when merges cluster (GitHub keeps one pending run
// per group), so `main` pushes are grouped per commit; PRs stay per-ref and
// cancel superseded runs. See the comment above `concurrency:` in ci.yml.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from './lib/generated-content.mjs';

const ci = parse(readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8'));

describe('ci.yml concurrency', () => {
  it('groups main pushes per commit so none is ever replaced while queued', () => {
    expect(ci.concurrency.group).toContain('github.sha');
    expect(ci.concurrency.group).not.toBe('ci-${{ github.ref }}');
  });

  it('only cancels in-progress runs for pull requests', () => {
    expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
  });
});

describe('ci.yml build-content lane', () => {
  it('lints supabase/ so lint-failing vault PRs cannot merge via the content path', () => {
    const steps: { run?: string }[] = ci.jobs['build-content'].steps;
    expect(steps.some((s) => s.run === 'npx eslint supabase')).toBe(true);
  });
});

describe('ci.yml dependency-downgrade guard', () => {
  it('judges a push against the main it replaced and a pull request against live main', () => {
    const steps: { name?: string; run?: string; env?: Record<string, string> }[] = ci.jobs['build-full'].steps;
    const guard = steps.find((s) => s.run?.includes('check:no-downgrade'));
    expect(guard?.env?.DOWNGRADE_BASE).toBe("${{ github.event_name == 'push' && github.event.before || 'main' }}");
    expect(guard?.run).toContain('git fetch --no-tags --depth=1 origin "$DOWNGRADE_BASE"');
  });
});

// The vitest suite left build-full on 2026-12-23 and runs beside it, in halves, on two clocks. That
// only holds as a gate while the required `build` job still waits for all of it.
describe('ci.yml test job', () => {
  const test = ci.jobs.test;
  const steps: { run?: string; if?: string }[] = test.steps;

  it('runs exactly when build-full does', () => {
    expect(test.if).toBe(ci.jobs['build-full'].if);
    expect(test.needs).toEqual(ci.jobs['build-full'].needs);
  });

  it('runs every part of the suite on the real clock and on the moved one, and lets no red part stop the others', () => {
    const { clock, shard }: { clock: string[]; shard: number[] } = test.strategy.matrix;
    expect(clock).toEqual(['real', 'moved']);
    expect(shard).toEqual(shard.map((_, i) => i + 1));
    expect(test.strategy['fail-fast']).toBe(false);
    const of = `--shard=\${{ matrix.shard }}/${shard.length}`;
    expect(steps.find((s) => s.if === "matrix.clock == 'real'")?.run).toBe(`npm run test -- ${of}`);
    expect(steps.find((s) => s.if === "matrix.clock == 'moved'")?.run).toBe(`node scripts/check-time-bombs.mjs -- ${of}`);
  });

  it('is the only place the suite runs, so it is not paid for twice', () => {
    const elsewhere: { run?: string }[] = ci.jobs['build-full'].steps;
    expect(elsewhere.some((s) => s.run === 'npm run test')).toBe(false);
  });
});

describe('ci.yml build gate', () => {
  const RESULTS = ['success', 'failure', 'cancelled', 'skipped'] as const;
  type Result = (typeof RESULTS)[number];
  const gate: string = ci.jobs.build.steps[0].run;
  /** What the gate is for, written without looking at its script. */
  const shouldPass = (full: Result, test: Result, content: Result) =>
    ![full, test, content].some((r) => r === 'failure' || r === 'cancelled') && // nothing went wrong
    (full === 'success' || content === 'success') && // one of the two paths ran
    (full !== 'success' || test === 'success'); // and the full path includes every test job

  it('waits for every job it judges, whatever happened to them', () => {
    expect(ci.jobs.build.needs).toEqual(['changes', 'build-full', 'test', 'build-content']);
    expect(ci.jobs.build.if).toBe('always()');
  });

  const hasBash = spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8', timeout: 20_000 }).stdout?.trim() === 'ok';
  it.skipIf(!hasBash)('passes only when a path ran and nothing in it failed: all 64 outcomes, run through the real script', () => {
    const combos = RESULTS.flatMap((full) => RESULTS.flatMap((test) => RESULTS.map((content) => ({ full, test, content }))));
    const script = combos
      .map(({ full, test, content }) => {
        const body = gate
          .replace('${{ needs.build-full.result }}', full)
          .replace('${{ needs.test.result }}', test)
          .replace('${{ needs.build-content.result }}', content);
        expect(body).not.toContain('${{');
        return `( ${body}\n) >/dev/null 2>&1; echo "${full} ${test} ${content} $?"`;
      })
      .join('\n');
    // On stdin: 64 copies of the script are too long for one argument on Windows.
    const { stdout } = spawnSync('bash', ['-s'], { input: script, encoding: 'utf8', timeout: 60_000 });
    const passed = stdout.trim().split('\n').map((line) => line.trim().split(' '));
    expect(passed).toHaveLength(64);
    const wrong = passed
      .filter(([full, test, content, status]) => (status === '0') !== shouldPass(full as Result, test as Result, content as Result))
      .map(([full, test, content, status]) => `build-full ${full}, test ${test}, build-content ${content}: exit ${status}`);
    expect(wrong).toEqual([]);
    expect(passed.filter(([, , , status]) => status === '0').map((row) => row.slice(0, 3).join(' ')).sort()).toEqual(
      ['skipped skipped success', 'skipped success success', 'success success skipped', 'success success success'].sort(),
    );
  });
});
