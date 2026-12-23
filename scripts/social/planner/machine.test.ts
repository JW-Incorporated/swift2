// What starts the planner, what keeps it from starting twice, and who notices when it stops.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { TABLE, clockDispatch } from '../../ops/clock-dispatch.mjs';
import { pausedBy } from '../../ops/lane-pause.mjs';
import { validate } from '../../ops/set-switch.mjs';
import { matchAlertTitle } from '../../marjorie/lib/alert-router.mjs';
import { cluesLeft, datesLast, reelPlannerProblems } from '../../watchdog/check-reel-planner.mjs';
import { ARTIFACT, WORKFLOW } from './memory.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const read = (file: string) => readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const code = read(`.github/workflows/${WORKFLOW}`);
const flow: Loose = parse(code);
const SWITCH = 'SOCIAL_REEL_PLANNER_ENABLED';
const steps: Loose[] = flow.jobs.make.steps;
const stepOf = (name: string) => steps.find((s) => s.name === name);

describe('social-reel-planner.yml', () => {
  it('makes nothing for keeps unless its switch is exactly true, and only on main; a rehearsal may run on a branch', () => {
    expect(flow.jobs.make.if).toBe(`vars.${SWITCH} == 'true' && github.ref == 'refs/heads/main' && (github.event_name == 'schedule' || inputs.mode == 'make') || (inputs.mode == 'rehearse')`);
    expect(flow.jobs.plan.if).toBe("github.ref == 'refs/heads/main' && inputs.mode == 'plan'");
    expect(Object.keys(flow.jobs)).toEqual(['make', 'draft', 'plan']);
    expect(flow.concurrency).toEqual({ group: "social-reel-planner${{ inputs.mode == 'rehearse' && '-rehearsal' || '' }}", 'cancel-in-progress': false });
  });

  // GitHub sends no `workflow_run` for a run the home clock started. Until 2026-12-23 that event was the only way a
  // reel got its draft: five of five clock-made reels waited 2 to 4 hours for the late cron run (#8017 past its own time).
  it('tells the format planner itself that a reel waits, with a token that can start a workflow and nothing else', () => {
    const { draft, make } = flow.jobs;
    const may = (handed: string, mode: string, ref = 'refs/heads/main') => Boolean(new Function('needs', 'inputs', 'github', `return ${draft.if}`)({ make: { outputs: { handed } } }, { mode }, { ref }));
    expect([may('success', 'make'), may('success', ''), may('skipped', 'make'), may('failure', 'make'), may('success', 'rehearse'), may('success', 'make', 'refs/heads/x')]).toEqual([true, true, false, false, false, false]);
    expect(draft.needs).toBe('make');
    expect(make.outputs).toEqual({ handed: '${{ steps.hand.outcome }}' });
    expect(steps.find((s) => s.id === 'hand').name).toBe('Hand the piece over');
    expect(draft.permissions).toEqual({ actions: 'write' });
    expect(draft['continue-on-error']).toBe(true);
    expect(JSON.stringify(draft)).not.toMatch(/secrets\.|"uses"/);
    const [{ run, env }] = draft.steps;
    expect(env).toEqual({ GH_TOKEN: '${{ github.token }}' });
    expect(run).toContain('gh workflow run social-format-planner.yml --repo "$GITHUB_REPOSITORY" --ref main -f mode=reels -f run="$GITHUB_RUN_ID"');
    // What it sends is what the other workflow takes.
    const { inputs } = parse(read('.github/workflows/social-format-planner.yml')).on.workflow_dispatch;
    expect([...run.matchAll(/-f (\w+)=/g)].map((m: string[]) => m[1])).toEqual(Object.keys(inputs));
    expect(inputs.mode.options).toContain('reels');
  });

  it('is called "(make)" when it is a real run, and never for a plan or a rehearsal', () => {
    expect(flow['run-name']).toBe("social-reel-planner (${{ inputs.mode || 'make' }})");
    expect(flow.on.workflow_dispatch.inputs.mode).toMatchObject({ options: ['plan', 'rehearse', 'make'], default: 'plan' });
  });

  it('installs nothing before it knows that something can be due, and no browser before it knows that something is', () => {
    const at = (name: string) => steps.findIndex((s) => s.name === name);
    expect(steps[1]).toEqual({ uses: './.github/actions/setup-repo' });
    expect(at('Can anything be due?')).toBe(2);
    expect(at('Install what the plan needs')).toBe(3);
    for (const name of ['Install what the plan needs', 'Is something due?']) expect(stepOf(name).if).toBe("steps.due.outputs.due == 'true'");
    for (const name of ['Install Playwright chromium', 'ffmpeg and ffprobe with libx264', 'Make what is due']) { expect(stepOf(name).if).toBe("steps.look.outputs.due == 'true'"); expect(at(name)).toBeGreaterThan(at('Is something due?')); }
  });

  it('only uploads in a rehearsal, under another name, and does not remember it', () => {
    expect(stepOf('Hand the piece over').with.name).toBe("${{ inputs.mode == 'rehearse' && 'reel-rehearsal' || format('reels-{0}', github.run_id) }}");
    expect(stepOf('Remember the piece').if).toBe("${{ !cancelled() && inputs.mode != 'rehearse' && steps.make.outputs.made }}");
    expect(stepOf('Remember the piece').with.name).toBe(`${ARTIFACT}\${{ steps.make.outputs.made }}`);
  });

  it('remembers a piece before it hands it over, and hands nothing over that is not remembered', () => {
    const at = (name: string) => steps.findIndex((s) => s.name === name);
    expect(at('Remember the piece')).toBeLessThan(at('Hand the piece over'));
    expect(stepOf('Hand the piece over').if).toContain("(inputs.mode == 'rehearse' || steps.remember.outcome == 'success')");
  });

  it('cannot post or push: no secret, no environment, and the jobs that run this repo\'s code only read', () => {
    expect(code).not.toMatch(/environment:|post-queue|social-poster|social-tree-approve|APPROVAL|secrets\.|commit-and-pr|gh pr|git push/);
    const { draft, ...ownCode } = flow.jobs;
    for (const job of Object.values<Loose>(ownCode)) expect(Object.values(job.permissions)).toEqual(['read', 'read', 'read']);
    // The one job that may start a workflow checks nothing out and runs one fixed command (the test above).
    expect(draft.steps).toHaveLength(1);
    expect(code.match(/gh workflow run \S+/g)).toEqual(['gh workflow run social-format-planner.yml']);
  });
});

