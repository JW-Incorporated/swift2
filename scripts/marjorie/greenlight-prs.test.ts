// Build PRs from Marjorie's tickets: what is held, what lands (#7505). One block
// per finding of the 2026-12-12 security review.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import * as cli from './greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { linkedIssues } from './lib/greenlight-prs.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import * as rules from './lib/greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { renderBuildTicket } from './lib/build-ticket.mjs';

const REPO = 'o/r';
const RUN = '47731764143';
const SHA = 'a'.repeat(40);
const bot = (login: string) => ({ login, type: 'Bot' });
const owner = { login: 'owner', type: 'User' };
const stranger = { login: 'stranger', type: 'User' };
const CARD = 'packages/ui/src/reader/era/MomentCard.tsx';
const label = (...names: string[]) => names.map((name) => ({ name }));
const ticket = (over = {}) => ({
  number: 8001,
  title: 'Give each card a clear heading',
  state: 'open',
  user: bot('claude[bot]'),
  labels: label('marjorie-filed', 'desk:build', 'enhancement'),
  created_at: '2026-12-14T01:55:00Z',
  body: renderBuildTicket({ expected: 'Every card has a heading', surface: 'Cards', paths: [CARD], estimatedLines: 90, austinScopeConfirmed: true, acceptanceCriteria: ['Each card has a heading'], source: 'review', sourceContext: "**From Marjorie's weekly growth review** — #7507 / cards" }),
  ...over,
});
const said = (user: object, body: string, t = '2026-12-14T03:00:00Z') => ({ user, body, created_at: t, updated_at: t });
const note = said(bot('github-actions[bot]'), rules.renderGreenlight(RUN), '2026-12-14T02:01:00Z');
const relay = said(bot('claude[bot]'), 'Founder approved this in Discord: https://discord.com/channels/1/2/123456789012345678\nPlan approved — ready for the build lane.\n<!-- marjorie-approval: 123456789012345678 -->', '2026-12-14T03:30:00Z');
const code = (filename: string, text = "export const label = 'Moment';", over = {}) => ({ filename, status: 'modified', additions: text.split('\n').length, deletions: 0, patch: `@@ -1 +1 @@\n${text.replace(/^/gm, '+')}` as string | undefined, text, mode: '100644', ...over });
const good = [code(CARD)];
const outside = [code('.github/workflows/ci.yml'), code('scripts/social/any.mjs')];
const pull = (over = {}) => ({ number: 9001, created_at: '2026-12-14T04:30:00Z', head: { ref: 'austin/issue-8001', sha: SHA, repo: { full_name: REPO } }, body: 'Closes #8001', labels: [] as object[], auto_merge: null as object | null, draft: false, mergeable_state: 'clean', ...over });
const green = ['build', 'parity-gate'].map((name) => ({ name, status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }));

