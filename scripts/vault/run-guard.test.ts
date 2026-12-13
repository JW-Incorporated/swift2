import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../lib/generated-content.mjs';
import { decide, guard } from './run-guard.mjs';
import { DONE_STEP, isDone, isWork, loadRuns, SLOT_OPENS_UTC, slotOf } from './run-history.mjs';

const CLOCK = 'github-actions[bot]';
const row = (startedAt: string, extra = {}) => ({ id: 1, startedAt, event: 'schedule', conclusion: 'success', url: '', done: true, work: true, ...extra });
const runs = (at: string, rows: object[]) =>
  decide({ runId: 99, runs: rows, now: Date.parse(at) } as Parameters<typeof decide>[0]).run;

describe('decide: one finished run per 16:07-to-16:07 UTC slot', () => {
  it('skips a later start in the same slot, even past midnight', () => {
    expect(runs('2026-12-13T08:10:00Z', [row('2026-12-12T16:10:00Z')])).toBe(false);
    expect(runs('2026-12-13T16:06:59Z', [row('2026-12-12T16:10:00Z')])).toBe(false);
  });

  it('opens the next slot at 16:07, whenever the day before was done', () => {
    expect(runs('2026-12-13T16:07:00Z', [row('2026-12-13T15:50:00Z')])).toBe(true);
    // A cron at 02:00 retries the failed clock run and leaves the next clock start its own slot.
    const failed = row('2026-12-12T16:10:00Z', { conclusion: 'failure', done: false });
    expect(runs('2026-12-13T02:00:00Z', [failed])).toBe(true);
    expect(runs('2026-12-13T16:08:00Z', [failed, row('2026-12-13T02:00:00Z')])).toBe(true);
  });

  it('goes by done, not by colour', () => {
    expect(runs('2026-12-13T02:00:00Z', [row('2026-12-12T16:10:00Z', { conclusion: 'failure' })])).toBe(false);
    expect(runs('2026-12-13T02:00:00Z', [row('2026-12-12T16:10:00Z', { done: false })])).toBe(true);
  });

  it('judges a start that waited behind another run by when it was created', () => {
    const own = row('2026-12-13T15:59:00Z', { id: 99, conclusion: '', done: false });
    expect(runs('2026-12-13T17:30:00Z', [own, row('2026-12-13T15:30:00Z')])).toBe(false);
  });

  it('ignores a run still waiting behind this one', () => {
    expect(runs('2026-12-13T16:10:00Z', [row('2026-12-13T16:09:00Z', { conclusion: '', done: false })])).toBe(true);
  });
});

describe('guard', () => {
  const env = (EVENT_NAME: string, ACTOR = CLOCK) => ({ EVENT_NAME, ACTOR, RUN_ID: '99' });
  it('never starts a paid run, or fails, when the history is unreadable', async () => {
    const load = vi.fn(async () => {
      throw new Error('HTTP 502');
    });
    const log = vi.fn();
    expect((await guard({ env: env('schedule', 'owner'), load, log })).run).toBe(false);
    expect((await guard({ env: env('workflow_dispatch'), load, log })).run).toBe(false);
    expect(log.mock.calls.flat().join()).toContain('::warning::run history unreadable (HTTP 502)');
  });
  it('always runs for a person, without reading the history', async () => {
    const load = vi.fn(async () => [row('2026-12-13T08:00:00Z')]);
    expect((await guard({ env: env('workflow_dispatch', 'owner'), load, log: () => {} })).run).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });
});