describe('the clock', () => {
  it('starts a real run, once, and leaves it when the cron already did', () => {
    const table = TABLE.filter((e: Loose) => e.workflow === WORKFLOW);
    expect(table).toHaveLength(1);
    const now = Date.parse('2026-12-14T09:30:00Z');
    const dispatch = (runs: Loose[]) => {
      const calls: string[][] = [];
      const before = process.env.LANE_SWITCHES;
      process.env.LANE_SWITCHES = `${SWITCH}=true`;
      try {
        const [{ result }] = clockDispatch({ gh: (a: string[]) => { calls.push(a); return JSON.stringify(runs); }, repo: 'o/r', now, log: () => {}, table } as Loose);
        return { result, calls: calls.map((c) => c.join(' ')) };
      } finally {
        if (before === undefined) delete process.env.LANE_SWITCHES; else process.env.LANE_SWITCHES = before;
      }
    };
    const first = dispatch([]);
    expect(first.result).toBe('dispatched');
    expect(first.calls.at(-1)).toContain('mode=make');
    const run = (displayTitle: string) => ({ event: 'schedule', displayTitle, createdAt: '2026-12-14T08:55:00Z', status: 'completed' });
    expect(dispatch([run('social-reel-planner (make)')]).result).not.toBe('dispatched');
    expect(dispatch([{ ...run('social-reel-planner (plan)'), event: 'workflow_dispatch' }]).result).toBe('dispatched');
  });

  it('is told about the switch wherever it reads one, and an agent can flip it', () => {
    expect(pausedBy(WORKFLOW, { switches: new Map([[SWITCH, '']]) })).toBeTruthy();
    expect(pausedBy(WORKFLOW, { switches: new Map([[SWITCH, 'true']]) })).toBeNull();
    const told = ['bot-chat-poll.yml', 'watchdog.yml'].map((f) => read(`.github/workflows/${f}`).split(`${SWITCH}=\${{ vars.${SWITCH} }}`).length - 1);
    expect(told).toEqual([1, 3]);
    expect(validate(SWITCH, 'true', 'the owner accepted the plan')).toBeNull();
  });
});

