import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { check, client, grant, verify } from './greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { diffProblems, renderGreenlight } from './lib/greenlight.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { renderBuildTicket } from './lib/build-ticket.mjs';

const RUN = { id: 777, path: '.github/workflows/routine-marjorie-weekly-review.yml', head_branch: 'main', event: 'schedule', created_at: '2026-12-13T20:00:00Z' };
const JOBS = [{ jobs: [{ name: 'greenlight', started_at: '2026-12-13T20:30:00Z', completed_at: '2026-12-13T20:31:00Z' }] }];
const ERA = ['apps/web/app/era/[eraId]/page.tsx', 'apps/web/app/era/[eraId]/page.test.tsx', 'apps/web/app/sitemap.ts'];
const bot = (login: string) => ({ login, type: 'Bot' });
const OWNER = { login: 'sffan15-sys', type: 'User' };
const ticketBody = (over = {}) =>
  renderBuildTicket({ expected: 'Each era has a page.', surface: 'Era pages', paths: ERA, estimatedLines: 140, austinScopeConfirmed: true, acceptanceCriteria: ['It renders'], source: 'review', sourceContext: "**From Marjorie's weekly growth review** — #7227 / era-pages", ownerOnly: [], ...over });
const ticket = (over = {}) => ({ number: 10, state: 'open', title: 'Era pages', body: ticketBody(), user: bot('claude[bot]'), created_at: '2026-12-13T20:20:00Z', labels: [{ name: 'marjorie-filed' }, { name: 'desk:build' }], ...over });
const say = (user: object, body: string, at = '2026-12-14T09:00:00Z') => ({ user, body, created_at: at, updated_at: at });
const go = (at = '2026-12-13T20:30:30Z', user = bot('github-actions[bot]')) => say(user, renderGreenlight(777, ticket()), at);
const pull = (over = {}) => ({ number: 50, head: { ref: 'austin/issue-10' }, body: 'Closes #10', labels: [{ name: 'austin-built' }, { name: 'needs-human-review' }], auto_merge: { merge_method: 'squash' }, ...over });
const file = (filename: string, over = {}) => ({ filename, status: 'added', additions: 40, deletions: 0, ...over });

/** A fake `gh`: answers reads from a table, records every write. */
function github({ issue = ticket(), comments = [] as object[], prs = [pull()], files = ERA.map((f) => file(f)) as object[] | Error, prComments = [] as object[], reviews = [] as object[], canDisarm = true } = {}) {
  const writes: string[] = [];
  const gh = (args: string[]) => {
    if (args[0] !== 'api' || args.includes('-X')) {
      writes.push(args.join(' '));
      if (args.includes('--disable-auto')) {
        if (!canDisarm) throw new Error('Resource not accessible by integration');
        prs.forEach((p) => Object.assign(p, { auto_merge: null }));
      }
      return '';
    }
    const p = args.at(-1)!.replace('repos/o/r/', '').replace(/[?&]per_page=100$/, '');
    const answer: Record<string, unknown> = {
      'issues/10': issue, 'issues/10/comments': comments, 'issues/50/comments': prComments, 'pulls?state=open': prs, 'pulls/50': prs[0],
      'pulls/50/files': files, 'pulls/50/reviews': reviews, 'actions/runs/777': RUN, 'actions/runs/777/jobs?filter=all': JOBS,
    };
    if (!(p in answer) || answer[p] instanceof Error) throw new Error(`HTTP 502 ${p}`);
    return JSON.stringify(args.includes('--slurp') ? [answer[p]] : answer[p]);
  };
  return { api: client({ repo: 'o/r', gh }), writes };
}
const quiet = () => {};
const granted = (world: object, over = {}) => {
  const file = join(mkdtempSync(join(tmpdir(), 'greenlight-')), 'greenlight.json');
  writeFileSync(file, '{"v":1,"issues":[10]}');
  const { api, writes } = github(world);
  grant({ api, runId: '777', file, log: quiet, ...over });
  return writes;
};
const verified = (world: object) => verify({ api: github(world).api, number: 10, log: quiet }) === 0;
const checked = (world: object) => {
  const { api, writes } = github(world);
  const code = check({ api, log: quiet });
  return { code, writes, text: writes.join('\n') };
};

