// A draft whose approval failed must not be stranded when the judge run on the stamp revert dies (PR #7964,
// 2026-12-22). That run is the only thing that sends approval again (approve-retry.mjs). Run 50962684620 sat in
// `apt-get` for ffmpeg until the job's 20 minutes ran out, was cancelled, and the sweep skipped the revert head as
// machinery: nothing would ever have moved the draft. Pinned here: the sweep starts the judge again on such a head,
// once, under its usual cap, and the ffmpeg install can no longer eat the job. The API is a fake.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { MAX_APPROVE_ATTEMPTS } from './approve-retry.mjs';
import { MACHINERY_EMAIL, decidePr, sweep } from './judge-target.mjs';
import { bodyHash } from './lib/judge-rubric.mjs';

const REPO = 'o/r';
const PR = 7964;
const SHA = 'b'.repeat(40);
const HEAD_REF = 'tree/draft/reel-2026-12-21';
const REVERTED_AT = '2026-12-22T03:23:41Z';
const RUNS = `repos/${REPO}/actions/workflows/social-draft-judge.yml/runs?per_page=50`;
const commit = (subject: string, email = MACHINERY_EMAIL) => ({ author: { login: 'claude[bot]' }, commit: { message: subject, author: { email }, committer: { date: REVERTED_AT } } });
const DRAFT = commit('Tree: reel draft for 2026-12-21', 'tree@example.com');
const JUDGE = commit(`social: independent judge scores (PR #${PR})`);
const STAMP = commit(`social: tree-auto approval stamp (PR #${PR})`);
const REVERT = commit(`Revert "social: tree-auto approval stamp (PR #${PR})"`);
const judged = { body: 'caption', platform: 'instagram', critique: { judge: { model: 'm', scores: {}, at: REVERTED_AT, bodyHash: bodyHash('caption') } } };

type Run = Record<string, unknown>;
// The run the revert push started itself, and the one the sweep starts.
const pushRun = (over: Run = {}): Run => ({ event: 'pull_request_target', display_title: 'Tree: reel draft', head_branch: HEAD_REF, created_at: '2026-12-22T03:23:46Z', status: 'completed', conclusion: 'cancelled', ...over });
const sweepRun = (over: Run = {}): Run => ({ event: 'workflow_dispatch', display_title: `social-draft-judge pr=${PR}`, head_branch: 'main', created_at: '2026-12-22T03:50:00Z', status: 'in_progress', conclusion: null, ...over });

/** One open draft whose commits are `commits` (the last is the head), with `runs` as the judge's run history. */
function world(commits: unknown[], runs: Run[]) {
  const routes: Record<string, unknown> = {
    [`repos/${REPO}/pulls?state=open&per_page=100&page=1`]: [{ number: PR, head: { ref: HEAD_REF }, labels: [{ name: 'social-draft' }] }],
    [`repos/${REPO}/pulls/${PR}`]: { state: 'open', number: PR, user: { login: 'claude[bot]' }, base: { ref: 'main', repo: { full_name: REPO } }, head: { ref: HEAD_REF, sha: SHA, repo: { full_name: REPO } } },
    [`repos/${REPO}/pulls/${PR}/commits?per_page=100&page=1`]: commits,
    [`repos/${REPO}/commits/${SHA}`]: commits[commits.length - 1],
    [`repos/${REPO}/pulls/${PR}/files?per_page=100&page=1`]: [{ filename: 'social/queue/a.json', status: 'added' }],
    [`repos/${REPO}/contents/social/queue/a.json?ref=${SHA}`]: { content: Buffer.from(JSON.stringify(judged)).toString('base64') },
    [RUNS]: { workflow_runs: runs },
  };
  return (p: string) => {
    if (!(p in routes)) throw new Error(`HTTP 404 ${p}`);
    return routes[p];
  };
}
const ONE_FAILED = [DRAFT, JUDGE, STAMP, REVERT];
const decide = (commits: unknown[], runs: Run[]) => decidePr({ repo: REPO, pr: String(PR), ghApi: world(commits, runs), judgeRuns: runs });
function tick(commits: unknown[], runs: Run[]) {
  const calls: string[][] = [];
  const logs: string[] = [];
  const res = sweep({ repo: REPO, dispatch: true, ghApi: world(commits, runs), gh: (a: string[]) => (calls.push(a), ''), log: (l: string) => logs.push(l) });
  return { res, calls, logs };
}
const DISPATCH = ['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', `pr=${PR}`];