describe('the alarm', () => {
  const now = Date.parse('2026-12-20T14:35:00Z');
  const run = (createdAt: string, conclusion = 'success', displayTitle = 'social-reel-planner (make)') => ({ createdAt, conclusion, displayTitle, status: 'completed', url: 'https://x' });
  const daily = ['20', '19', '18', '17', '16', '15'].map((d) => run(`2026-12-${d}T08:52:00Z`));
  const made = [{ name: 'reel-made-x', date: '2026-12-18' }];
  const problems = (extra: Loose) => reelPlannerProblems({ runs: daily, made, entries: [], now, ...extra }).join('\n');

  it('is quiet while reels come', () => expect(problems({})).toBe(''));
  it('speaks when the last real run failed, and not for a rehearsal', () => {
    expect(problems({ runs: [run('2026-12-20T09:00:00Z', 'failure'), ...daily] })).toMatch(/last run ended with "failure"/);
    expect(problems({ runs: [run('2026-12-20T09:00:00Z', 'failure', 'social-reel-planner (rehearse)'), ...daily] })).toBe('');
  });
  it('speaks after four days without a reel, but not right after it was switched on', () => {
    expect(problems({ made: [{ name: 'reel-made-x', date: '2026-12-15' }] })).toMatch(/No reel was made for 4 days/);
    expect(problems({ made: [], runs: daily.slice(0, 2) })).toBe('');
  });
  it('counts the four days from the last time it was switched on', () => {
    const old = [...daily.slice(0, 2), run('2026-12-18T10:00:00Z', 'skipped'), run('2026-12-01T08:52:00Z')];
    expect(problems({ made: [], runs: old })).toBe('');
    expect(problems({ made: [], runs: old.filter((r) => r.conclusion !== 'skipped') })).toMatch(/No reel/);
    const row = (at: string, change: string, name = 'SOCIAL_REEL_PLANNER_ENABLED') => `| ${at} | ${name} | ${change} | x |`;
    expect(problems({ made: [], ledger: row('2026-12-18T10:00:00Z', 'false -> true') })).toBe('');
    expect(problems({ made: [], ledger: [row('2026-12-10T10:00:00Z', '(unset) -> true'), row('2026-12-18T10:00:00Z', '(unset) -> true', 'OTHER_ENABLED')].join('\n') })).toMatch(/No reel/);
  });
  it('says in plain words that nothing takes its reels, and does not also complain that none was made', () => {
    const said = problems({ made: [], nobody: 'no reel can become a draft now: SOCIAL_VIDEO_ENABLED is off' });
    expect(said).toMatch(/switched on, but nothing takes its reels.*SOCIAL_VIDEO_ENABLED is off.*switching-on\.md/);
    expect(said).not.toMatch(/No reel was made/);
    expect(read('scripts/watchdog/check-reel-planner.mjs')).toContain('nobody: noReceiver()');
  });
  it('counts the four days anew when whoever takes the reels was switched on', () => {
    for (const name of ['SOCIAL_FORMAT_PLANNER_ENABLED', 'SOCIAL_VIDEO_ENABLED']) expect(problems({ made: [], ledger: `| 2026-12-18T10:00:00Z | ${name} | (unset) -> true | x |` })).toBe('');
  });
  it('speaks when fewer than thirty days of scripts are left', () => {
    const used = Object.keys(CLUE_SCRIPTS).slice(0, -4).map((id) => ({ id: `${id}-2026`, date: '2026-12-01' }));
    expect(cluesLeft(used, now)).toBe(4);
    expect(problems({ entries: used })).toMatch(/Only 4 written clues/);
    expect(problems({ entries: used.slice(1) })).toBe('');
    expect(datesLast('2026-12-20')).toBeGreaterThan(80);
    expect(datesLast('2027-03-01')).toBeLessThan(30);
    expect(datesLast('2027-06-01')).toBe(0);
    expect(problems({ now: Date.parse('2027-03-01T14:35:00Z') })).toMatch(/written dates stop in \d+ days/);
  });
  it('has a step in the watchdog and a handler for its title', () => {
    const watchdog = read('.github/workflows/watchdog.yml');
    const title = /ALERT_TITLE="(Watchdog: the reel planner[^"]+)"/.exec(watchdog)![1];
    expect(matchAlertTitle(title)).toBeTruthy();
    expect(read('docs/agents/runner-prompts/marjorie-ops.md')).toContain(`\`${title}\``);
    expect(watchdog).toContain('node scripts/watchdog/check-reel-planner.mjs --alert-body');
  });
});
