// judge-target: the gate both social-draft-judge.yml entry points share, and the sweep that
// dispatches the judge for drafts nobody judged (#7355). The API is a fake; nothing here
// reaches GitHub.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { JUDGE_MODEL, bodyHash } from './lib/judge-rubric.mjs';
import { JUDGE_DISPATCHERS, MACHINERY_EMAIL, MACHINERY_SUBJECT_RE, POLL_STAMP_EMAIL, POLL_STAMP_SUBJECT_RE, decidePr, formatOutputs, isMachineryCommit, needsFactsJudge, resolveTarget, sweep } from './judge-target.mjs';
import { judgedContent } from './lib/reel-item.mjs';
import { TREE_COMMIT_AUTHORS, TREE_DISPATCHERS } from './tree-approve-gate.mjs';

const REPO = 'o/r';
const SHA = 'a'.repeat(40);
const HEAD_DATE = '2026-12-02T10:00:00Z';
const draft = { body: 'caption', platform: 'x' };
const judged = { ...draft, critique: { judge: { model: 'm', scores: {}, at: HEAD_DATE, bodyHash: bodyHash('caption') } } };

type Routes = Record<string, unknown>;
function world({ view = {}, commits = [{ author: { login: 'claude[bot]' } }], head = {}, files = [{ filename: 'social/queue/a.json', status: 'added' }], contents = { 'social/queue/a.json': draft }, pr = 12 }: {
  view?: Record<string, unknown>; commits?: unknown[]; head?: Record<string, unknown>; files?: unknown[]; contents?: Record<string, unknown>; pr?: number;
} = {}): Routes {
  const routes: Routes = {
    [`repos/${REPO}/pulls/${pr}`]: {
      state: 'open', number: pr, user: { login: 'claude[bot]' },
      base: { ref: 'main', repo: { full_name: REPO } },
      head: { ref: `tree/draft/day-${pr}`, sha: SHA, repo: { full_name: REPO } },
      ...view,
    },
    [`repos/${REPO}/pulls/${pr}/commits?per_page=100&page=1`]: commits,
    [`repos/${REPO}/commits/${SHA}`]: { commit: { message: 'tree: draft', author: { email: 'x@y' }, committer: { date: HEAD_DATE } }, ...head },
    [`repos/${REPO}/pulls/${pr}/files?per_page=100&page=1`]: files,
  };
  for (const [f, item] of Object.entries(contents)) {
    routes[`repos/${REPO}/contents/${f}?ref=${SHA}`] = { content: Buffer.from(JSON.stringify(item)).toString('base64') };
  }
  return routes;
}
const fakeApi = (routes: Routes) => (p: string) => {
  if (p.includes('/compare/')) throw new Error('compare must not be called');
  if (!(p in routes)) throw new Error(`HTTP 404 ${p}`);
  return routes[p];
};
const resolve = (routes: Routes, pr: string = '12') => resolveTarget({ repo: REPO, pr, ghApi: fakeApi(routes) });