describe('the sweep on a stamp-revert head whose judge run died (PR #7964, run 50962684620)', () => {
  it('starts the judge exactly once, and not again while that run is pending or after it succeeds', () => {
    // The sweep runs every five minutes; `runs` is what GitHub lists at each tick.
    const runs: Run[] = [pushRun()];
    const first = tick(ONE_FAILED, runs);
    expect(first.calls).toEqual([DISPATCH]);
    expect(first.logs).toEqual([`#${PR} dispatched approve-retry attempts=1/${MAX_APPROVE_ATTEMPTS}`]);

    for (const status of ['queued', 'in_progress']) {
      const pending = tick(ONE_FAILED, [sweepRun({ status }), ...runs]);
      expect(pending.calls, status).toEqual([]);
      expect(pending.logs, status).toEqual([`#${PR} skip judge-in-flight`]);
    }
    const done = tick(ONE_FAILED, [sweepRun({ status: 'completed', conclusion: 'success' }), ...runs]);
    expect(done.calls).toEqual([]);
  });

  it('cannot loop: two runs for one revert head is the cap, whatever they ended as', () => {
    for (const conclusion of ['cancelled', 'failure', 'timed_out']) {
      const d = decide(ONE_FAILED, [sweepRun({ status: 'completed', conclusion }), pushRun()]);
      expect(d, conclusion).toMatchObject({ decision: 'skip', reason: 'judge-attempts-spent' });
    }
  });

  it('starts it too when no run for the revert head ever started', () => {
    expect(decide(ONE_FAILED, [])).toMatchObject({ decision: 'needs-judge', reason: `approve-retry attempts=1/${MAX_APPROVE_ATTEMPTS}` });
    // A run older than the revert was for an earlier head: it does not count for this one.
    expect(decide(ONE_FAILED, [pushRun({ created_at: '2026-12-22T03:13:24Z', conclusion: 'success' })]).decision).toBe('needs-judge');
  });

  it('leaves a revert head alone when its own judge run is running or did its work', () => {
    expect(decide(ONE_FAILED, [pushRun({ status: 'in_progress', conclusion: null })])).toMatchObject({ decision: 'skip', reason: 'judge-in-flight' });
    expect(decide(ONE_FAILED, [pushRun({ conclusion: 'success' })])).toMatchObject({ decision: 'skip', reason: 'judge-ran-after-head' });
  });

  it('at the bound the judge is still started once, so the channel hears the draft is held', () => {
    const laps = Array.from({ length: MAX_APPROVE_ATTEMPTS }, () => [STAMP, REVERT]).flat();
    expect(decide([DRAFT, JUDGE, ...laps], [pushRun()])).toMatchObject({ decision: 'needs-judge', reason: `approve-held attempts=${MAX_APPROVE_ATTEMPTS}/${MAX_APPROVE_ATTEMPTS}` });
    expect(decide([DRAFT, JUDGE, ...laps], [pushRun({ conclusion: 'success' })]).decision).toBe('skip');
  });

  it('every other machinery head is still skipped, and a revert by anyone else is no stamp revert', () => {
    expect(decide([DRAFT, JUDGE, STAMP], [pushRun()])).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decide([DRAFT, JUDGE], [pushRun()])).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    const byHand = commit(`Revert "social: tree-auto approval stamp (PR #${PR})"`, 'tree@example.com');
    expect(decide([DRAFT, JUDGE, STAMP, byHand], [pushRun({ conclusion: 'success' })])).toMatchObject({ decision: 'skip', reason: 'already-judged' });
  });
});

describe('the ffmpeg install cannot eat the judge job (run 50962684620: 19 minutes in apt-get, then the timeout)', () => {
  const wf = readFileSync(join(ROOT, '.github', 'workflows', 'social-draft-judge.yml'), 'utf8');
  const at = wf.indexOf('- name: ffmpeg and ffprobe, when a reel is in the draft');
  const step = wf.slice(at, wf.indexOf('\n      - name:', at + 1));
  const jobTimeout = Number(/\n {2}judge:[\s\S]*?timeout-minutes: (\d+)/.exec(wf)?.[1]);

  it('every apt-get call runs under a timeout that root owns', () => {
    expect(at).toBeGreaterThan(-1);
    const calls = step.split('\n').filter((l) => /\bapt-get\b/.test(l) && !l.trim().startsWith('#'));
    expect(calls.length).toBeGreaterThanOrEqual(2);
    // `timeout sudo apt-get` cannot signal the root process; `sudo timeout apt-get` can.
    for (const l of calls) expect(l, l).toMatch(/sudo timeout --kill-after=\d+ \d+ apt-get /);
  });

  it('the step gives up long before the job does, so a stalled mirror is a red run the sweep retries', () => {
    const stepTimeout = Number(/timeout-minutes: (\d+)/.exec(step)?.[1]);
    const attempts = Number(/for attempt in ([\d ]+); do/.exec(step)?.[1].trim().split(' ').length);
    const seconds = [...step.matchAll(/sudo timeout --kill-after=(\d+) (\d+) apt-get /g)].reduce((n, m) => n + Number(m[1]) + Number(m[2]), 0);
    expect(attempts).toBeGreaterThanOrEqual(2);
    expect((attempts * seconds) / 60).toBeLessThanOrEqual(stepTimeout);
    expect(stepTimeout).toBeLessThanOrEqual(jobTimeout / 2);
  });
});