describe('the go', () => {
  it('greenlights the era-pages ticket it was approved for', () => {
    expect(granted({})).toEqual([`issue comment 10 --repo o/r --body ${renderGreenlight(777, ticket())}`]);
    expect(verified({ comments: [go()] })).toBe(true);
  });
  it.each([
    ['filed by someone else', { user: { login: 'stranger', type: 'User' } }],
    ['filed before this run', { created_at: '2026-12-13T19:00:00Z' }],
    ['large', { body: ticketBody().replaceAll('small', 'large') }],
    ['over the desk line limit', { body: ticketBody({ estimatedLines: 400 }) }],
    ['marked as spending', { body: ticketBody({ ownerOnly: ['spending'] }) }],
    ['not marked at all', { body: ticketBody({ ownerOnly: undefined }) }],
    ['for an API route', { body: ticketBody({ paths: ['apps/web/app/api/era/route.ts'] }) }],
    ['that names a doc', { body: ticketBody({ paths: ['docs/vision.md'] }) }],
    ['from a site submission', { body: ticketBody().replace('source=review', 'source=issue') }],
    ['on hold', { labels: [...ticket().labels, { name: 'hold' }] }],
  ])('refuses a ticket %s', (_name, over) => {
    const issue = ticket(over);
    expect(granted({ issue })).toEqual([]);
    expect(verified({ issue, comments: [say(bot('github-actions[bot]'), renderGreenlight(777, issue), '2026-12-13T20:30:30Z')] })).toBe(false);
  });
  it('posts nothing while routines are paused, or after the owner has spoken', () => {
    expect(granted({}, { paused: 'true' })).toEqual([]);
    expect(granted({ comments: [say(OWNER, 'No')] })).toEqual([]);
  });
  it('ignores an approval another agent posted', () => {
    expect(verified({ comments: [go(undefined, bot('claude[bot]'))] })).toBe(false);
    expect(verified({ comments: [go('2026-12-13T20:45:00Z')] })).toBe(false); // Actions bot, but outside the job
  });
  it('lapses when the ticket or the comment is edited', () => {
    expect(verified({ issue: ticket({ title: 'Something else' }), comments: [go()] })).toBe(false);
    expect(verified({ comments: [{ ...go(), updated_at: '2026-12-15T00:00:00Z' }] })).toBe(false);
  });
  it('stays stopped by an owner "No" whatever a bot says next', () => {
    const later = say(bot('claude[bot]'), 'Plan approved', '2026-12-15T09:00:00Z');
    expect(verified({ comments: [go(), say(OWNER, 'No'), later] })).toBe(false);
  });
});

describe('the check on the PR', () => {
  it('leaves a good PR armed', () => {
    expect(checked({ comments: [go()] })).toMatchObject({ code: 0, writes: [] });
  });
  it.each([
    ['outside the fence', { files: [file('apps/web/app/api/era/route.ts')] }, 'outside the build desk'],
    ['that also edits a doc', { files: [file(ERA[0]), file('docs/vision.md')] }, 'outside the build desk'],
    ['over 150 lines', { files: [file(ERA[0], { additions: 151 })] }, 'over the desk'],
    ['that cannot be read', { files: new Error() }, 'could not be checked'],
    ['the owner objected to on the ticket', { comments: [go(), say(OWNER, 'No'), say(bot('claude[bot]'), 'Plan approved', '2026-12-15T09:00:00Z')] }, 'the owner has commented'],
    ['the owner objected to on the PR', { prComments: [say(OWNER, 'Not this')] }, 'the owner has commented'],
  ])('holds a PR %s', (_name, world, why) => {
    const { code, writes, text } = checked({ comments: [go()], ...world });
    expect(code).toBe(0);
    expect(writes).toHaveLength(3);
    expect(writes[0]).toBe('pr merge 50 --repo o/r --disable-auto');
    expect(writes[1]).toContain('issues/50/labels -f labels[]=hold');
    expect(text).toContain(why);
    expect(text).not.toMatch(/--squash|--auto\b|--merge\b/);
  });
  it('closes the PR when GitHub will not turn auto-merge off', () => {
    const { code, text } = checked({ comments: [go()], files: [file('package.json')], canDisarm: false });
    expect(code).toBe(1);
    expect(text).toContain('pulls/50 -f state=closed');
  });
  it('leaves every other PR alone', () => {
    const files = [file('.github/workflows/ci.yml', { additions: 900 })];
    expect(checked({ files, comments: [go(undefined, bot('claude[bot]'))] }).writes).toEqual([]); // ordinary bug ticket
    expect(checked({ files, comments: [go(), say(OWNER, 'Plan approved')] }).writes).toEqual([]); // the owner's own go
    expect(checked({ files, comments: [go()], prs: [pull({ head: { ref: 'fix/x' }, labels: [] })] }).writes).toEqual([]); // not Austin's
  });
  it('refuses a deleted test and a file moved out of a place the desk may not touch', () => {
    expect(diffProblems([file(ERA[1], { status: 'removed' })])).toEqual(['deletes a test']);
    expect(diffProblems([file('apps/web/lib/a.ts', { status: 'renamed', previous_filename: 'scripts/a.ts' })])).toHaveLength(1);
  });
});

describe('the prompts', () => {
  const prompt = (name: string) => readFileSync(join(__dirname, '../../docs/agents/runner-prompts', name), 'utf8');
  it('tell every merge sweep that a `hold` label stops a merge, because the check can do no more than add one', () => {
    for (const name of ['marjorie-brief.md', 'marjorie-delta.md', 'marjorie-hermes-daily.md']) expect(prompt(name), name).toMatch(/no [^.]*`hold` label/);
    expect(prompt('austin-run.md')).toContain('On a greenlit ticket never run a direct `gh pr merge`');
  });
});

describe('the workflows', () => {
  const job = (name: string, id: string) => readFileSync(join(__dirname, '../../.github/workflows', name), 'utf8').split(`\n  ${id}:\n`)[1].split(/\n {2}(?:#|\w)/)[0];
  it('runs both plain jobs on main with no token that can merge', () => {
    for (const j of [job('routine-marjorie-weekly-review.yml', 'greenlight'), job('routine-marjorie-brief.yml', 'greenlight'), job('routine-austin-build.yml', 'greenlight-check')]) {
      expect(j).toContain('ref: main');
      expect(j).toContain('contents: read');
      expect(j).not.toMatch(/contents: write|PAT|claude-code-action/);
    }
    expect(job('routine-marjorie-brief.yml', 'greenlight')).toContain('ROUTINES_PAUSED: ${{ vars.ROUTINES_PAUSED }}');
    expect(job('routine-austin-build.yml', 'greenlight-check')).toContain("needs.run.outputs.session != 'skipped'");
  });
});
