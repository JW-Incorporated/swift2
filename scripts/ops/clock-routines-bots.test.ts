// A run that another workflow starts on GITHUB_TOKEN (the home clock, a retry, a poll) has the actor
// github-actions[bot], and claude-code-action refuses such a run unless allowed_bots names the bot.
// The weekly plan died this way on 2026-12-21 (run 50866172062), the chat routines on 2026-09-13.
//
// The first version of this test looked at home-clock rows only. That left every other way to start
// a routine open (a watchdog retry, a poll, a row added later), and every routine that was not on
// the clock yet. So the rule is now about the action, not the starter: EVERY job that runs
// claude-code-action allows the bot, and the action is used in one place only.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = path.join(__dirname, '../..');
const dir = path.join(root, '.github/workflows');
const TEMPLATE = 'routine-template.yml';
type Job = { uses?: string; with?: { allowed_bots?: string }; steps?: { uses?: string; with?: Record<string, string> }[] };
const workflows = readdirSync(dir)
  .filter((f) => /\.ya?ml$/.test(f))
  .map((file) => ({ file, wf: parse(readFileSync(path.join(dir, file), 'utf8')) as { on: Record<string, unknown> | string; jobs?: Record<string, Job> } }));
const routineJobs = workflows.flatMap(({ file, wf }) =>
  Object.entries(wf.jobs ?? {})
    .filter(([, job]) => String(job?.uses ?? '').endsWith(TEMPLATE))
    .map(([name, job]) => ({ file, name, job, on: typeof wf.on === 'string' ? [wf.on] : Object.keys(wf.on ?? {}) })),
);

describe('every claude-code-action run can be started by the bot', () => {
  it('finds the routines', () => {
    expect(routineJobs.length).toBeGreaterThan(25);
  });

  it('every job that calls routine-template.yml sets allowed_bots: github-actions', () => {
    expect(routineJobs.filter(({ job }) => job.with?.allowed_bots !== 'github-actions').map(({ file, name }) => `${file} job ${name}`)).toEqual([]);
  });

  it('routines start only from a clock or a dispatch, so "the bot" is always one of our own workflows', () => {
    // A routine that also starts from a comment or a pull request would let that event's bot actor in:
    // that is a different decision, to be made on purpose, not inherited from this rule.
    expect(routineJobs.filter(({ on }) => on.some((event) => !['schedule', 'workflow_dispatch'].includes(event))).map(({ file }) => file)).toEqual([]);
  });

  it('the template hands allowed_bots to the action', () => {
    const template = workflows.find(({ file }) => file === TEMPLATE)!.wf;
    const steps = Object.values(template.jobs ?? {}).flatMap((job) => job.steps ?? []).filter((step) => String(step.uses ?? '').startsWith('anthropics/claude-code-action@'));
    expect(steps).toHaveLength(1);
    expect(steps[0].with?.allowed_bots).toBe('${{ inputs.allowed_bots }}');
  });

  it('nothing else runs the action directly (a new direct use must decide about bots here)', () => {
    const direct = workflows.filter(({ wf }) => Object.values(wf.jobs ?? {}).some((job) => (job.steps ?? []).some((step) => String(step.uses ?? '').startsWith('anthropics/claude-code-action@')))).map(({ file }) => file);
    // claude-auth-probe.yml: a manual one-line sign-in check, started by a person only.
    expect(direct.sort()).toEqual(['claude-auth-probe.yml', TEMPLATE]);
  });

  it('every home-clock row names a workflow that exists', () => {
    const rows: { workflow: string }[] = JSON.parse(readFileSync(path.join(root, 'scripts/ops/clock-table.json'), 'utf8'));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.filter((row) => !workflows.some(({ file }) => file === row.workflow)).map((row) => row.workflow)).toEqual([]);
  });
});
