import { mkdtempSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
// @ts-expect-error — plain .mjs module, no type declarations
import { announce, client, grant, guard, linkedIssues, list } from './greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import * as rules from './lib/greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { renderBuildTicket } from './lib/build-ticket.mjs';

const REPO = 'o/r';
const RUN = '47731764143';
const bot = (login: string) => ({ login, type: 'Bot' });
const human = (login: string) => ({ login, type: 'User' });

const ticketBody = (over = {}) =>
  renderBuildTicket({
    expected: 'Every era has its own page in search results',
    surface: 'Era pages',
    paths: ['apps/web/app/era/[eraId]/page.tsx', 'packages/shared/src/eras.ts'],
    estimatedLines: 90,
    austinScopeConfirmed: true,
    acceptanceCriteria: ['Each era page has its own title'],
    source: 'review',
    sourceContext: "**From Marjorie's weekly growth review** — #7507 / era-pages",
    ...over,
  });
const ticket = (over = {}) => ({
  number: 8001,
  title: 'Give each era its own page',
  state: 'open',
  user: bot('claude[bot]'),
  labels: [{ name: 'marjorie-filed' }, { name: 'desk:build' }, { name: 'enhancement' }],
  created_at: '2026-12-14T01:55:00Z',
  body: ticketBody(),
  ...over,
});
const run = (over = {}) => ({
  id: Number(RUN),
  path: '.github/workflows/routine-marjorie-weekly-review.yml',
  head_branch: 'main',
  event: 'schedule',
  created_at: '2026-12-14T01:50:00Z',
  repository: { full_name: REPO },
  head_repository: { full_name: REPO },
  ...over,
});
const note = (over = {}) => ({
  user: bot('github-actions[bot]'),
  created_at: '2026-12-14T02:01:00Z',
  updated_at: '2026-12-14T02:01:00Z',
  body: rules.renderGreenlight(RUN),
  ...over,
});
const said = (login: string, body: string, created_at = '2026-12-14T03:00:00Z') => ({ user: human(login), body, created_at, updated_at: created_at });
const record = (issue = ticket(), over = {}) => ({ v: 1, run: RUN, granted_at: '2026-12-14T02:00:00Z', tickets: [{ issue: issue.number, sha256: rules.ticketHash(issue) }], ...over });
const roles = { owner: 'admin', stranger: 'read' };
const verify = (over = {}) => rules.verifyGreenlight({ issue: ticket(), comments: [note()], run: run(), record: record(), roles, repo: REPO, ...over });

describe('a real greenlight', () => {
  it('counts', () => expect(verify()).toEqual({ ok: true, problems: [] }));
  it('counts for a medium ticket and for the daily brief', () => {
    const medium = ticket({ body: ticketBody({ austinScopeConfirmed: false }) });
    expect(medium.body).toContain('size=medium');
    expect(verify({ issue: medium, record: record(medium) }).ok).toBe(true);
    expect(verify({ run: run({ path: '.github/workflows/routine-marjorie-brief.yml', event: 'workflow_dispatch' }) }).ok).toBe(true);
  });
  it('is not stopped by a stranger or by another bot commenting', () => {
    expect(verify({ comments: [note(), said('stranger', 'no, stop'), { ...said('x', 'claiming'), user: bot('claude[bot]') }] }).ok).toBe(true);
  });
});

describe('imitated greenlights never count', () => {
  const exact = rules.renderGreenlight(RUN);
  it.each([
    ['a stranger copying the comment', said('stranger', exact)],
    ['the owner account, which many agents share', said('owner', exact)],
    ['another routine', note({ user: bot('claude[bot]') })],
    ['a user named like the bot', note({ user: { login: 'github-actions[bot]', type: 'User' } })],
    ['an edited comment', note({ updated_at: '2026-12-14T02:05:00Z' })],
    ['extra text around it', note({ body: `fyi\n${exact}` })],
    ['the bare marker', note({ body: exact.split('\n')[1] })],
    ['a quoted one', note({ body: exact.replace(/^/gm, '> ') })],
    ['the old approval phrase', note({ body: 'Plan approved' })],
  ])('%s', (_name, comment) => {
    expect(verify({ comments: [comment] })).toEqual({ ok: false, problems: ['no greenlight'] });
  });
  it('a bot comment is worthless without the record inside her run', () => {
    expect(verify({ record: null }).ok).toBe(false);
    expect(verify({ record: record(ticket(), { run: '999999999' }) }).ok).toBe(false);
    expect(verify({ record: record(ticket({ number: 8002 })) }).ok).toBe(false);
    expect(verify({ record: record(ticket(), { tickets: [...record().tickets, ...record().tickets] }) }).ok).toBe(false);
  });
  it.each([
    ['another workflow', { path: '.github/workflows/routine-tree-ask.yml' }],
    ['her chat', { path: '.github/workflows/routine-marjorie-chat.yml' }],
    ['a branch', { head_branch: 'evil' }],
    ['a fork', { head_repository: { full_name: 'evil/r' } }],
    ['a pull request', { event: 'pull_request' }],
    ['a different run', { id: 5 }],
    ['a run that began after the ticket', { created_at: '2026-12-14T01:56:00Z' }],
  ])('refuses a run from %s', (_name, over) => expect(verify({ run: run(over) }).ok).toBe(false));
  it('refuses a ticket filed after the record was written', () => {
    const late = ticket({ created_at: '2026-12-14T02:00:01Z' });
    expect(verify({ issue: late, record: record(late) }).ok).toBe(false);
  });
});

describe('after the greenlight', () => {
  it('any edit to the title or body voids it', () => {
    expect(verify({ issue: ticket({ title: 'Give each era its own page!' }) }).problems).toContain('the ticket was edited after the greenlight');
    expect(verify({ issue: ticket({ body: `${ticketBody()} ` }) }).ok).toBe(false);
  });
  it('any owner comment wins, before or after, whatever it says', () => {
    for (const body of ['no', 'looks good', 'Plan approved']) expect(verify({ comments: [note(), said('owner', body)] }).ok).toBe(false);
    expect(verify({ comments: [said('owner', 'mine', '2026-12-14T01:56:00Z'), note()] }).ok).toBe(false);
  });
  it('an unknown commenter role holds it', () => expect(verify({ comments: [note(), said('who', 'hi')] }).ok).toBe(false));
  it('closing it or a hold label stops it', () => {
    expect(verify({ issue: ticket({ state: 'closed' }) }).ok).toBe(false);
    for (const name of rules.HOLD_LABELS) expect(verify({ issue: ticket({ labels: [...ticket().labels, { name }] }) }).ok).toBe(false);
  });
});

describe('ticket limits', () => {
  const bad = (over: object) => rules.ticketProblems(ticket(over)).length > 0;
  it('needs the routine account as author and both labels', () => {
    expect(bad({ user: human('stranger') })).toBe(true);
    expect(bad({ user: bot('github-actions[bot]') })).toBe(true);
    expect(bad({ labels: [{ name: 'desk:build' }] })).toBe(true);
    expect(bad({ pull_request: {} })).toBe(true);
  });
  it('refuses tickets built from a submission, an alert or a hand-written body', () => {
    expect(bad({ body: ticketBody({ source: 'issue', sourceContext: '**From a site submission** — #12' }) })).toBe(true);
    expect(bad({ body: 'Do it. size=small' })).toBe(true);
    expect(bad({ body: ticketBody().replaceAll('small', 'large') })).toBe(true);
  });
  it.each(['scripts/x.mjs', '.github/workflows/ci.yml', 'docs/guide.md', 'apps/web/app/api/x/route.ts', 'apps/web/package.json', 'packages/db/src/migrations/1.ts', 'apps/worker/src/a.ts', 'apps/web/lib/auth.ts'])('refuses %s', (p) => {
    expect(bad({ body: ticketBody({ paths: ['apps/web/app/page.tsx', p] }) })).toBe(true);
  });
  it.each([
    'Purchase a better font licence',
    'Costs $20 a month',
    'Sign up for a search console account',
    'Create a new Bluesky account',
    'Delete old user submissions from the database',
    'Drop the unused table',
    'Read the API key at build time',
    'Print the service_role credential',
    'Needs a migration first',
  ])('refuses a ticket that says: %s', (expected) => expect(bad({ body: ticketBody({ expected }) })).toBe(true));
  it('does not trip on ordinary site wording', () => {
    expect(rules.ticketProblems(ticket({ title: 'Use the accent colour token and structured data on album pages', body: ticketBody({ expected: 'Remove the duplicate heading and add schema markup' }) }))).toEqual([]);
  });
});

describe('agent request', () => {
  const entry = { issue: 8001, ...Object.fromEntries(rules.CONFIRMATIONS.map((k: string) => [k, true])) };
  const read = (tickets: unknown, v = 1) => rules.readRequest(JSON.stringify({ v, tickets })).issues;
  it('takes only complete entries', () => {
    expect(read([entry])).toEqual([8001]);
    for (const k of rules.CONFIRMATIONS) expect(read([{ ...entry, [k]: 'true' }])).toEqual([]);
    expect(read([{ ...entry, issue: '8001; rm' }])).toEqual([]);
    expect(read([entry], 2)).toEqual([]);
    expect(read(Array.from({ length: 7 }, (_, i) => ({ ...entry, issue: i + 1 })))).toEqual([]);
    expect(rules.readRequest('{oops').issues).toEqual([]);
    expect(rules.readRequest('null').issues).toEqual([]);
  });
});

describe('diff fence', () => {
  it('holds files outside the fence, renames out of it, and big or unreadable diffs', () => {
    const ok = { filename: 'apps/web/app/page.tsx', additions: 10, deletions: 2 };
    expect(rules.diffProblems([ok])).toEqual([]);
    expect(rules.diffProblems([])).not.toEqual([]);
    expect(rules.diffProblems([ok, { filename: 'scripts/a.mjs', additions: 1 }])).not.toEqual([]);
    expect(rules.diffProblems([{ ...ok, previous_filename: 'scripts/a.mjs' }])).not.toEqual([]);
    expect(rules.diffProblems([{ ...ok, additions: 151 }])).not.toEqual([]);
  });
});

describe('commands', () => {
  const home = process.cwd();
  beforeEach(() => process.chdir(mkdtempSync(join(tmpdir(), 'greenlight-test-'))));
  afterEach(() => process.chdir(home));
  const entry = { issue: 8001, ...Object.fromEntries(rules.CONFIRMATIONS.map((k: string) => [k, true])) };
  const now = new Date('2026-12-14T02:00:00Z');

  function fake({ issue = ticket(), comments = [] as unknown[], prs = [] as unknown[], merged = [] as unknown[], files = [] as unknown[], rec = record() as unknown, fail = '' } = {}) {
    const writes: string[][] = [];
    const gh = vi.fn((args: string[]) => {
      const call = args.join(' ');
      if (fail && call.includes(fail)) throw new Error('HTTP 500');
      const json = (v: unknown) => JSON.stringify(v);
      if (args[0] === 'run') {
        writeFileSync(join(args[args.indexOf('--dir') + 1], 'record.json'), json(rec));
        return '';
      }
      if (args[0] !== 'api') {
        writes.push(args);
        return '';
      }
      const p = args.at(-1)!.replace(`repos/${REPO}/`, '');
      if (p.startsWith('issues?')) return json([[issue]]);
      if (/^issues\/\d+\/comments/.test(p)) return json([p.startsWith('issues/8001/') ? comments : []]);
      if (/^issues\/\d+$/.test(p)) return json(issue);
      if (p.startsWith('actions/runs/')) return json(run());
      if (p.startsWith('collaborators/')) return json({ role_name: p.includes('/owner/') ? 'admin' : 'read' });
      if (p.startsWith('pulls?state=open')) return json([prs]);
      if (p.startsWith('pulls?state=closed')) return json(merged);
      if (/^pulls\/\d+\/files/.test(p)) return json([files]);
      throw new Error(`unexpected ${call}`);
    });
    return { api: client({ repo: REPO, gh }), writes };
  }
  const request = () => {
    mkdirSync('.scratch/out', { recursive: true });
    writeFileSync('.scratch/out/greenlight.json', JSON.stringify({ v: 1, tickets: [entry] }));
  };
  const log = () => {};
  const listed = () => JSON.parse(readFileSync('.scratch/marjorie-greenlit.json', 'utf8')).greenlit.map((t: { issue: number }) => t.issue);

  it('grant, announce and list agree end to end', () => {
    request();
    const first = fake();
    grant({ api: first.api, runId: RUN, now, log });
    expect(first.writes).toEqual([]);
    announce({ api: first.api, runId: RUN, log });
    expect(first.writes).toHaveLength(1);
    const rec = JSON.parse(readFileSync('.scratch/greenlight/record.json', 'utf8'));
    list({ api: fake({ comments: [note({ body: first.writes[0].at(-1) })], rec }).api, log });
    expect(listed()).toEqual([8001]);
  });
  it('grant writes nothing when refused, when a lookup fails, or with no request', () => {
    grant({ api: fake().api, runId: RUN, now, log });
    request();
    grant({ api: fake({ comments: [said('owner', 'wait')] }).api, runId: RUN, now, log });
    grant({ api: fake({ fail: 'comments' }).api, runId: RUN, now, log });
    expect(existsSync('.scratch/greenlight/record.json')).toBe(false);
  });
  it.each(['issues?', 'comments', 'actions/runs', 'run download'])('list is empty when "%s" fails', (fail) => {
    list({ api: fake({ comments: [note()], fail }).api, log });
    expect(listed()).toEqual([]);
  });
  it('a role lookup failure holds the ticket', () => {
    list({ api: fake({ comments: [note(), said('stranger', 'hi')], fail: 'collaborators' }).api, log });
    expect(listed()).toEqual([]);
  });

  const pr = (over = {}) => ({ number: 9001, head: { ref: 'austin/issue-8001', repo: { full_name: REPO } }, body: 'Closes #8001', labels: [], auto_merge: {}, ...over });
  const inside = [{ filename: 'apps/web/app/page.tsx', additions: 5, deletions: 0 }];
  const runGuard = (over: object) => {
    const f = fake(over);
    const code = guard({ api: f.api, since: '2026-12-14T04:00:00Z', log });
    return { code, verbs: f.writes.map((w) => w.slice(0, 2).join(' ') + (w.includes('--disable-auto') ? ' off' : '')) };
  };
  const heldVerbs = ['pr merge off', 'pr edit', 'pr comment'];
  it('guard leaves a valid build alone', () => expect(runGuard({ comments: [note()], prs: [pr()], files: inside })).toEqual({ code: 0, verbs: [] }));
  it('guard holds a vetoed, unapproved, out-of-fence or uncheckable build', () => {
    for (const over of [
      { comments: [note(), said('owner', 'stop')], files: inside },
      { comments: [said('stranger', rules.renderGreenlight(RUN))], files: inside },
      { comments: [note()], files: [{ filename: 'scripts/a.mjs', additions: 1 }] },
      { comments: [note()], files: inside, fail: 'issues/8001/comments' },
    ])
      expect(runGuard({ prs: [pr()], ...over })).toEqual({ code: 1, verbs: heldVerbs });
  });
  it('guard respects the owner\'s own approval and small bugs, and ignores forks', () => {
    expect(runGuard({ comments: [said('owner', 'Plan approved')], prs: [pr()] }).code).toBe(0);
    expect(runGuard({ issue: ticket({ labels: [{ name: 'marjorie-filed' }, { name: 'desk:build' }, { name: 'bug' }] }), prs: [pr()] }).code).toBe(0);
    expect(runGuard({ prs: [pr({ head: { ref: 'austin/issue-8001', repo: { full_name: 'evil/r' } } })] }).code).toBe(0);
  });
  it('guard reports a build that merged first, and a closed ticket alone is not a fault', () => {
    const done = pr({ merged_at: '2026-12-14T05:00:00Z', auto_merge: null });
    const closed = ticket({ state: 'closed' });
    expect(runGuard({ issue: closed, merged: [done], comments: [note()], files: inside }).code).toBe(0);
    expect(runGuard({ issue: closed, merged: [done] })).toEqual({ code: 1, verbs: ['pr comment'] });
  });
  it('finds the ticket from the branch as well as the body', () => {
    expect(linkedIssues(pr({ body: 'no reference' }))).toEqual([8001]);
    expect(linkedIssues(pr({ body: 'Fixes #12' }))).toEqual([8001, 12]);
  });
});

describe('workflow wiring', () => {
  type Step = { run?: string; uses?: string; with?: Record<string, string> };
  type Job = { needs?: string | string[]; if?: string; uses?: string; with?: Record<string, string>; permissions?: Record<string, string>; steps: Step[] };
  const jobs = (f: string) => parse(readFileSync(`.github/workflows/${f}`, 'utf8')).jobs as Record<string, Job>;
  const pinned = (j: Job) => expect(j.steps[0]).toMatchObject({ uses: expect.stringContaining('actions/checkout@'), with: { ref: 'main' } });

  it.each(['routine-marjorie-weekly-review.yml', 'routine-marjorie-brief.yml'])('%s records before it comments, from main, before the desk starts', (f) => {
    expect(rules.GREENLIGHT_RUNS).toContain(`.github/workflows/${f}`);
    const { greenlight, 'start-build-desk': desk } = jobs(f);
    pinned(greenlight);
    expect(greenlight.needs).toBe('run');
    expect(greenlight.steps.map((s) => s.run ?? s.with?.name).slice(-3)).toEqual(['node scripts/marjorie/greenlight.mjs grant', rules.ARTIFACT, 'node scripts/marjorie/greenlight.mjs announce']);
    expect(desk.needs).toEqual(['run', 'greenlight']);
  });
  it.each(['routine-kevin-daily-desk.yml', 'routine-austin-build.yml'])('%s gets its list from a plain read-only job', (f) => {
    const { greenlit, run: agent } = jobs(f);
    pinned(greenlit);
    expect(greenlit.permissions).toEqual({ contents: 'read', issues: 'read', actions: 'read' });
    expect(agent.needs).toBe('greenlit');
    expect(agent.with?.pre_run_artifact).toBe(greenlit.steps.at(-1)!.with!.name);
  });
  it('the guard runs after Austin even when his run fails', () => {
    const guardJob = jobs('routine-austin-build.yml')['greenlight-guard'];
    pinned(guardJob);
    expect(guardJob.needs).toBe('run');
    expect(guardJob.if).toContain('always()');
    expect(guardJob.steps.at(-1)!.run).toBe('node scripts/marjorie/greenlight.mjs guard');
  });
});