describe('resolve', () => {
  it('accepts an open Tree draft on main from this repo', () => {
    expect(resolve(world())).toEqual({ ok: true, reason: 'eligible', pr: '12', headRef: 'tree/draft/day-12', headSha: SHA });
  });
  const reject: Array<[string, Routes, string]> = [
    ['closed PR', world({ view: { state: 'closed' } }), 'not-open'],
    ['wrong base', world({ view: { base: { ref: 'dev', repo: { full_name: REPO } } } }), 'wrong-base'],
    ['fork head', world({ view: { head: { ref: 'tree/draft/x', sha: SHA, repo: { full_name: 'evil/r' } } } }), 'cross-repo'],
    ['non-draft ref', world({ view: { head: { ref: 'feature/x', sha: SHA, repo: { full_name: REPO } } } }), 'not-draft-ref'],
    ['author not allowed', world({ view: { user: { login: 'wjduvall-cmd' } } }), 'author-not-allowed'],
    ['a commit author not allowed', world({ commits: [{ author: { login: 'claude[bot]' } }, { author: { login: 'mallory' } }] }), 'commit-author-not-allowed'],
    ['an unresolved commit author', world({ commits: [{ author: null }] }), 'commit-author-not-allowed'],
  ];
  for (const [name, routes, reason] of reject) {
    it(`rejects: ${name}`, () => {
      const r = resolve(routes);
      expect(r.ok).toBe(false);
      expect(r.reason).toBe(reason);
      expect(r.error).toBeUndefined();
    });
  }
  it('an API error is not ok and is flagged as an operational error', () => {
    const r = resolve({});
    expect(r).toMatchObject({ ok: false, reason: 'api-error', error: true });
  });
  it('normalizes the PR number and refuses anything that is not digits', () => {
    expect(resolve(world()).pr).toBe('12');
    for (const bad of [' 12 ', '12; rm', '']) expect(resolve(world(), bad)).toMatchObject({ ok: false, reason: 'bad-pr-number', pr: '' });
  });
  it('a dispatch must come from an allowed triggering actor', () => {
    const r = (actor: string) => resolveTarget({ repo: REPO, pr: '12', event: 'workflow_dispatch', actor, ghApi: fakeApi(world()) });
    expect(r('sffan15-sys').ok).toBe(true);
    expect(r('github-actions[bot]').ok).toBe(true);
    expect(r('wjduvall-cmd')).toMatchObject({ ok: false, reason: 'dispatcher-not-allowed' });
  });
});

