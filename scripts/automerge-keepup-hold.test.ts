// The same-file hold of auto-merge-keepup.yml (2026-12-22): which PR waits a pass, for whom, and
// the two rules that keep anything from waiting forever. The candidate rules are in automerge-keepup.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { OVERLAP_HOLD_MINUTES, buildFailed, formatHeld, holdDecision, overlapHold, parseHeld, parseLive } from './automerge-keepup.mjs';

describe('overlapHold (two PRs that change one file are never re-checked at once)', () => {
  const live = parseLive('7981\t.github/workflows/routine-tree-weekly-plan.yml\n7981\tscripts/ops/clock-table.json\n');

  it('reads the workflow\'s "number<tab>path" lines, paths with spaces included', () => {
    expect(live).toEqual([
      { number: 7981, path: '.github/workflows/routine-tree-weekly-plan.yml' },
      { number: 7981, path: 'scripts/ops/clock-table.json' },
    ]);
    expect(parseLive('5\tdocs/a b.md\n\n')).toEqual([{ number: 5, path: 'docs/a b.md' }]);
    expect(parseLive('')).toEqual([]);
  });

  it('holds the younger PR of the 2026-12-22 pair: both changed routine-tree-weekly-plan.yml', () => {
    expect(overlapHold(['.github/workflows/routine-tree-weekly-plan.yml', ''], live)).toEqual({
      number: 7981,
      path: '.github/workflows/routine-tree-weekly-plan.yml',
    });
  });

  it('lets a PR through that shares no file, and one with nothing live before it', () => {
    expect(overlapHold(['docs/decisions.md'], live)).toBeNull();
    expect(overlapHold(['.github/workflows/routine-tree-weekly-plan.yml'], [])).toBeNull();
    expect(overlapHold([], live)).toBeNull();
  });

  it('keeps the hold longer than a CI run and shorter than an afternoon', () => {
    expect(OVERLAP_HOLD_MINUTES).toBeGreaterThanOrEqual(30);
    expect(OVERLAP_HOLD_MINUTES).toBeLessThanOrEqual(90);
  });
});

describe('buildFailed (a PR that is red on its own account holds nobody)', () => {
  const build = (conclusion: string | null, started_at = '2026-12-22T02:00:00Z') => ({ name: 'build', conclusion, started_at });
  it('is true only when the newest build check failed', () => {
    expect(buildFailed([build('failure')])).toBe(true);
    expect(buildFailed([build('timed_out')])).toBe(true);
    expect(buildFailed([build('failure', '2026-12-22T01:00:00Z'), build('success', '2026-12-22T02:00:00Z')])).toBe(false);
    expect(buildFailed([build('success', '2026-12-22T01:00:00Z'), build('failure', '2026-12-22T02:00:00Z')])).toBe(true);
  });
  it('is false for a build that runs, passed, was cancelled, or is not there', () => {
    for (const conclusion of [null, 'success', 'cancelled', 'skipped']) expect(buildFailed([build(conclusion)])).toBe(false);
    expect(buildFailed([])).toBe(false);
    expect(buildFailed(undefined)).toBe(false);
    expect(buildFailed([{ name: 'parity-gate', conclusion: 'failure', started_at: '2026-12-22T02:00:00Z' }])).toBe(false);
  });
});

describe('holdDecision (a PR waits one pass, at most once in 45 minutes)', () => {
  const live = [{ number: 1, path: 'MAP.md' }];
  const T = 1_800_000_000;
  it('holds once, remembers it, and lets the PR through for the next 45 minutes', () => {
    const first = holdDecision({ pr: 2, files: ['MAP.md'], live, held: {}, nowSeconds: T, behindMinutes: 3 });
    expect(first).toEqual({ hold: { number: 1, path: 'MAP.md' }, held: { 2: T } });
    expect(holdDecision({ pr: 2, files: ['MAP.md'], live, held: first.held, nowSeconds: T + 15 * 60, behindMinutes: 18 }).hold).toBeNull();
    expect(holdDecision({ pr: 2, files: ['MAP.md'], live, held: first.held, nowSeconds: T + 44 * 60, behindMinutes: 1 }).hold).toBeNull();
    const later = holdDecision({ pr: 2, files: ['MAP.md'], live, held: first.held, nowSeconds: T + 45 * 60, behindMinutes: 1 });
    expect(later.hold).toEqual({ number: 1, path: 'MAP.md' });
    expect(later.held).toEqual({ 2: T + 45 * 60 });
  });
  it('never holds a PR that has been behind main for 45 minutes, even with no memory', () => {
    expect(holdDecision({ pr: 2, files: ['MAP.md'], live, held: {}, nowSeconds: T, behindMinutes: 44 }).hold).not.toBeNull();
    expect(holdDecision({ pr: 2, files: ['MAP.md'], live, held: {}, nowSeconds: T, behindMinutes: 45 }).hold).toBeNull();
  });
  it('does not use up the one hold when nothing is shared, and forgets old entries', () => {
    expect(holdDecision({ pr: 2, files: ['docs/x.md'], live, held: { 3: T - 46 * 60, 4: T - 60 }, nowSeconds: T })).toEqual({ hold: null, held: { 4: T - 60 } });
  });
  it('writes the memory as "number<tab>seconds" lines and reads them back', () => {
    expect(parseHeld(formatHeld({ 7: T, 12: T + 1 }))).toEqual({ 7: T, 12: T + 1 });
    expect(parseHeld('')).toEqual({});
    expect(parseHeld('junk\n7\tx\n8\t5\n')).toEqual({ 8: 5 });
  });
});