type World = { issue?: object; comments?: object[]; prs?: object[]; merged?: object[]; files?: ReturnType<typeof code>[]; thread?: object[]; reviews?: object[]; inline?: object[]; events?: object[]; checks?: object[]; fail?: string; fresh?: object; later?: object; truncated?: boolean };
function world({ issue = ticket(), comments = [note], prs = [pull()], merged = [], files = good, thread = [], reviews = [], inline = [], events = [], checks = green, fail = '', fresh = {}, later = {}, truncated = false }: World = {}) {
  const writes: string[][] = [];
  let reads = 0;
  const present = files.filter((f) => f.status !== 'removed');
  const gh = (args: string[]) => {
    const call = args.join(' ');
    if (fail && call.includes(fail)) throw new Error('HTTP 500');
    const j = (v: unknown) => JSON.stringify(v);
    if (args[0] !== 'api') {
      writes.push(args);
      return '';
    }
    const p = args.at(-1)!.replace(`repos/${REPO}/`, '');
    if (p.startsWith('issues/9001/events')) return j([events]);
    if (p.startsWith('issues/8001/events')) return j([[{ event: 'labeled', label: { name: 'marjorie-filed' }, actor: bot('claude[bot]') }]]);
    if (p.startsWith('issues/8001/comments')) return j([comments]);
    if (p.startsWith('issues/9001/comments')) return j([thread]);
    if (p.startsWith('pulls/9001/reviews')) return j([reviews]);
    if (p.startsWith('pulls/9001/comments')) return j([inline]);
    if (p.startsWith('pulls/9001/files')) return j([files]);
    if (p === 'pulls/9001') return j({ ...((prs[0] ?? merged[0]) as object), ...fresh, ...(reads++ ? later : {}) });
    if (p === 'issues/8001') return j(issue);
    if (p.startsWith('actions/runs/')) return j({ id: Number(RUN), path: rules.GREENLIGHT_RUNS[0], head_branch: 'main', head_sha: SHA, event: 'schedule', status: 'completed', created_at: '2026-12-14T01:50:00Z', updated_at: '2026-12-14T02:03:00Z', repository: { full_name: REPO }, head_repository: { full_name: REPO } });
    if (p === 'git/ref/heads/main') return j({ object: { sha: 'b'.repeat(40) } });
    if (p.startsWith('compare/')) return j({ status: 'ahead' });
    if (p.startsWith('collaborators/')) return j({ role_name: p.includes('/owner/') ? 'admin' : 'read' });
    if (p.startsWith('git/trees/')) return j({ truncated, tree: present.map((f, n) => ({ path: f.filename, mode: f.mode, type: f.mode === '160000' ? 'commit' : 'blob', sha: String(n) })) });
    if (p.startsWith('git/blobs/')) return j({ encoding: 'base64', content: Buffer.from(present[Number(p.split('/').at(-1))].text).toString('base64') });
    if (p.includes('/check-runs')) return j({ check_runs: checks });
    if (p.startsWith('pulls?state=open')) return j([prs]);
    if (p.startsWith('pulls?state=closed')) return j(merged);
    throw new Error(`unexpected ${call}`);
  };
  const api = cli.client({ repo: REPO, gh, mergeGh: gh });
  api.record = () => ({ v: 1, run: RUN, granted_at: '2026-12-14T02:00:00Z', tickets: [{ issue: 8001, sha256: rules.ticketHash(ticket()) }] });
  return { api, writes };
}
function act(command: 'guard' | 'land', over: World = {}) {
  const w = world(over);
  const lines: string[] = [];
  const exit = cli[command]({ api: w.api, since: '2026-12-14T04:00:00Z', log: (l: string) => lines.push(l) });
  const verbs = w.writes.map((a) => a.slice(0, 2).join(' ') + (a.includes('--disable-auto') ? ' off' : a.includes('--add-label') ? ' hold' : ''));
  return { exit, verbs, lines, writes: w.writes };
}
const held = (over: World) => expect(act('guard', over)).toMatchObject({ exit: 1, verbs: expect.arrayContaining(['pr edit hold']) });
const bug = ticket({ labels: label('marjorie-filed', 'desk:build', 'bug') });