describe('sweep', () => {
  const runsPath = `repos/${REPO}/actions/workflows/social-draft-judge.yml/runs?per_page=50`;
  const decide = (routes: Routes, judgeRuns: unknown[] = []) => decidePr({ repo: REPO, pr: '12', ghApi: fakeApi(routes), judgeRuns });

  for (const subject of ['social: independent judge scores (PR #12)', 'social: judge rewrite and scores (PR #12)', 'social: tree-auto approval stamp (PR #12)']) {
    it(`skips a machinery head commit: ${subject}`, () => {
      expect(decide(world({ head: { commit: { message: subject, author: { email: MACHINERY_EMAIL }, committer: { date: HEAD_DATE } } } }))).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    });
  }
  it('skips the poll\'s ✅ stamp commit (PR #7853)', () => {
    const message = 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #12)';
    expect(decide(world({ head: { commit: { message, author: { email: POLL_STAMP_EMAIL }, committer: { date: HEAD_DATE } } } }))).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
  });
  it('still judges an ordinary draft commit by the same bot address', () => {
    const message = 'social: reel draft for 2026-12-17 (a)';
    expect(decide(world({ head: { commit: { message, author: { email: POLL_STAMP_EMAIL }, committer: { date: HEAD_DATE } } } })).decision).toBe('needs-judge');
  });
  it('skips when every changed queue file already carries a matching judge record', () => {
    expect(decide(world({ contents: { 'social/queue/a.json': judged } }))).toMatchObject({ decision: 'skip', reason: 'already-judged' });
  });
  it('a record for an older body does not count', () => {
    const stale = { ...judged, body: 'edited caption' };
    expect(decide(world({ contents: { 'social/queue/a.json': stale } })).decision).toBe('needs-judge');
  });
  const AFTER = '2026-12-02T10:00:05Z';
  const dispatchRun = (over: Record<string, unknown> = {}) => ({ event: 'workflow_dispatch', display_title: 'social-draft-judge pr=12', head_branch: 'main', created_at: AFTER, status: 'completed', conclusion: 'success', ...over });
  const prtRun = (over: Record<string, unknown> = {}) => ({ event: 'pull_request_target', display_title: 'Tree draft', head_branch: 'tree/draft/day-12', created_at: AFTER, status: 'completed', conclusion: 'success', ...over });
  const runCases: Array<[string, unknown[], string, string?]> = [
    ['a startup_failure pull_request_target run newer than the head', [prtRun({ conclusion: 'startup_failure' })], 'needs-judge'],
    ['a dispatch run titled for another PR', [dispatchRun({ display_title: 'social-draft-judge pr=13' })], 'needs-judge'],
    ['a calibration run', [dispatchRun({ display_title: 'social-draft-judge calibration' })], 'needs-judge'],
    ['a run for this PR older than the head', [dispatchRun({ created_at: '2026-12-02T09:59:00Z' })], 'needs-judge'],
    ['an in-flight run for this PR', [dispatchRun({ status: 'in_progress', conclusion: null })], 'skip', 'judge-in-flight'],
    ['one failed run for this PR (one retry)', [dispatchRun({ conclusion: 'failure' })], 'needs-judge'],
    ['two runs for this PR', [dispatchRun({ conclusion: 'failure' }), dispatchRun({ conclusion: 'timed_out' })], 'skip', 'judge-attempts-spent'],
    ['one successful run for this PR', [dispatchRun()], 'skip', 'judge-ran-after-head'],
    ['a successful pull_request_target run on the head branch', [prtRun()], 'skip', 'judge-ran-after-head'],
    ['one dispatch run for this PR that failed to start (the retry)', [dispatchRun({ conclusion: 'startup_failure' })], 'needs-judge'],
    ['two dispatch runs for this PR that failed to start', [dispatchRun({ conclusion: 'startup_failure' }), dispatchRun({ conclusion: 'startup_failure' })], 'skip', 'judge-attempts-spent'],
  ];
  for (const [name, runs, decision, reason] of runCases) {
    it(`run history: ${name} -> ${reason ?? decision}`, () => {
      const d = decide(world(), runs);
      expect(d.decision).toBe(decision);
      if (reason) expect(d.reason).toBe(reason);
    });
  }
  it('a startup_failure run is dispatched through the real sweep', () => {
    const routes = sweepWorld([12]);
    routes[runsPath] = { workflow_runs: [prtRun({ conclusion: 'startup_failure' })] };
    expect(run(routes, true).calls).toEqual([['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', 'pr=12']]);
  });

  const sweepWorld = (prs: number[], { labels = [{ name: 'social-draft' }], over = {} }: { labels?: unknown[]; over?: Parameters<typeof world>[0] } = {}) => {
    const routes: Routes = {
      [`repos/${REPO}/pulls?state=open&per_page=100&page=1`]: [...prs.map((n) => ({ number: n, head: { ref: `tree/draft/day-${n}` }, labels })), { number: 99, head: { ref: 'feature/x' }, labels: [] }],
      [runsPath]: { workflow_runs: [] },
    };
    for (const n of prs) Object.assign(routes, world({ ...over, pr: n }));
    return routes;
  };
  const run = (routes: Routes, dispatch: boolean, failOn = '') => {
    const calls: string[][] = [];
    const logs: string[] = [];
    const gh = (a: string[]) => {
      calls.push(a);
      if (failOn && a[0] === failOn) throw new Error('HTTP 403 Resource not accessible by integration\nmore');
      return '';
    };
    const res = sweep({ repo: REPO, dispatch, ghApi: fakeApi(routes), gh, log: (l: string) => logs.push(l) });
    return { res, calls, logs };
  };
  const LABEL_CALL = ['pr', 'edit', '12', '--repo', REPO, '--add-label', 'social-draft'];
  const DISPATCH_CALL = ['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', 'pr=12'];
  describe('the social-draft label (#7394)', () => {
    it('labels an unlabelled Tree draft, then dispatches the judge', () => {
      const { calls, logs, res } = run(sweepWorld([12], { labels: [{ name: 'tree' }] }), true);
      expect(calls).toEqual([LABEL_CALL, DISPATCH_CALL]);
      expect(logs).toEqual(['#12 labelled social-draft', '#12 dispatched unjudged=1']);
      expect(res.labelled).toEqual(['12']);
    });
    it('an already labelled draft gets no edit call', () => {
      expect(run(sweepWorld([12]), true).calls).toEqual([DISPATCH_CALL]);
    });
    it('labels a draft it does not dispatch this tick (already judged, machinery head)', () => {
      const judgedWorld = sweepWorld([12], { labels: [], over: { contents: { 'social/queue/a.json': judged } } });
      expect(run(judgedWorld, true)).toMatchObject({ calls: [LABEL_CALL], logs: ['#12 labelled social-draft', '#12 skip already-judged'] });
      const machinery = sweepWorld([12], { labels: [], over: { head: { commit: { message: 'social: judge rewrite and scores (PR #12)', author: { email: MACHINERY_EMAIL }, committer: { date: HEAD_DATE } } } } });
      expect(run(machinery, true).calls).toEqual([LABEL_CALL]);
    });
    const never: Array<[string, Parameters<typeof world>[0]]> = [
      ['a non-Tree author', { view: { user: { login: 'wjduvall-cmd' } } }],
      ['a non-Tree commit author', { commits: [{ author: { login: 'mallory' } }] }],
      ['a fork head', { view: { head: { ref: 'tree/draft/day-12', sha: SHA, repo: { full_name: 'evil/r' } } } }],
      ['a head that is not a draft branch', { view: { head: { ref: 'social-poster/state-1', sha: SHA, repo: { full_name: REPO } } } }],
      ['no queue files', { files: [{ filename: 'apps/web/x.ts', status: 'modified' }] }],
      ['only a removed queue file', { files: [{ filename: 'social/queue/a.json', status: 'removed' }] }],
    ];
    for (const [name, over] of never) {
      it(`never labels ${name}`, () => {
        const { calls, logs } = run(sweepWorld([12], { labels: [], over }), true);
        expect(calls).toEqual([]);
        expect(logs.some((l) => l.includes('label'))).toBe(false);
      });
    }
    it('never labels a non-draft branch in the open list', () => {
      const routes = sweepWorld([], { labels: [] });
      routes[`repos/${REPO}/pulls?state=open&per_page=100&page=1`] = [{ number: 99, head: { ref: 'social-poster/state-9' }, labels: [] }];
      expect(run(routes, true).calls).toEqual([]);
    });
    it('a failed label is a warning and the judge is still dispatched', () => {
      const { calls, logs, res } = run(sweepWorld([12], { labels: [] }), true, 'pr');
      expect(calls).toEqual([LABEL_CALL, DISPATCH_CALL]);
      expect(logs).toEqual(['::warning::#12 label failed: HTTP 403 Resource not accessible by integration', '#12 dispatched unjudged=1']);
      expect(res).toMatchObject({ labelled: [], dispatched: ['12'], errors: 0 });
    });
    it('without --dispatch it only prints what it would label', () => {
      const { calls, logs } = run(sweepWorld([12], { labels: [] }), false);
      expect(calls).toEqual([]);
      expect(logs).toEqual(['#12 would-label social-draft', '#12 would-dispatch unjudged=1']);
    });
  });
  it('dispatches a fresh draft with exactly the judge workflow call', () => {
    const { calls, logs } = run(sweepWorld([12]), true);
    expect(calls).toEqual([['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', 'pr=12']]);
    expect(logs).toEqual(['#12 dispatched unjudged=1']);
  });
  it('without --dispatch nothing is dispatched', () => {
    const { calls, logs } = run(sweepWorld([12]), false);
    expect(calls).toEqual([]);
    expect(logs).toEqual(['#12 would-dispatch unjudged=1']);
  });
  it('dispatches at most 3 per sweep', () => {
    const { calls, res } = run(sweepWorld([1, 2, 3, 4]), true);
    expect(calls).toHaveLength(3);
    expect(res.dispatched).toEqual(['1', '2', '3']);
  });
  it('prints cleanly with no open draft', () => {
    const { logs, res } = run({ [`repos/${REPO}/pulls?state=open&per_page=100&page=1`]: [] }, true);
    expect(logs).toEqual(['judge-target: no open Tree draft PRs']);
    expect(res.errors).toBe(0);
  });
});