// The pass of auto-merge-keepup.yml, with the same two functions deciding. Review of 2026-12-22:
// the first version let one red PR hold every PR that shared MAP.md or the decision log, forever.
describe('a pass of keep-up, over hours', () => {
  type Build = 'failure' | 'success' | 'pending';
  type Pr = { number: number; files: string[]; headAt: number; build: Build; behindSince: number | null; nextBuild: Build };
  const TICK = 15 * 60;
  const checks = (build: Build) => [{ name: 'build', conclusion: build === 'pending' ? null : build, started_at: '2026-12-22T02:00:00Z' }];

  function pass(prs: Pr[], now: number, held: Record<string, number>) {
    const live: { number: number; path: string }[] = [];
    const events: string[] = [];
    const markLive = (pr: Pr, build: Build) => { if (!buildFailed(checks(build))) live.push(...pr.files.map((file) => ({ number: pr.number, path: file }))); };
    for (const pr of prs) {
      if (pr.behindSince === null) {
        if ((now - pr.headAt) / 60 < OVERLAP_HOLD_MINUTES) markLive(pr, pr.build);
        continue;
      }
      const decision = holdDecision({ pr: pr.number, files: pr.files, live, held, nowSeconds: now, behindMinutes: Math.floor((now - pr.behindSince) / 60) });
      held = decision.held;
      if (decision.hold) {
        events.push(`held #${pr.number}`);
        continue;
      }
      const oldBuild = pr.build;
      Object.assign(pr, { headAt: now, build: 'pending', behindSince: null });
      events.push(`refreshed #${pr.number}`);
      markLive(pr, oldBuild);
    }
    return { events, held };
  }

  /** Runs `passes` passes 15 minutes apart; main moves 5 minutes before each one, and every build ends between passes. */
  function run(prs: Pr[], passes: number, { memory = true } = {}) {
    const log: string[][] = [];
    let held: Record<string, number> = {};
    for (let i = 0; i < passes; i += 1) {
      const now = 1_800_000_000 + i * TICK;
      for (const pr of prs) {
        if (pr.build === 'pending' && i > 0) pr.build = pr.nextBuild;
        pr.behindSince ??= now - 5 * 60;
      }
      const result = pass(prs, now, memory ? held : {});
      held = result.held;
      log.push(result.events);
    }
    return log;
  }
  const count = (log: string[][], event: string) => log.flat().filter((e) => e === event).length;
  const red = (): Pr => ({ number: 1, files: ['MAP.md', 'docs/decisions.md', 'scripts/a.mjs'], headAt: 0, build: 'pending', behindSince: null, nextBuild: 'failure' });
  const docs = (): Pr => ({ number: 2, files: ['MAP.md', 'docs/decisions.md', 'scripts/b.mjs'], headAt: 0, build: 'success', behindSince: null, nextBuild: 'success' });

  it('a red PR A that is refreshed on every pass holds a docs-overlapping PR B once at most', () => {
    const log = run([red(), docs()], 12);
    expect(count(log, 'refreshed #1')).toBe(12);
    expect(count(log, 'held #2')).toBeLessThanOrEqual(1);
    expect(count(log, 'refreshed #2')).toBeGreaterThanOrEqual(11);
    // After the first pass A's build is known to be red, so B is not held at all.
    expect(log.slice(1).flat()).not.toContain('held #2');
  });

  it('the same without the memory file (cache lost on every pass): the failed build alone ends the hold', () => {
    const log = run([red(), docs()], 12, { memory: false });
    expect(count(log, 'held #2')).toBeLessThanOrEqual(1);
  });

  it('a PR whose build never ends holds B once in 45 minutes, never twice in a row', () => {
    const log = run([{ ...red(), nextBuild: 'pending' }, docs()], 12);
    const holds = log.map((events) => events.includes('held #2'));
    expect(holds.filter(Boolean).length).toBe(4);
    for (let i = 0; i < holds.length; i += 1) expect(holds.slice(i, i + 3).filter(Boolean).length).toBeLessThanOrEqual(1);
  });

  it('and with no memory at all, B still gets through once it has been behind for 45 minutes', () => {
    const log = run([{ ...red(), nextBuild: 'pending' }, docs()], 12, { memory: false });
    const firstRefresh = log.findIndex((events) => events.includes('refreshed #2'));
    expect(firstRefresh).toBeGreaterThan(0);
    expect(firstRefresh).toBeLessThanOrEqual(3);
  });

  it('still holds the pair of 2026-12-22: two green PRs, one file, one pass', () => {
    const a: Pr = { number: 7981, files: ['.github/workflows/routine-tree-weekly-plan.yml'], headAt: 0, build: 'success', behindSince: null, nextBuild: 'success' };
    const b: Pr = { number: 7982, files: ['.github/workflows/routine-tree-weekly-plan.yml'], headAt: 0, build: 'success', behindSince: null, nextBuild: 'success' };
    expect(run([a, b], 1)[0]).toEqual(['refreshed #7981', 'held #7982']);
  });
});

