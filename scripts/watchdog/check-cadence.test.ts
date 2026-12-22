// The cadence registry is complete, and the check that reads it says the right thing.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { handlerClass, isFounderFacing } from '../marjorie/lib/alert-notify.mjs';
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
import { FIRST_RUN_GRACE_H, SELF_TITLE, TITLE, alertBody, collect, fetchLastSuccess, fetchRecentSuccesses, hasNewMember, labelOf, lastSuccessFrom, loadRegistry, main, staleness } from './check-cadence.mjs';
import { cronIntervalHours, extractScheduleCrons } from './cron-maxage-hours.mjs';
import { EXCLUDE, clockWorkflows, listScheduledWorkflows } from './scheduled-failures.mjs';

const root = path.join(__dirname, '../..');
const wfDir = path.join(root, '.github/workflows');
const registry = loadRegistry(root);
const clock: { workflow: string; minGapMinutes: number; runName?: string; disabled?: boolean }[] = JSON.parse(readFileSync(path.join(root, 'scripts/ops/clock-table.json'), 'utf8'));
const cronsOf = (file: string) => extractScheduleCrons(readFileSync(path.join(wfDir, file), 'utf8'));
const scheduled = readdirSync(wfDir).filter((f) => /\.ya?ml$/.test(f) && cronsOf(f).length > 0);
const NOW = new Date('2026-12-22T03:00:00Z');
const hoursAgo = (h: number) => NOW.getTime() - h * 3_600_000;