describe('resolve step outputs ($GITHUB_OUTPUT)', () => {
  const keys = (s: string) => s.trimEnd().split('\n').map((l) => l.slice(0, l.indexOf('=')));
  it('ok: exactly the five keys with the resolved values', () => {
    const out = formatOutputs(resolve(world()));
    expect(keys(out)).toEqual(['ok', 'pr', 'head_ref', 'head_sha', 'reason']);
    expect(out).toBe(`ok=true\npr=12\nhead_ref=tree/draft/day-12\nhead_sha=${SHA}\nreason=eligible\n`);
  });
  it('not ok: the same five keys, head_ref and head_sha empty', () => {
    const out = formatOutputs(resolve(world({ view: { state: 'closed' } })));
    expect(out).toBe('ok=false\npr=12\nhead_ref=\nhead_sha=\nreason=not-open\n');
  });
  it('the CLI appends exactly those lines to $GITHUB_OUTPUT (no API needed for a bad number)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'judge-target-'));
    const file = join(dir, 'out.txt');
    writeFileSync(file, '');
    const env = { ...process.env, GITHUB_OUTPUT: file, EVENT_NAME: '', TRIGGERING_ACTOR: '' };
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'social', 'judge-target.mjs'), 'resolve', '--pr', '12; rm', '--repo', 'o/r'], { env, stdio: 'pipe' });
    expect(readFileSync(file, 'utf8')).toBe('ok=false\npr=\nhead_ref=\nhead_sha=\nreason=bad-pr-number\n');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('the machinery-commit rule matches social-draft-judge.yml', () => {
  const wf = readFileSync(join(ROOT, '.github', 'workflows', 'social-draft-judge.yml'), 'utf8');
  it('same author and the same subject pattern as the workflow skip', () => {
    expect(wf).toContain(`[ "$HEAD_AUTHOR" = "${MACHINERY_EMAIL}" ]`);
    expect(wf).toContain(`[[ "$HEAD_SUBJECT" =~ ${MACHINERY_SUBJECT_RE.source.replaceAll(' ', '\\ ')} ]]`);
    expect(wf).toContain(`[ "$HEAD_AUTHOR" = "${POLL_STAMP_EMAIL}" ]`);
    expect(wf).toContain(`[[ "$HEAD_SUBJECT" =~ ${POLL_STAMP_SUBJECT_RE.source.replaceAll(' ', '\\ ')} ]]`);
  });
  it('isMachineryCommit needs both the author and the subject', () => {
    expect(isMachineryCommit({ email: MACHINERY_EMAIL, subject: 'social: judge rewrite and scores (PR #1)' })).toBe(true);
    expect(isMachineryCommit({ email: 'x@y', subject: 'social: judge rewrite and scores (PR #1)' })).toBe(false);
    expect(isMachineryCommit({ email: MACHINERY_EMAIL, subject: 'tree: draft' })).toBe(false);
    expect(isMachineryCommit({ email: POLL_STAMP_EMAIL, subject: 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #1)' })).toBe(true);
    expect(isMachineryCommit({ email: MACHINERY_EMAIL, subject: 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #1)' })).toBe(false);
    expect(isMachineryCommit({ email: POLL_STAMP_EMAIL, subject: 'social: independent judge scores (PR #1)' })).toBe(false);
    expect(isMachineryCommit({ email: POLL_STAMP_EMAIL, subject: 'social-approval: edit social/queue/a.json (discord ✏️ by founder, PR #1)' })).toBe(false);
  });
});

describe('a strict piece judged before the facts check is swept again (docs/decisions.md 2026-12-21)', () => {
  const strictDraft = (facts?: object) => {
    const item = { mediaKind: 'reel', reelId: 'twelve-worlds', body: 'caption', claims: [{ word: 'first', quotes: ['q'] }], video: { sha256: 'f'.repeat(64) }, onScreenText: ['x'], sources: ['s'] };
    return { ...item, critique: { judge: { model: 'm', scores: {}, at: HEAD_DATE, bodyHash: bodyHash(judgedContent(item as never)), review: { v: 1, ...(facts ? { facts } : {}) } } } };
  };
  const decideOn = (item: unknown, message: string, email = MACHINERY_EMAIL) => decidePr({
    repo: REPO, pr: '12', judgeRuns: [],
    ghApi: fakeApi(world({ contents: { 'social/queue/a.json': item as object }, head: { commit: { message, author: { email }, committer: { date: HEAD_DATE } } } })),
  });
  const JUDGE_SUBJECT = 'social: independent judge scores (PR #12)';

  it('an old strict record without facts is judged again, even on our own judge commit', () => {
    expect(needsFactsJudge(strictDraft())).toBe(true);
    expect(decideOn(strictDraft(), JUDGE_SUBJECT)).toMatchObject({ decision: 'needs-judge', reason: 'unjudged=1' });
    expect(decideOn(strictDraft(), 'social: judge rewrite and scores (PR #12)').decision).toBe('needs-judge');
  });
  it('a strict record with facts, supported or not, is not swept again: no loop', () => {
    for (const facts of [{ supported: true, unsupported: '' }, { supported: false, unsupported: 'a date' }]) {
      expect(needsFactsJudge(strictDraft(facts))).toBe(false);
      expect(decideOn(strictDraft(facts), JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
      expect(decideOn(strictDraft(facts), 'social: tree: draft')).toMatchObject({ decision: 'skip', reason: 'already-judged' });
    }
  });
  it('keeps the machinery skip for everything else: an ordinary record, a stamp, a poll stamp', () => {
    expect(decideOn(judged, JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(strictDraft(), 'social: tree-auto approval stamp (PR #12)')).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(strictDraft(), 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #12)', POLL_STAMP_EMAIL)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(needsFactsJudge({ ...strictDraft(), approval: { v: 5 } })).toBe(false);
  });
  it('the sweep dispatches it with the identities the judge accepts', () => {
    expect(JUDGE_DISPATCHERS).toContain('github-actions[bot]');
    expect(TREE_COMMIT_AUTHORS).toContain('github-actions[bot]');
    expect(TREE_DISPATCHERS).toContain('sffan15-sys');
    const routes = { ...world({ contents: { 'social/queue/a.json': strictDraft() as object }, head: { commit: { message: JUDGE_SUBJECT, author: { email: MACHINERY_EMAIL }, committer: { date: HEAD_DATE } } } }), [`repos/${REPO}/pulls?state=open&per_page=100&page=1`]: [{ number: 12, head: { ref: 'tree/draft/day-12' }, labels: [{ name: 'social-draft' }] }], [`repos/${REPO}/actions/workflows/social-draft-judge.yml/runs?per_page=50`]: { workflow_runs: [] } };
    const calls: string[][] = [];
    sweep({ repo: REPO, dispatch: true, ghApi: fakeApi(routes), gh: (a: string[]) => void calls.push(a), log: () => {} });
    expect(calls).toEqual([['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', 'pr=12']]);
  });
});

// docs/decisions.md 2026-12-23: a draft the judge held is picked up again while a rewrite can still answer the hold.
// The judge run that follows rewrites first and judges only what it changed (social-draft-judge.yml, pin: rescue).
describe('a held draft with a rewrite left is swept again (docs/decisions.md 2026-12-23)', () => {
  const JUDGE_SUBJECT = 'social: independent judge scores (PR #12)';
  const REWRITE_SUBJECT = 'social: judge rewrite and scores (PR #12)';
  const rev = (over: object = {}) => ({ v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {}, ...over });
  const held = (over: Record<string, unknown> = {}, review: object = rev({ engaging: 3 }), judge: object = {}) => {
    const item = { platform: 'x', body: 'caption', scheduledAt: '2026-12-02T22:00:00Z', critique: { v: 1 }, ...over };
    return { ...item, critique: { ...(item.critique as object), judge: { model: JUDGE_MODEL, sig: 'a'.repeat(64), scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: HEAD_DATE, bodyHash: bodyHash(judgedContent(item as never)), review, ...judge } } };
  };
  // The clock is handed in: with the real one these drafts would be "over" two days after their slot.
  const NOW = Date.parse('2026-12-02T11:00:00Z');
  const decideOn = (item: unknown, message: string, { runs = [] as unknown[], rescue = true, email = MACHINERY_EMAIL, now = NOW } = {}) => decidePr({
    repo: REPO, pr: '12', judgeRuns: runs, rescue, now,
    ghApi: fakeApi(world({ contents: { 'social/queue/a.json': item as object }, head: { commit: { message, author: { email }, committer: { date: HEAD_DATE } } } })),
  });
  const after = (conclusion: string) => ({ event: 'workflow_dispatch', display_title: 'social-draft-judge pr=12', head_branch: 'main', created_at: '2026-12-02T10:00:05Z', status: 'completed', conclusion });

  it('is dispatched from our own judge commit, after the first verdict and after a first rewrite', () => {
    expect(decideOn(held(), JUDGE_SUBJECT)).toMatchObject({ decision: 'needs-judge', reason: 'rescue=1' });
    expect(decideOn(held({ critique: { v: 1, rewrite: { round: 1 } } }), REWRITE_SUBJECT)).toMatchObject({ decision: 'needs-judge', reason: 'rescue=1' });
  });
  it('stops when the rewrites are spent, on a duplicate, on a pass, and on an unsigned record: no loop', () => {
    expect(decideOn(held({ critique: { v: 1, rewrite: { round: 2 } } }), REWRITE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held({}, rev({ duplicateHit: 'same source as a posted one', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null })), JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held({}, rev()), JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held({}, rev({ engaging: 3 }), { sig: '' }), JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn({ ...held(), approval: { v: 4 } }, JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
  });
  it('never on a stamp, and never on a head that is not our judge commit: there the held words would be judged twice', () => {
    expect(decideOn(held(), 'social: tree-auto approval stamp (PR #12)')).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held(), 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #12)', { email: POLL_STAMP_EMAIL })).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held(), 'tree: draft', { email: 'x@y' })).toMatchObject({ decision: 'skip', reason: 'already-judged' });
    // The same subject from somebody else is no machinery commit.
    expect(decideOn(held(), JUDGE_SUBJECT, { email: 'x@y' })).toMatchObject({ decision: 'skip', reason: 'already-judged' });
  });
  it('keeps the run cap of a head: one run that finished ends it, one failure gets one retry', () => {
    expect(decideOn(held(), JUDGE_SUBJECT, { runs: [after('success')] })).toMatchObject({ decision: 'skip', reason: 'judge-ran-after-head' });
    expect(decideOn(held(), JUDGE_SUBJECT, { runs: [after('failure')] })).toMatchObject({ decision: 'needs-judge', reason: 'rescue=1' });
    expect(decideOn(held(), JUDGE_SUBJECT, { runs: [after('failure'), after('cancelled')] })).toMatchObject({ decision: 'skip', reason: 'judge-attempts-spent' });
  });
  it('leaves a held draft alone once its time is over: a photo post 48 hours after its slot, a reel at its own deadline', () => {
    const at = (iso: string) => ({ now: Date.parse(iso) });
    expect(decideOn(held(), JUDGE_SUBJECT, at('2026-12-04T21:59:00Z'))).toMatchObject({ decision: 'needs-judge', reason: 'rescue=1' });
    expect(decideOn(held(), JUDGE_SUBJECT, at('2026-12-04T22:00:00Z'))).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decideOn(held({ scheduledAt: 'soon' }), JUDGE_SUBJECT)).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
  });
  it('is off when the switch is: the sweep then leaves a held draft alone and still judges a new one', () => {
    expect(decideOn(held(), JUDGE_SUBJECT, { rescue: false })).toMatchObject({ decision: 'skip', reason: 'machinery-head' });
    expect(decidePr({ repo: REPO, pr: '12', judgeRuns: [], rescue: false, ghApi: fakeApi(world()) }).decision).toBe('needs-judge');
    const routes = { ...world({ contents: { 'social/queue/a.json': held() as object }, head: { commit: { message: JUDGE_SUBJECT, author: { email: MACHINERY_EMAIL }, committer: { date: HEAD_DATE } } } }), [`repos/${REPO}/pulls?state=open&per_page=100&page=1`]: [{ number: 12, head: { ref: 'tree/draft/day-12' }, labels: [{ name: 'social-draft' }] }], [`repos/${REPO}/actions/workflows/social-draft-judge.yml/runs?per_page=50`]: { workflow_runs: [] } };
    const run = (rescue: boolean) => { const calls: string[][] = []; sweep({ repo: REPO, dispatch: true, rescue, now: NOW, ghApi: fakeApi(routes), gh: (a: string[]) => void calls.push(a), log: () => {} }); return calls; };
    expect(run(true)).toEqual([['workflow', 'run', 'social-draft-judge.yml', '--ref', 'main', '-f', 'pr=12']]);
    expect(run(false)).toEqual([]);
  });
});