describe('run history', () => {
  const publish = (steps: object[], conclusion = 'success') => [{ name: 'guard', conclusion: 'success' }, { name: 'publish', conclusion, steps }];
  const marker = (conclusion: string) => ({ name: DONE_STEP, conclusion });
  const pr = { name: 'Open or update the PR', conclusion: 'success' };
  it('reads the done marker, and the PR step only for runs that predate it', () => {
    expect(isDone(publish([pr, marker('success')], 'failure'))).toBe(true);
    expect(isDone(publish([pr, marker('skipped')]))).toBe(false);
    expect(isDone(publish([pr], 'failure'))).toBe(true);
    expect(isDone(publish([{ ...pr, conclusion: 'skipped' }]))).toBe(false);
    expect(isDone([{ name: 'publish', conclusion: 'skipped' }])).toBe(false);
  });
  it('tells a start the guard ended from one that worked', () => {
    expect(isWork([{ name: 'guard', conclusion: 'failure' }, { name: 'publish', conclusion: 'skipped' }])).toBe(false);
    expect(isWork(publish([]))).toBe(true);
  });
  it('rides out a brief API error, reads only what it needs, and gives up after three tries', async () => {
    const list = ['2026-12-13T08:00:00Z', '2026-12-11T08:00:00Z'].map((createdAt, i) => ({ databaseId: i, conclusion: 'success', createdAt, event: 'schedule', url: 'u' }));
    let failures = 2;
    const gh = vi.fn(async (args: string[]) => {
      if (failures-- > 0) throw new Error('HTTP 502');
      return { stdout: JSON.stringify(args[1] === 'list' ? list : { jobs: publish([marker('success')]) }) };
    });
    const load = (extra: object) => loadRuns({ gh, sleep: async () => {}, ...extra } as Parameters<typeof loadRuns>[0]);
    expect(await load({ since: Date.parse('2026-12-12T16:07:00Z') })).toMatchObject([{ id: 0, done: true, work: true }]);
    expect(gh).toHaveBeenCalledTimes(4);
    failures = 3;
    await expect(load({})).rejects.toThrow('502');
  });
});