describe('1. the fence', () => {
  it('leaves a display change alone', () => expect(act('guard')).toMatchObject({ exit: 0, verbs: [] }));
  it.each([
    'apps/web/proxy.ts', 'apps/web/lib/security-headers.mjs', 'apps/web/app/layout.tsx', 'apps/web/pages/api/export.ts', 'apps/web/lib/supabase-server.ts',
    'apps/web/app/privacy/page.tsx', 'packages/ui/src/reader/legal/lib/legal-terms.ts', 'packages/ui/src/reader/merch/MerchCard.tsx', 'packages/ui/src/reader/moment/lib/shop.ts',
    'apps/web/components/longlive/WebNotificationSettings.tsx', 'packages/ui/src/reader/era/eras.generated.ts', 'packages/ui/src/reader/era/vitest.config.ts', 'packages/ui/package.json',
    'packages/ui/scripts/build.mjs', 'packages/core/src/devices.ts', 'apps/web/brand-new-folder/x.tsx', 'packages/ui/src/reader/era/../legal/Byline.tsx', 'PACKAGES/ui/src/reader/era/A.tsx',
  ])('holds %s', (p) => held({ files: [code(p)] }));
  it('holds a symlink, a submodule, an executable and anything it cannot read in full', () => {
    for (const mode of ['120000', '160000', '100755']) held({ files: [code(CARD, 'x', { mode })] });
    held({ truncated: true });
    held({ files: [code(CARD, 'x', { patch: undefined })] });
  });
  it.each([
    'const k = process.env.KEY;', "const k = process['env'].KEY;", 'const { env } = process;', 'import.meta.env.X', "'use server';", "import 'server-only';", "import { cookies } from 'next/headers';",
    '<script src="/x.js" />', "import Script from 'next/script';", '<iframe title="x" />', '<p dangerouslySetInnerHTML={{ __html: x }} />', 'el.innerHTML = x;', 'eval(x)', 'new Function(x)',
    "fetch('/x')", 'navigator.sendBeacon(x)', 'new WebSocket(x)', "globalThis['fe' + 'tch'](x)", "window['x'](y)", "db.from('rows')", 'rows.insert(x)', 'document.cookie', "import { x } from '@/lib/supabase-server';",
    "const u = 'https://cdn.example.net/t.js';", "const u = '//cdn.example.net/t.js';", '<a href="javascript:x" />', "import fs from 'node:fs';", "require('fs')", 'import(name)', '\\u0066etch(x)',
  ])('holds a line with %s', (line) => held({ files: [code(CARD, line)] }));
  it('holds a file that already does one of those things, or a change that removes it', () => {
    held({ files: [code(CARD, "fetch('/x')\nexport const a = 1;", { patch: '@@ -2 +2 @@\n+export const a = 1;' })] });
    held({ files: [code(CARD, 'export const a = 1;', { patch: '@@ -1 +1 @@\n-if (!process.env.ON) return;\n+export const a = 1;' })] });
  });
  it('holds a sixth file and line 151, and allows five files and 150 lines', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => code(`packages/ui/src/reader/era/A${i}.tsx`));
    held({ files: many(6) });
    expect(act('guard', { files: many(5) }).exit).toBe(0);
    held({ files: [code(CARD, 'x', { additions: 100, deletions: 51 })] });
    expect(act('guard', { files: [code(CARD, 'x', { additions: 100, deletions: 50 })] }).exit).toBe(0);
  });
  it('holds a file moved in from outside, and an import of sensitive code', () => {
    held({ files: [code(CARD, 'x', { status: 'renamed', previous_filename: 'scripts/x.ts' })] });
    held({ files: [code(CARD, "import { adapter } from '@/lib/host-adapter';")] });
  });
  it('holds a deleted test', () => held({ files: [code('packages/ui/src/reader/era/A.test.tsx', 'x', { status: 'removed' })] }));
});

describe('2. the word screen', () => {
  const problems = (expected: string) => rules.ticketProblems(ticket({ body: ticket().body.replace('Every card has a heading', expected) }));
  it.each(['Log OPENAI_API_KEY', 'Read process.env.STRIPE_SECRET_KEY', 'Use SUPABASE_DB_URL', 'Show stripeSecretKey', 'Add THE_ACCESS_TOKEN', 'Erase old rows', 'erasing user accounts'])('refuses: %s', (s) => expect(problems(s)).not.toEqual([]));
  it.each(['List all 12 eras so users can jump between them', 'Show the eras in a table of rows', 'Eras Tour records get a title'])('allows: %s', (s) => expect(problems(s)).toEqual([]));
});

describe("3. the owner's word wins", () => {
  const no = said(owner, 'No. Do not build this.');
  it('over a later relay from a bot, on the ticket or the PR', () => {
    held({ comments: [note, no, relay], files: outside });
    held({ comments: [no, relay] });
    held({ comments: [note, relay], thread: [no] });
  });
  it('on the PR thread in any form', () => {
    held({ thread: [no] });
    held({ reviews: [{ user: owner, body: '', state: 'CHANGES_REQUESTED', submitted_at: '2026-12-14T05:00:00Z' }] });
    held({ inline: [said(owner, 'why this?')] });
  });
  it('for a small bug too, once the PR exists or in plain words before it', () => {
    held({ issue: bug, comments: [said(owner, 'Stop, I changed my mind')] });
    held({ issue: bug, comments: [], thread: [said(owner, 'hmm')] });
    held({ issue: bug, comments: [said(owner, 'not like this', '2026-12-14T05:00:00Z')] });
    held({ issue: bug, comments: [said(owner, 'No.'), said(owner, 'the cause is the font', '2026-12-14T03:10:00Z')] });
    expect(act('guard', { issue: bug, comments: [said(owner, 'the cause is the font')] }).exit).toBe(0);
  });
  it('and only the owner can take it back', () => {
    expect(act('guard', { comments: [no, said(owner, 'Plan approved', '2026-12-14T04:00:00Z')], files: outside }).exit).toBe(0);
    held({ comments: [no, said(stranger, 'Plan approved', '2026-12-14T04:00:00Z')] });
    held({ comments: [said(owner, 'Plan approved? No.')] });
  });
  it('a relay alone never carries a change outside the build desk fence', () => {
    held({ comments: [relay], files: outside });
    expect(act('guard', { comments: [relay] }).exit).toBe(0);
  });
});