describe('auto-merge-keepup.yml runs the hold as tested', () => {
  const root = path.join(__dirname, '..');
  const wf = parse(readFileSync(path.join(root, '.github/workflows/auto-merge-keepup.yml'), 'utf8'));
  const steps: { id?: string; name?: string; uses?: string; run?: string; if?: string; with?: Record<string, string> }[] = wf.jobs.keepup.steps;
  const at = (name: string) => steps.findIndex((step) => step.name === name);
  const refresh = steps[at('Refresh each candidate branch against main')].run as string;

  it('reads the memory before the pass and saves it after one that held somebody', () => {
    const restore = steps[at('Read who was held on earlier passes')];
    const save = steps[at('Remember who was held')];
    expect(restore.uses).toMatch(/^actions\/cache\/restore@/);
    expect(save.uses).toMatch(/^actions\/cache\/save@/);
    expect(at('Read who was held on earlier passes')).toBeLessThan(at('Refresh each candidate branch against main'));
    expect(at('Remember who was held')).toBeGreaterThan(at('Refresh each candidate branch against main'));
    expect(restore.with).toEqual({ path: '${{ runner.temp }}/keepup-held.tsv', key: 'keepup-held-${{ github.run_id }}', 'restore-keys': 'keepup-held-' });
    expect(save.with).toEqual({ path: restore.with?.path, key: restore.with?.key });
    expect(save.if).toContain("steps.refresh.outputs.held != '0'");
    expect(refresh).toContain('echo "held=${HELD}" >> "$GITHUB_OUTPUT"');
  });

  it('asks holdDecision with the memory, the time and how long the PR has been behind', () => {
    expect(refresh).toMatch(/node "\$KEEPUP" --overlap --pr "\$NUM" --files \/tmp\/keepup-files\.txt --live "\$LIVE" \\\n\s+--held "\$HELD_FILE" --now "\$NOW" --behind-minutes "\$BEHIND_MIN"/);
    // Only a PR that is about to be refreshed is held: the question comes after the "nothing to do" exit.
    expect(refresh.indexOf('--overlap')).toBeGreaterThan(refresh.indexOf('git merge-base --is-ancestor'));
    expect(refresh.indexOf('--overlap')).toBeLessThan(refresh.indexOf('git checkout -B'));
  });

  it('counts a PR as about to land only through mark_live, which leaves out a failed build', () => {
    expect(refresh.split('>> "$LIVE"').length - 1).toBe(1);
    expect(refresh).toMatch(/mark_live\(\) \{\n\s+if build_failed "\$2"; then/);
    expect(refresh.split('mark_live "$NUM" "$OLD_HEAD"').length - 1).toBe(2);
    expect(refresh).toContain('commits/$1/check-runs?check_name=build');
  });

  it('runs its decisions from a copy taken on main, never from the tree of a PR', () => {
    const nodeCalls = refresh.split('\n').filter((line) => /\bnode\b/.test(line) && !line.trim().startsWith('#'));
    expect(nodeCalls.length).toBeGreaterThanOrEqual(3);
    for (const line of nodeCalls) expect(line).toContain('node "$KEEPUP"');
    expect(refresh.indexOf('cp scripts/automerge-keepup.mjs scripts/automerge-branch-author-gate.mjs "$TOOLS/"')).toBeLessThan(refresh.indexOf('while IFS='));
    // The copy is complete: the script loads these two files and they load nothing else of ours.
    const relative = (file: string) => [...readFileSync(path.join(root, file), 'utf8').matchAll(/^import .* from '(\.[^']+)';$/gm)].map((m) => m[1]);
    expect(relative('scripts/automerge-keepup.mjs').sort()).toEqual(['./automerge-branch-author-gate.mjs', './lib/cli.mjs']);
    expect(relative('scripts/automerge-branch-author-gate.mjs')).toEqual([]);
    expect(relative('scripts/lib/cli.mjs')).toEqual([]);
  });
});