describe('cadence-registry.json covers every job that runs on a clock', () => {
  it('has an entry for every workflow with a schedule: trigger', () => {
    const named = new Set(registry.map((e) => e.workflow));
    // Add the workflow to scripts/watchdog/cadence-registry.json: maxAgeHours and output, or unwatched with the reason.
    expect(scheduled.filter((f) => !named.has(f))).toEqual([]);
  });

  it('has an entry for every home-clock row (its own run name, or the whole workflow)', () => {
    const missing = clock.filter((row) => !registry.some((e) => e.workflow === row.workflow && (!e.runName || e.runName === row.runName)));
    expect(missing.map((row) => row.runName ?? row.workflow)).toEqual([]);
  });

  it('names only workflows that exist and run on a clock, each once', () => {
    const onClock = new Set([...scheduled, ...clock.map((row) => row.workflow)]);
    expect(registry.filter((e) => !existsSync(path.join(wfDir, e.workflow))).map(labelOf)).toEqual([]);
    expect(registry.filter((e) => !onClock.has(e.workflow)).map(labelOf)).toEqual([]);
    const keys = registry.map((e) => `${e.workflow}|${e.runName ?? ''}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });

  it('gives every entry a cadence or a reason to be unwatched, never both', () => {
    for (const e of registry) {
      const watched = typeof e.maxAgeHours === 'number' && e.maxAgeHours > 0;
      const unwatched = typeof e.unwatched === 'string' && e.unwatched.length > 20;
      expect(watched !== unwatched, labelOf(e)).toBe(true);
    }
  });

  it('never sets a cadence tighter than the job is started', () => {
    const tooTight = registry.filter((e) => {
      if (e.unwatched) return false;
      const gaps = [
        ...cronsOf(e.workflow).map(cronIntervalHours),
        ...clock.filter((row) => row.workflow === e.workflow && !row.disabled && (!e.runName || !row.runName || row.runName === e.runName)).map((row) => row.minGapMinutes / 60),
      ].filter((h): h is number => typeof h === 'number' && h > 0);
      return gaps.length > 0 && e.maxAgeHours <= Math.min(...gaps);
    });
    expect(tooTight.map(labelOf)).toEqual([]);
  });

  it('says for every watched job who notices a green run that wrote nothing', () => {
    for (const e of registry.filter((entry) => !entry.unwatched)) {
      const o = e.output;
      if (o === 'unaudited') continue;
      expect(o && typeof o === 'object', labelOf(e)).toBe(true);
      expect(['alarm', 'none', 'gap'].filter((k) => typeof o[k] === 'string' && o[k].length > 10), labelOf(e)).toHaveLength(1);
      if (o.alarm) expect(existsSync(path.join(root, o.alarm)), `${labelOf(e)}: ${o.alarm}`).toBe(true);
    }
  });

  it('lets no social or growth job go unaudited, and the unaudited and gap lists only shrink', () => {
    const unaudited = registry.filter((e) => e.output === 'unaudited').map((e) => e.workflow);
    expect(unaudited.filter((f) => /^(social-|growth-|routine-tree-|watchdog)/.test(f))).toEqual([]);
    // Lower this when a job is audited. A new job cannot join: declare its output instead.
    expect(unaudited.length).toBeLessThanOrEqual(46);
    // An open gap is a decision. Adding one means adding it here, with the reason in the registry.
    expect(registry.filter((e) => e.output?.gap).map(labelOf).sort()).toEqual(['routine-fable-thursday-learning.yml', 'routine-tree-weekly-plan (plan)', 'social-series-drafts.yml']);
  });
});

describe('the repeated-failure list sees clock-only jobs too', () => {
  it('lists workflows that have no schedule: block but a clock row', () => {
    const list = listScheduledWorkflows(wfDir);
    for (const f of ['social-judge-sweep.yml', 'routine-news-triage.yml', 'routine-tree-daily-draft.yml']) expect(list, f).toContain(f);
    expect(clockWorkflows()).toContain('social-judge-sweep.yml');
  });
  it('leaves out only the workflows with their own alert, each with its reason', () => {
    expect(Object.keys(EXCLUDE).sort()).toEqual(['mobile-parity.yml', 'tidewatch.yml']);
    expect(registry.filter((e) => e.unwatched && !(e.workflow in EXCLUDE)).map(labelOf)).toEqual(['social-tiktok-rehearsal.yml']);
  });
});

describe('staleness', () => {
  const entry = { workflow: 'social-series-drafts.yml', maxAgeHours: 4 };
  it('is quiet inside the window and speaks past it', () => {
    expect(staleness(entry, hoursAgo(3.9), NOW)).toBeNull();
    expect(staleness(entry, hoursAgo(5.2), NOW)).toBe('last success 5h ago (expected within 4h)');
  });
  it('speaks when there is no successful run at all', () => {
    expect(staleness(entry, null, NOW)).toBe('**no successful run on record**');
  });
  it('gives a job that has not had its first run yet no verdict', () => {
    const first = { workflow: 'routine-fable-thursday-learning.yml', maxAgeHours: 192, firstRunDue: '2026-12-31' };
    expect(staleness(first, null, NOW)).toBeNull();
    expect(staleness(first, null, new Date(Date.parse('2026-12-31T00:00:00Z') + (FIRST_RUN_GRACE_H + 1) * 3_600_000))).toBe('**no successful run on record**');
  });
  it('never judges an unwatched entry', () => {
    expect(staleness({ workflow: 'x.yml', unwatched: 'a reason' }, null, NOW)).toBeNull();
  });
});

describe('collect', () => {
  const entries = [
    { workflow: 'a.yml', maxAgeHours: 3 },
    { workflow: 'b.yml', maxAgeHours: 3 },
    { workflow: 'paused.yml', maxAgeHours: 3 },
    { workflow: 'off.yml', maxAgeHours: 3 },
    { workflow: 'broken-lookup.yml', maxAgeHours: 3 },
  ];
  const lastSuccess = (e: { workflow: string }) => {
    if (e.workflow === 'broken-lookup.yml') throw new Error('gh run list failed: HTTP 502');
    return e.workflow === 'a.yml' ? hoursAgo(1) : hoursAgo(70);
  };
  it('names stale jobs, skips paused and disabled ones, and keeps a failed lookup apart', () => {
    const got = collect({ entries, now: NOW, paused: [{ file: 'paused.yml', switch: 'X_ENABLED' }], active: ['a.yml', 'b.yml', 'paused.yml', 'broken-lookup.yml'], lastSuccess });
    expect(got.broken).toEqual([{ label: 'b.yml', why: 'last success 70h ago (expected within 3h)' }]);
    expect(got.skipped).toEqual(['paused.yml (paused: X_ENABLED is not true)', 'off.yml (workflow not active on GitHub)']);
    expect(got.unknown).toEqual(['broken-lookup.yml (gh run list failed: HTTP 502)']);
  });
});

describe('fetchLastSuccess', () => {
  it('asks for the newest success, and by run name when the entry has one', () => {
    const calls: string[][] = [];
    const run = (args: string[]) => {
      calls.push(args);
      return JSON.stringify([
        { createdAt: '2026-12-21T12:00:00Z', displayTitle: 'routine-tree-weekly-plan (replan)' },
        { createdAt: '2026-12-21T10:05:00Z', displayTitle: 'routine-tree-weekly-plan (plan)' },
      ]);
    };
    // A replan started by an event must not hide a weekly plan that never ran.
    expect(fetchLastSuccess({ workflow: 'routine-tree-weekly-plan.yml', runName: 'routine-tree-weekly-plan (plan)' }, { run, repo: 'o/r' })).toBe(Date.parse('2026-12-21T10:05:00Z'));
    expect(calls[0]).toEqual(['api', 'repos/o/r/actions/workflows/routine-tree-weekly-plan.yml/runs?status=success&per_page=50', '--jq', '[.workflow_runs[] | {createdAt: .created_at, displayTitle: .display_title}]']);
    expect(fetchLastSuccess({ workflow: 'x.yml' }, { run: (args: string[]) => (calls.push(args), '[]') })).toBeNull();
    // One run is enough without a run name; with no repo given, gh fills in the current one.
    expect(calls[1][1]).toBe('repos/{owner}/{repo}/actions/workflows/x.yml/runs?status=success&per_page=1');
  });
});

describe('one listing in place of a question per job', () => {
  const listing = ['.github/workflows/a.yml\t2026-12-21T11:30:00Z\ta', '.github/workflows/plan.yml\t2026-12-21T11:00:00Z\tplan (replan)', '.github/workflows/a.yml\t2026-12-21T10:30:00Z\ta', '.github/workflows/plan.yml\t2026-12-21T02:00:00Z\tplan (plan)', ''].join('\n');
  const at = Date.parse('2026-12-21T12:00:00Z');

  it('reads the listing in one paged call', () => {
    const calls: string[][] = [];
    const recent = fetchRecentSuccesses({ run: (args: string[]) => (calls.push(args), listing), repo: 'o/r' });
    expect(calls).toEqual([['api', '--paginate', 'repos/o/r/actions/runs?status=success&per_page=100', '--jq', '.workflow_runs[] | [.path, .created_at, .display_title] | @tsv']]);
    expect(recent[0]).toEqual({ workflow: 'a.yml', at: Date.parse('2026-12-21T11:30:00Z'), title: 'a' });
    expect(recent).toHaveLength(4);
  });

  it('answers from the listing only what the listing proves: a success within the job\'s own limit', () => {
    const asked: string[] = [];
    const direct = (entry: { workflow: string; runName?: string }) => (asked.push(entry.runName ?? entry.workflow), 42);
    const lookup = lastSuccessFrom(fetchRecentSuccesses({ run: () => listing }), { now: new Date(at), direct });
    // Fresh in the listing: no question.
    expect(lookup({ workflow: 'a.yml', maxAgeHours: 3 })).toBe(Date.parse('2026-12-21T11:30:00Z'));
    // By run name: the replan at 11:00 does not answer for the weekly plan; its own run at 02:00 does.
    expect(lookup({ workflow: 'plan.yml', runName: 'plan (plan)', maxAgeHours: 192 })).toBe(Date.parse('2026-12-21T02:00:00Z'));
    expect(asked).toEqual([]);
    // In the listing but too old for this job, or not in it at all: the direct question decides.
    expect(lookup({ workflow: 'plan.yml', runName: 'plan (plan)', maxAgeHours: 3 })).toBe(42);
    expect(lookup({ workflow: 'weekly.yml', maxAgeHours: 192 })).toBe(42);
    expect(asked).toEqual(['plan (plan)', 'weekly.yml']);
    // No listing (it failed): every job is asked, as before.
    expect(lastSuccessFrom(null, { now: new Date(at), direct })({ workflow: 'a.yml', maxAgeHours: 3 })).toBe(42);
  });
});

describe('main', () => {
  const gh = (successAgeH: number, openText = '') => (args: string[]) => {
    if (args[0] === 'workflow') return JSON.stringify(registry.map((e) => ({ path: `.github/workflows/${e.workflow}`, state: 'active' })));
    if (args[0] === 'issue') return JSON.stringify(openText ? [{ title: TITLE, body: openText, comments: [] }] : []);
    const createdAt = (workflow: string) => new Date(hoursAgo(workflow === 'social-poster.yml' ? successAgeH : 0.5)).toISOString();
    // The one paged listing: a line per job.
    if (args[1] === '--paginate') return registry.filter((e) => !e.unwatched).map((e) => `.github/workflows/${e.workflow}\t${createdAt(e.workflow)}\t${e.runName ?? ''}`).join('\n');
    // The direct question about one job.
    const workflow = /\/workflows\/([^/]+)\/runs\?/.exec(args[1])?.[1] ?? '';
    const names = registry.filter((e) => e.workflow === workflow).map((e) => e.runName ?? '');
    return JSON.stringify(names.map((displayTitle) => ({ createdAt: createdAt(workflow), displayTitle })));
  };
  const direct = (args: string[]) => args[0] === 'api' && args[1] !== '--paginate';
  const runMain = (run: (a: string[]) => string, env: Record<string, string> = {}, argv = ['--alerts']) => {
    const calls: [string, string, string | undefined, string][] = [];
    const code = main({ root, env: { REPO: 'o/r', ...env }, argv, now: NOW, run, log: () => {}, upsert: (action: string, title: string, file: string, e: Record<string, string>) => (calls.push([action, title, e.ALERT_IF_OPEN, readFileSync(file, 'utf8')]), 0) });
    return { code, calls };
  };

  it('closes the alert when every job is fresh', () => {
    const { code, calls } = runMain(gh(0.5));
    expect(code).toBe(0);
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLE}`]);
  });

  it('opens it within the hour when the poster stops, and names the job', () => {
    const { calls } = runMain(gh(9));
    expect(calls).toHaveLength(1);
    expect(calls[0].slice(0, 3)).toEqual(['open', TITLE, 'comment']);
    expect(calls[0][3]).toContain('- `social-poster.yml`: last success 9h ago (expected within 3h)');
  });

  it('stays quiet on an hourly run when the open alert already names the job, and speaks on the daily run', () => {
    expect(runMain(gh(9, 'earlier: `social-poster.yml` was stale')).calls[0][2]).toBe('skip');
    expect(runMain(gh(9, 'earlier: `social-poster.yml` was stale'), { IS_DAILY: '1' }).calls[0][2]).toBe('comment');
    // A job that joins an alert already open for another one is news at once.
    expect(runMain(gh(9, 'earlier: `fleet-telemetry-snapshot.yml` was stale')).calls[0][2]).toBe('comment');
    expect(hasNewMember([{ label: 'a.yml', why: '' }], 'only `b.yml`')).toBe(true);
  });

  it('leaves the alert alone when a lookup failed and nothing else is stale', () => {
    const failing = (args: string[]) => {
      if (direct(args) && args[1].includes('/workflows/social-poster.yml/')) throw new Error('HTTP 502');
      return gh(9)(args);
    };
    expect(runMain(failing).calls).toEqual([]);
  });

  it('asks GitHub once for the whole pass when every job is fresh, and directly only about the stale one', () => {
    const count = (successAgeH: number) => {
      const asked: string[] = [];
      runMain((args: string[]) => (args[0] === 'api' && asked.push(args[1] === '--paginate' ? 'listing' : args[1].split('/workflows/')[1].split('/')[0]), gh(successAgeH)(args)));
      return asked;
    };
    expect(count(0.5)).toEqual(['listing']);
    expect(count(9)).toEqual(['listing', 'social-poster.yml']);
  });

  it('gives the same verdict when the listing fails: every job is then asked directly', () => {
    let asked = 0;
    const noListing = (args: string[]) => {
      if (args[1] === '--paginate') throw new Error('HTTP 502');
      if (direct(args)) asked += 1;
      return gh(9)(args);
    };
    const { calls } = runMain(noListing);
    expect(calls[0][3]).toContain('- `social-poster.yml`: last success 9h ago (expected within 3h)');
    expect(asked).toBeGreaterThan(60);
  });

  it('checks the watchdog alone under its own title, from outside the watchdog', () => {
    const stale = (args: string[]) => {
      expect(args[1]).not.toBe('--paginate'); // one job: no listing
      return direct(args) ? JSON.stringify([{ createdAt: new Date(hoursAgo(7)).toISOString(), displayTitle: 'watchdog' }]) : gh(0.5)(args);
    };
    const { calls } = runMain(stale, {}, ['--only', 'watchdog.yml', '--alerts']);
    expect(calls.map(([a, t, ifOpen]) => `${a}:${t}:${ifOpen}`)).toEqual([`open:${SELF_TITLE}:skip`]);
    expect(runMain(gh(0.5), {}, ['--only', 'watchdog.yml', '--alerts']).calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${SELF_TITLE}`]);
    expect(() => runMain(gh(0.5), {}, ['--only', 'tidewatch.yml'])).toThrow(/no watched entry/);
  });

  it('writes a body a person can act on', () => {
    const body = alertBody({ broken: [{ label: 'x.yml', why: 'last success 9h ago (expected within 3h)' }], skipped: ['y.yml (paused: Y_ENABLED is not true)'], repo: 'o/r' });
    expect(body).toContain('- `x.yml`: last success 9h ago (expected within 3h)');
    expect(body).toContain('- y.yml (paused: Y_ENABLED is not true)');
    expect(body).not.toMatch(/—/);
  });
});

describe('who hears of it', () => {
  it('a dead watchdog pages the owner at once, by its own router row', () => {
    expect(matchAlertTitle(SELF_TITLE)).toBe('watchdog-down');
    expect(handlerClass(SELF_TITLE)).toBe('escalate');
    expect(isFounderFacing(SELF_TITLE)).toBe(true);
  });
  it('a stale job goes to Marjorie first, as before (she re-dispatches once; the owner hears at 24h)', () => {
    expect(matchAlertTitle(TITLE)).toBe('scheduled-workflows-not-succeeding');
    expect(isFounderFacing(TITLE)).toBe(false);
  });
});

describe('the workflows run it', () => {
  const step = (file: string, name: string) => {
    const text = readFileSync(path.join(wfDir, file), 'utf8');
    const at = text.indexOf(`- name: ${name}`);
    expect(at, `${file}: step "${name}"`).toBeGreaterThan(-1);
    const rest = text.slice(at + 8);
    const end = rest.search(/\n {6}- (name|uses): /);
    return rest.slice(0, end === -1 ? undefined : end);
  };
  it('watchdog.yml: on every trigger, not only the daily one', () => {
    const s = step('watchdog.yml', 'Scheduled workflows healthy (cadence view)');
    expect(s).toContain('run: node scripts/watchdog/check-cadence.mjs --alerts');
    expect(s).toMatch(/\n {8}if: \(!cancelled\(\)\)\n/);
    expect(s).toContain('LANE_SWITCHES');
  });
  it('marjorie-status.yml: the heartbeat for the watchdog itself', () => {
    expect(step('marjorie-status.yml', 'The watchdog itself still runs')).toContain('run: node scripts/watchdog/check-cadence.mjs --only watchdog.yml --alerts');
  });
});