describe('4. the check runs at the merge', () => {
  it('merges a clean, green build at the commit it checked', () => {
    const { exit, writes } = act('land');
    expect(exit).toBe(0);
    expect(writes).toEqual([['pr', 'merge', '9001', '--repo', REPO, '--squash', '--delete-branch', '--match-head-commit', SHA]]);
  });
  it('never merges when anything is wrong, and holds it', () => {
    for (const over of [{ files: outside }, { comments: [note, said(owner, 'wait')] }, { thread: [said(owner, 'wait')] }, { fail: 'pulls/9001/files' }, { fail: 'issues/8001/comments' }, { fail: 'collaborators', thread: [said(stranger, 'hi')] }]) {
      const { verbs } = act('land', over);
      expect(verbs).not.toContain('pr merge');
      expect(verbs).toContain('pr edit hold');
    }
  });
  it('uses the current head, not the listed one', () => {
    const sha = 'c'.repeat(40);
    expect(act('land', { fresh: { head: { ...pull().head, sha } } }).writes[0].at(-1)).toBe(sha);
  });
  it('waits, without a hold, while the PR is not ready', () => {
    const cases: World[] = [
      { fresh: { mergeable_state: 'blocked' } }, { fresh: { mergeable_state: 'dirty' } }, { fresh: { mergeable_state: 'unknown' } }, { fresh: { draft: true } },
      { fresh: { labels: label('needs-human-review') } }, { fresh: { state: 'closed' } }, { later: { head: { ...pull().head, sha: 'c'.repeat(40) } } }, { later: { labels: label('hold') } }, { checks: green.slice(1) }, { checks: [green[0], { ...green[1], conclusion: 'failure' }] },
      { checks: green.map((c) => ({ ...c, app: { slug: 'evil' } })) }, { reviews: [{ user: bot('codex[bot]'), state: 'CHANGES_REQUESTED', submitted_at: '2026-12-14T05:00:00Z' }] }, { fail: 'check-runs' },
    ];
    for (const over of cases) expect(act('land', over).verbs).toEqual([]);
  });
  it('a hold label always stops it', () => {
    expect(act('land', { prs: [pull({ labels: label('hold') })], events: [{ event: 'labeled', label: { name: 'hold' }, actor: owner }] }).verbs).toEqual([]);
  });
  it('turns off an auto-merge a bot armed, and leaves one a person armed', () => {
    expect(act('guard', { prs: [pull({ auto_merge: { enabled_by: bot('claude[bot]') } })] }).verbs).toEqual(['pr merge off']);
    expect(act('guard', { prs: [pull({ auto_merge: { enabled_by: owner } })] }).verbs).toEqual([]);
  });
  const lift = (actor: object) => [{ event: 'labeled', label: { name: 'hold' }, actor: bot('github-actions[bot]') }, { event: 'unlabeled', label: { name: 'hold' }, actor }];
  const noted = [said(bot('github-actions[bot]'), "Outside Marjorie's greenlight limits (#7505): x")];
  it('puts back a hold a bot or a stranger removed, without repeating the comment', () => {
    for (const actor of [bot('claude[bot]'), stranger]) expect(act('guard', { files: outside, thread: noted, events: lift(actor) })).toMatchObject({ exit: 1, verbs: ['pr edit hold'] });
    const viaApp = lift(owner).map((e) => ({ ...e, performed_via_github_app: { slug: 'claude' } }));
    expect(act('guard', { files: outside, thread: noted, events: viaApp }).verbs).toEqual(['pr edit hold']);
    expect(act('guard', { files: outside, thread: noted, events: lift(owner), fail: 'collaborators' }).verbs).toEqual(['pr edit hold']);
  });
  it('leaves off a hold a person with write access removed, and still never merges it itself', () => {
    expect(act('guard', { files: outside, thread: noted, events: lift(owner) })).toMatchObject({ exit: 0, verbs: [] });
    expect(act('land', { files: outside, thread: noted, events: lift(owner) }).verbs).toEqual([]);
  });
});