describe('routine-vault-run.yml', () => {
  const src = readFileSync(join(ROOT, '.github', 'workflows', 'routine-vault-run.yml'), 'utf8');
  type Step = { id?: string; name?: string; if?: string };
  const wf = parse(src) as {
    jobs: Record<string, { needs?: string[] | string; if?: string; with?: Record<string, unknown>; steps?: Step[] }>;
  };
  const steps = wf.jobs.publish?.steps ?? [];

  it('gates every working job on the guard and accepts the clock as a starter', () => {
    for (const name of ['judgment', 'craft', 'publish']) {
      expect([wf.jobs[name]?.needs].flat()).toContain('guard');
      expect(wf.jobs[name]?.if).toContain("needs.guard.outputs.run == 'true'");
    }
    expect(wf.jobs.judgment?.with?.allowed_bots).toBe('github-actions');
    expect(wf.jobs.craft?.with?.allowed_bots).toBe('github-actions');
  });

  it('keeps the cron, the clock row and the slot on one time, and one run at a time', () => {
    const [hour, minute] = SLOT_OPENS_UTC.split(':').map(Number);
    expect(src).toContain(`cron: "${minute} ${hour} * * *"`);
    const table = JSON.parse(readFileSync(join(ROOT, 'scripts', 'ops', 'clock-table.json'), 'utf8')) as { workflow: string; notBeforeUtc?: string }[];
    expect(table.find((r) => r.workflow === 'routine-vault-run.yml')?.notBeforeUtc).toBe(SLOT_OPENS_UTC);
    expect(slotOf(Date.parse(`2026-12-13T${SLOT_OPENS_UTC}:00Z`)) - slotOf(Date.parse('2026-12-13T16:06:59Z'))).toBe(1);
    expect(src).toMatch(/group: routine-vault-run\n {2}cancel-in-progress: false/);
  });

  // Renaming the step or its ids would quietly turn every day into "not done".
  it('has the marker step the history reads, after the PR step it depends on', () => {
    const at = steps.findIndex((s) => s.name === DONE_STEP);
    expect(at).toBeGreaterThan(steps.findIndex((s) => s.id === 'pr'));
    expect(steps.filter((s) => s.name === DONE_STEP)).toHaveLength(1);
    const ids = [...(steps[at]!.if ?? '').matchAll(/steps\.(\w+)\./g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(steps.some((s) => s.id === id)).toBe(true);
    const template = parse(readFileSync(join(ROOT, '.github', 'workflows', 'routine-template.yml'), 'utf8'));
    expect(template.on.workflow_call.outputs.session.value).toBe('${{ jobs.run-routine.outputs.session }}');
    expect(template.jobs['run-routine'].outputs.session).toBe('${{ steps.outcome.outputs.session || steps.outcome.outcome }}');
    expect(template.jobs['run-routine'].steps.find((s: Step) => s.id === 'outcome').name).toBe('Decide routine outcome');
  });

  const expression = (steps.find((s) => s.name === DONE_STEP)?.if ?? '').replace(/^\$\{\{|\}\}\s*$/g, '');
  // `commits`: what this run's agents pushed, on the branch or already merged with it.
  const marked = (exists: string, prOutcome: string, judgment: string, craft: string, commits = '0', branch = 'success') =>
    new Function('steps', 'needs', 'cancelled', `return Boolean(${expression})`)(
      {
        branch: { outcome: branch, outputs: exists === 'true' ? { exists } : { exists, landed: commits } },
        checkout: { outputs: exists === 'true' ? { commits } : {} },
        pr: { outcome: prOutcome },
      },
      { judgment: { outputs: { session: judgment } }, craft: { outputs: { session: craft } } },
      () => false,
    );
  it.each([
    ['published', ['true', 'success', 'success', 'success', '3'], true],
    ['published after one lane failed', ['true', 'success', 'failure', 'success', '3'], true],
    ['published, then both agents hit a cap', ['true', 'success', 'limited', 'limited', '1'], true],
    ['both worked and added nothing to an older branch', ['true', 'success', 'success', 'success'], true],
    ['both agents failed, an older branch still there', ['true', 'success', 'failure', 'failure'], false],
    ['both agents hit a cap, an older branch still there', ['true', 'success', 'limited', 'limited'], false],
    ['the PR merged and its branch went before craft failed', ['false', 'skipped', 'success', 'failure', '2', 'failure'], true],
    ['a quiet day: both worked, nothing to publish', ['false', 'skipped', 'success', 'success'], true],
    ['both agents paused or out of quota', ['false', 'skipped', 'skipped', 'skipped'], false],
    ['both agents paused, an older branch still there', ['true', 'success', 'skipped', 'skipped'], false],
    ['one agent ran, the other was out of quota, nothing pushed', ['false', 'skipped', 'success', 'skipped'], false],
    ['the PR step failed', ['true', 'failure', 'success', 'success', '3'], false],
    ['an agent failed and pushed nothing', ['false', 'skipped', 'failure', 'success', '0', 'failure'], false],
  ] as const)('%s', (_label, args, expected) => {
    expect(marked(...(args as unknown as [string, string, string, string, string?, string?]))).toBe(expected);
  });

  // The real script on a real result message, read through the template's own
  // `session` expression: a capped session passes, but it did not finish.
  const session = (result: object | null, stepOutcome = 'failure') => {
    const dir = mkdtempSync(join(tmpdir(), 'vault-session-'));
    try {
      const [log, out] = [join(dir, 'log.json'), join(dir, 'out')];
      writeFileSync(out, '');
      if (result) writeFileSync(log, JSON.stringify([{ type: 'result', subtype: 'success', num_turns: 1, ...result }]));
      const { status } = spawnSync(process.execPath, [join(ROOT, 'scripts', 'routines', 'session-outcome.mjs')], {
        // No token: the weekly cap must not reach GitHub from a test.
        env: { ...process.env, GH_TOKEN: '', GITHUB_REPOSITORY: '', GITHUB_STEP_SUMMARY: '', GITHUB_OUTPUT: out, STEP_OUTCOME: stepOutcome, MAX_TURNS: '100', EXECUTION_FILE: log },
      });
      const template = parse(readFileSync(join(ROOT, '.github', 'workflows', 'routine-template.yml'), 'utf8'));
      const value = template.jobs['run-routine'].outputs.session.replace(/^\$\{\{|\}\}$/g, '');
      const outputs = Object.fromEntries(readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => l.split('=')));
      return { status, session: new Function('steps', `return ${value}`)({ outcome: { outcome: status === 0 ? 'success' : 'failure', outputs } }) as string };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  it.each([
    ['weekly', "You've hit your weekly limit · resets 11pm (UTC)"],
    ['session', "You've hit your session limit · resets 6:30pm (UTC)"],
    ['monthly spend', "You've hit your org's monthly spend limit · ask your admin to raise it at https://claude.ai/admin-settings/usage · your weekly limit resets 11pm (UTC)"],
  ])('a %s cap stays green but does not finish the day', (_kind, result) => {
    const capped = session({ is_error: true, result });
    expect(capped.status).toBe(0);
    expect(marked('false', 'skipped', capped.session, capped.session)).toBe(false);
    expect(marked('false', 'skipped', 'success', capped.session)).toBe(false);
    expect(capped.session).toBe('limited');
  });
  it('reports every other session by its outcome', () => {
    expect(session(null, 'success')).toEqual({ status: 0, session: 'success' });
    expect(session({ is_error: false, num_turns: 101 })).toEqual({ status: 0, session: 'success' });
    expect(session({ is_error: true, result: 'boom' })).toEqual({ status: 1, session: 'failure' });
    expect(session(null)).toEqual({ status: 1, session: 'failure' });
  });
});
