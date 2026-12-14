// A reel or a carousel without a message is named once, with the reason and the next step. GitHub and Discord are fakes.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../lib/generated-content.mjs';
import { bodyHash } from './lib/judge-rubric.mjs';
import { judgedContent } from './lib/reel-item.mjs';
import { commentBody, tellWithheld, WAIT_MINUTES } from './withheld-notice.mjs';

const REPO = 'o/r';
const SHA = 'a'.repeat(40);
const NOW = Date.parse('2026-12-13T12:00:00Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const reel = (over: object = {}) => ({ mediaKind: 'reel', reelId: 'r1', body: 'caption', onScreenText: ['one'], video: { sha256: 'b'.repeat(64) }, ...over });
const scored = (item: object, score: number) => ({ ...item, critique: { judge: { bodyHash: bodyHash(judgedContent(item as never)), scores: { onVoice: 5, specific: 5, formula: score, notEmbarrassed: 5 } } } });
type Comment = { user: { login: string }; body: string };

async function run({ items = { r1: reel() } as Record<string, object>, age = WAIT_MINUTES + 1, ref = 'tree/draft/r1', comments = [] as Comment[], status = 204, planAccepted = true, webhook = 'https://discord.test/hook' as string | undefined, failComment = false, broken = false, root = undefined as string | undefined } = {}) {
  const order: string[] = [];
  const lines: { content: string; allowed_mentions: object }[] = [];
  const bodies: string[] = [];
  const logs: string[] = [];
  const routes: Record<string, unknown> = {
    [`repos/${REPO}/pulls?state=open&base=main&per_page=100&page=1`]: [...(broken ? [{ number: 3, head: { sha: SHA } }] : []), { number: 7, head: { sha: SHA } }],
    [`repos/${REPO}/pulls/7`]: { state: 'open', number: 7, user: { login: 'claude[bot]' }, base: { ref: 'main', repo: { full_name: REPO } }, head: { ref, sha: SHA, repo: { full_name: REPO } } },
    [`repos/${REPO}/pulls/7/commits?per_page=100&page=1`]: [{ author: { login: 'claude[bot]' } }],
    [`repos/${REPO}/pulls/7/files?per_page=100&page=1`]: Object.keys(items).map((n) => ({ filename: `social/queue/${n}.json`, status: 'added' })),
    [`repos/${REPO}/commits/${SHA}`]: { commit: { committer: { date: ago(age) } } },
    [`repos/${REPO}/issues/7/comments?per_page=100&page=1`]: comments,
  };
  for (const [n, item] of Object.entries(items)) routes[`repos/${REPO}/contents/social/queue/${n}.json?ref=${SHA}`] = { content: Buffer.from(JSON.stringify(item)).toString('base64') };
  const res = await tellWithheld({
    repo: REPO, webhook, now: NOW, planAccepted, root, log: (l: string) => logs.push(l),
    ghApi: (p: string) => { if (!(p in routes)) throw new Error(`HTTP 404 ${p}`); return routes[p]; },
    gh: (args: string[]) => { if (args[0] === 'api') { order.push(`removed ${args.at(-1)}`); return ''; } order.push('comment'); if (failComment) throw new Error('HTTP 502'); bodies.push(args.at(-1)!); return 'https://github.com/o/r/pull/7#issuecomment-55\n'; },
    fetchImpl: (async (_u: string, init: { body: string }) => { order.push('channel'); lines.push(JSON.parse(init.body)); return { ok: status < 300, status }; }) as never,
  } as never);
  return { res, order, lines, bodies, logs };
}

describe('a reel that gets no message', () => {
  it.each([
    ['the judge never scored it', {}, 'the judge has not scored it', 'social-draft-judge.yml -f pr=7'],
    ['the scores failed', { items: { r1: scored(reel(), 3) } }, 'formula below 4', 'change it and push'],
    ['the judge does not take the branch', { ref: 'feature/reel' }, 'does not take this PR (not-draft-ref)', 'tree/draft/'],
    ['the plan is not accepted', { planAccepted: false }, 'has not accepted the plan', 'docs/social/reels.md'],
  ])('%s: one comment, then one line in the channel', async (_name, over, why, next) => {
    const r = await run(over);
    expect(r.order).toEqual(['comment', 'channel']);
    expect(r.lines[0].content).toContain(why);
    expect(r.lines[0].content).toContain('/pull/7');
    // Nothing the poll could take for a message to approve, or for its own notice.
    expect(r.lines[0].content.split('\n').slice(1)).toEqual(['waiting: PR #7']);
    expect(r.lines[0]).not.toHaveProperty('embeds');
    expect(r.lines[0].allowed_mentions).toEqual({ parse: [] });
    expect(r.bodies[0]).toContain(why);
    expect(r.bodies[0]).toContain(next);
    expect(r.res).toEqual({ told: [7], errors: 0 });
  });
  it('a carousel is named too', async () => {
    const r = await run({ items: { c1: { mediaKind: 'carousel', pieceId: 'carousel-c1', body: 'caption', slides: [], sources: [] } } });
    expect(r.order).toEqual(['comment', 'channel']);
    expect(r.bodies[0]).toContain('`c1`');
  });
  it('several pieces of one PR share one line and one comment', async () => {
    const r = await run({ items: { r1: reel(), r2: reel({ reelId: 'r2' }) } });
    expect(r.order).toEqual(['comment', 'channel']);
    expect(r.lines[0].content).toContain('2 pieces');
    expect(r.bodies[0]).toMatch(/`r1`[\s\S]*`r2`/);
  });
  it('is said once, and again only when the piece or the reason changed', async () => {
    const said = [{ user: { login: 'github-actions[bot]' }, body: (await run()).bodies[0] }];
    expect((await run({ comments: said })).order).toEqual([]);
    expect((await run({ comments: said, items: { r1: reel({ body: 'new caption' }) } })).order).toEqual(['comment', 'channel']);
    expect((await run({ comments: said, items: { r1: scored(reel(), 3) } })).order).toEqual(['comment', 'channel']);
  });
  it('a stranger who copies the marker silences nothing', async () => {
    const body = (await run()).bodies[0];
    expect((await run({ comments: [{ user: { login: 'mallory' }, body }] })).order).toEqual(['comment', 'channel']);
  });
  it('waits for the judge first, but not for a commit dated in the future', async () => {
    expect((await run({ age: WAIT_MINUTES - 1 })).order).toEqual([]);
    expect((await run({ age: -600 })).order).toEqual(['comment', 'channel']);
  });
  it('takes the comment back when the channel did not get the line, so the next run says both', async () => {
    const r = await run({ status: 500 });
    expect(r).toMatchObject({ order: ['comment', 'channel', `removed repos/${REPO}/issues/comments/55`], res: { told: [], errors: 1 } });
    expect(await run({ webhook: '' })).toMatchObject({ order: [], res: { told: [], errors: 1 } });
  });
  it('a PR that takes no comment, as a locked one, gets no line in the channel either', async () => {
    expect(await run({ failComment: true })).toMatchObject({ order: ['comment'], res: { told: [], errors: 1 }, logs: [expect.stringMatching(/^::warning::/)] });
  });
  it('a PR that cannot be read does not hide the next one', async () => {
    expect(await run({ broken: true })).toMatchObject({ order: ['comment', 'channel'], res: { told: [7], errors: 1 } });
  });
  it.each([
    ['a reel that passed', { r1: scored(reel(), 5) }],
    ['a photo', { r1: { platform: 'instagram', body: 'caption' } }],
  ])('says nothing about %s', async (_name, items) => {
    expect((await run({ items })).order).toEqual([]);
  });
  it('the marker holds no text from the draft', () => {
    expect(commentBody([{ name: 'r1', key: 'c'.repeat(16), why: 'w', next: 'n' }] as never)).toContain(`<!-- social-withheld: ${'c'.repeat(16)} -->`);
  });
});

describe('an approved piece that went nowhere', () => {
  const approved = (over: object = {}) => reel({ approval: { v: 5, pr: 7 }, targets: ['instagram', 'facebook'], timing: 'dated', scheduledAt: ago(600), expiresAt: ago(-600), ...over });
  const checkout = (files: Record<string, object>) => {
    const root = mkdtempSync(join(tmpdir(), 'unsent-'));
    for (const dir of ['queue', 'posted', 'failed']) mkdirSync(join(root, 'social', dir), { recursive: true });
    for (const [file, item] of Object.entries(files)) writeFileSync(join(root, 'social', file), JSON.stringify(item));
    return root;
  };
  const none = { p1: { platform: 'instagram', body: 'caption' } };
  const failed = (over: object = {}) => approved({ platform: 'facebook', failedAt: ago(60), lastError: 'stale: retired unposted', ...over });

  it('an open PR is named once after the wait, and at once when the time ran out', async () => {
    expect((await run({ items: { r1: approved() }, age: WAIT_MINUTES - 1 })).order).toEqual([]);
    const r = await run({ items: { r1: approved() } });
    expect(r.order).toEqual(['comment', 'channel']);
    expect(r.lines[0].content).toMatch(/^Not posted `r1` in PR #7: it was approved, but its PR is not merged/);
    const over = { items: { r1: approved({ expiresAt: ago(1) }) }, age: 5 };
    expect((await run(over)).bodies[0]).toContain('not merged in time');
    expect((await run({ ...over, comments: [{ user: { login: 'github-actions[bot]' }, body: r.bodies[0] }] })).order).toEqual([]);
  });
  it('one given up on a platform is named on the PR that brought it, once', async () => {
    const root = checkout({ 'failed/r1--facebook.json': failed() });
    const r = await run({ items: none, root });
    expect(r.order).toEqual(['comment', 'channel']);
    expect(r.lines[0].content).toContain('not sent on facebook: stale: retired unposted');
    expect((await run({ items: none, root, comments: [{ user: { login: 'github-actions[bot]' }, body: r.bodies[0] }] })).order).toEqual([]);
  });
  it('one that nobody could confirm is not called unsent', async () => {
    const r = await run({ items: none, root: checkout({ 'failed/r1--facebook.json': failed({ unconfirmed: true }) }) });
    expect(r.lines[0].content).toContain('nobody can tell whether it is live on facebook');
  });
  it('one left in the queue after its time is named, unless every platform has its record', async () => {
    const late = { 'queue/r1.json': approved({ expiresAt: ago(WAIT_MINUTES + 1) }) };
    expect((await run({ items: none, root: checkout(late) })).lines[0].content).toContain('still in the queue');
    const settled = { ...late, 'posted/r1--instagram.json': approved({ platform: 'instagram' }), 'posted/r1--facebook.json': approved({ platform: 'facebook' }) };
    expect((await run({ items: none, root: checkout(settled) })).order).toEqual([]);
  });
  it.each([
    ['an old failure', { 'failed/r1--facebook.json': failed({ failedAt: '2026-11-01T00:00:00Z' }) }],
    ['a photo', { 'failed/p.json': { platform: 'x', body: 'b', approval: { v: 4, pr: 7 }, failedAt: ago(60) } }],
    ['one that is still due', { 'queue/r1.json': approved() }],
  ])('says nothing about %s', async (_name, files) => {
    expect((await run({ items: none, root: checkout(files) })).order).toEqual([]);
  });
});

describe('the workflows', () => {
  const wf = (name: string) => parse(readFileSync(join(ROOT, '.github', 'workflows', name), 'utf8'));
  it('the notice runs beside the poll, from main, and can neither delay it nor turn it red', () => {
    const { poll, withheld } = wf('social-approval-poll.yml').jobs;
    expect(withheld.steps.at(-1).run).toContain('withheld-notice.mjs');
    expect(withheld.steps.at(-2).run).toContain(`${wf('social-poster.yml').jobs.post?.env?.STATE_BRANCH_PREFIX ?? wf('social-poster.yml').env.STATE_BRANCH_PREFIX}rolling`);
    expect(withheld.steps[0].with.ref).toBe('main');
    expect(withheld['continue-on-error']).toBe(true);
    expect([withheld.needs, poll.needs]).toEqual([undefined, undefined]);
    expect(JSON.stringify(poll.steps)).not.toContain('withheld-notice');
  });
  it('a run that sends messages is never cancelled, and a push never replaces the one the judge asked for', () => {
    const { concurrency } = wf('social-approval-notify.yml');
    expect(concurrency['cancel-in-progress']).toBe(false);
    expect(concurrency.group).toContain('${{ github.event_name }}');
    expect(concurrency.group).toContain('inputs.pr');
  });
});