describe('5 and 6. which PRs and tickets are covered', () => {
  const head = { ...pull().head, ref: 'austin/cards' };
  it('holds an Austin PR it cannot tie to a ticket', () => {
    held({ prs: [pull({ head, body: 'Implements ticket 8001.' })] });
    held({ prs: [pull({ head: { ...head, ref: 'feature/cards' }, body: '', labels: label('austin-built') })] });
  });
  it('follows a full ticket link', () => held({ prs: [pull({ head, body: `Closes https://github.com/${REPO}/issues/8001` })], files: outside }));
  it('holds a ticket that lost a label', () => {
    held({ issue: ticket({ labels: label('desk:build', 'enhancement') }) });
    held({ issue: ticket({ labels: label('marjorie-filed', 'enhancement') }) });
    held({ issue: ticket({ labels: label('desk:build', 'bug'), body: 'rewritten' }), comments: [] });
  });
  it('needs a greenlight unless the ticket is a bug', () => {
    held({ issue: ticket({ labels: label('marjorie-filed', 'desk:build') }), comments: [] });
    held({ issue: ticket({ labels: label('marjorie-filed', 'desk:build', 'bug', 'enhancement') }), comments: [] });
    expect(act('guard', { issue: bug, comments: [] }).exit).toBe(0);
  });
});

describe('other cases', () => {
  it('ignores forks', () => {
    const head = { ...pull().head, repo: { full_name: 'evil/r' } };
    expect(act('land', { prs: [pull({ head })], files: outside })).toMatchObject({ exit: 0, verbs: [] });
  });
  it('reports a build that merged first, once, and ignores what was said after the merge', () => {
    const done = { ...pull(), merged_at: '2026-12-14T05:00:00Z' };
    const issue = ticket({ state: 'closed' });
    const after = said(owner, 'nice', '2026-12-14T06:00:00Z');
    expect(act('land', { prs: [], merged: [done], issue, comments: [note, after], thread: [after] })).toMatchObject({ exit: 0, verbs: [] });
    expect(act('guard', { prs: [], merged: [done], issue, files: outside })).toMatchObject({ exit: 1, verbs: ['pr comment'] });
    expect(act('guard', { prs: [], merged: [done], issue, files: outside, thread: [said(bot('github-actions[bot]'), "Outside Marjorie's greenlight limits (#7505): x")] }).verbs).toEqual([]);
  });
  it('a held PR is named once, then left quiet, but never left armed', () => {
    const noted = [said(bot('github-actions[bot]'), "Outside Marjorie's greenlight limits (#7505): x")];
    expect(act('guard', { prs: [pull({ labels: label('hold') })], files: outside, thread: noted })).toMatchObject({ exit: 0, verbs: [] });
    expect(act('guard', { prs: [pull({ labels: label('hold'), auto_merge: { enabled_by: owner } })], files: outside, thread: noted }).verbs).toEqual(['pr merge off']);
  });
  it('finds tickets from the branch and the body, in this repo only', () => {
    expect(linkedIssues(pull({ body: 'no reference' }), REPO)).toEqual([8001]);
    expect(linkedIssues(pull({ body: `Fixes #12, closes ${REPO}#13, resolves evil/r#14` }), REPO)).toEqual([8001, 12, 13]);
  });
});

describe('8. log safety', () => {
  it('cannot be made to print a workflow command', () => {
    const { lines, writes } = act('guard', { files: [code(`${CARD}\n::stop-commands::x`)] });
    for (const text of [...lines, ...writes.flat()]) expect(text).not.toMatch(/[\r\n]::/);
    expect(rules.ticketProblems(ticket({ body: ticket().body.replace(CARD, 'scripts/x\n::error::forged') })).join('')).not.toMatch(/[\r\n]/);
  });
});

describe('workflow wiring', () => {
  it('the brief lands builds in a plain job on main, after the agent', () => {
    const job = parse(readFileSync('.github/workflows/routine-marjorie-brief.yml', 'utf8')).jobs['land-builds'];
    expect(job.steps[0].with.ref).toBe('main');
    expect(job.needs).toContain('run');
    expect(job.steps.at(-1).run).toBe('node scripts/marjorie/greenlight.mjs land');
  });
});
