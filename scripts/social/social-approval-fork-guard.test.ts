// A fork's pull request must never reach the owner's approval channel, and a reaction to one must never be acted on.
//
// WHY (security sweep 2026-12-23). The repo is public and `pull_request_target` starts for anyone's fork with no
// approval. social-approval-notify.yml sent the approval message for ANY PR that touched social/queue/**, and
// social-approval-poll.mjs then acted on a ✅ or ❌ there by checking the PR out and pushing `HEAD:<headRefName>`
// to `origin` with the owner's token. For a fork that pushed a stranger's commits into a branch of this repo whose
// name the stranger chose (an open draft's branch, for one). Both ends are closed; these tests fail without either.
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../lib/generated-content.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
// @ts-expect-error — implementation is plain .mjs
import { PR_VIEW_FIELDS, run } from './social-approval-poll.mjs';

const CHECK_MARK = '%E2%9C%85';
const CROSS_MARK = '%E2%9D%8C';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/999999999999999999/faketoken';
const MESSAGE_ID = '222222222222222222';
const PR_NUMBER = 4200;
const HEAD_SHA = 'a'.repeat(40);
const QUEUE_FILE = '2026-09-20-example-x.json';
const OWNER = SOCIAL_APPROVERS[0].slice('discord:'.length);

const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });

/** One approval message for the PR, with the owner's reaction on it. */
function discord(reaction: 'check' | 'cross') {
  const message = { id: MESSAGE_ID, webhook_id: '999999999999999999', content: `Draft 1 · X\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · social/queue/${QUEUE_FILE}` };
  return vi.fn(async (url: string, init?: { method?: string }) => {
    if (init?.method && init.method !== 'GET') return json({});
    if (url.includes('/messages?limit=100')) return json([message]);
    if (url.includes(`/reactions/${CHECK_MARK}`)) return json(reaction === 'check' ? [{ id: OWNER }] : []);
    if (url.includes(`/reactions/${CROSS_MARK}`)) return json(reaction === 'cross' ? [{ id: OWNER }] : []);
    return json([]);
  });
}

function fakes(view: Record<string, unknown>) {
  const gh: string[][] = [];
  const git: string[][] = [];
  const execGh = vi.fn((args: string[]) => {
    gh.push(args);
    if (args[0] === 'pr' && args[1] === 'view' && args.includes(PR_VIEW_FIELDS)) return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'tree/draft/open-draft', state: 'OPEN', number: PR_NUMBER, ...view });
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) return JSON.stringify({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    return '';
  });
  const execGit = vi.fn((args: string[]) => {
    git.push(args);
    return args[0] === 'rev-parse' && args[1] === 'HEAD' ? HEAD_SHA : '';
  });
  return { execGh, execGit, gh, git };
}

/** What the poll did that changes anything: a checkout, a write to a branch, or a write to the PR. */
const acted = ({ gh, git }: { gh: string[][]; git: string[][] }) => [
  ...gh.filter((a) => a[0] === 'pr' && ['checkout', 'merge', 'close', 'comment'].includes(a[1])).map((a) => `gh pr ${a[1]}`),
  ...git.filter((a) => ['rm', 'commit', 'push', 'add'].includes(a[0])).map((a) => `git ${a.join(' ')}`),
];

let root: string;
let savedEnv: NodeJS.ProcessEnv;
let savedCwd: string;

beforeEach(async () => {
  savedEnv = process.env;
  savedCwd = process.cwd();
  root = await mkdtemp(path.join(tmpdir(), 'social-approval-fork-guard-'));
  await mkdir(path.join(root, 'social', 'queue'), { recursive: true });
  await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify({ platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' }, null, 2) + '\n');
  process.chdir(root);
  process.env = { ...savedEnv, DISCORD_BOT_TOKEN: 'fake-bot-token', SOCIAL_APPROVAL_WEBHOOK_URL: WEBHOOK_URL, SOCIAL_APPROVAL_KEY: 'test-signing-key', GH_TOKEN: 'fake-gh-token', REPO: 'JW-Incorporated/swift2' };
  process.exitCode = 0;
  vi.stubGlobal('fetch', vi.fn(async () => json({ channel_id: '111111111111111111' })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.chdir(savedCwd);
  process.env = savedEnv;
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

const poll = (f: ReturnType<typeof fakes>, reaction: 'check' | 'cross') => run({ execGh: f.execGh, execGit: f.execGit, fetchImpl: discord(reaction), sleepImpl: vi.fn(() => Promise.resolve()) });
const queueItem = async () => JSON.parse(await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8'));

describe('social-approval-poll: a fork is never acted on', () => {
  it('asks GitHub whether the PR comes from a fork', () => {
    expect(PR_VIEW_FIELDS.split(',')).toContain('isCrossRepository');
  });

  it('the harness is live: on a PR of this repo the same ✅ checks out, stamps and pushes to the PR branch', async () => {
    const f = fakes({ isCrossRepository: false });
    await poll(f, 'check');
    expect(acted(f)).toContain('gh pr checkout');
    expect(acted(f)).toContain('git push origin HEAD:tree/draft/open-draft');
    expect((await queueItem()).approval).toBeTruthy();
  });

  it.each([
    ['a ✅', 'check'],
    ['a ❌', 'cross'],
  ] as const)('%s on a fork PR: no checkout, no stamp, no push, no comment, no close, no merge', async (_name, reaction) => {
    const f = fakes({ isCrossRepository: true });
    await poll(f, reaction);
    expect(acted(f)).toEqual([]);
    expect((await queueItem()).approval).toBeUndefined();
    expect(vi.mocked(console.error).mock.calls.flat().join('\n')).toMatch(/PR #4200 comes from a fork/);
  });

  it('a PR whose origin GitHub did not report counts as a fork', async () => {
    const f = fakes({});
    await poll(f, 'check');
    expect(acted(f)).toEqual([]);
    expect((await queueItem()).approval).toBeUndefined();
  });
});

describe('social-approval-notify.yml: a fork never gets an approval message', () => {
  const text = readFileSync(path.join(ROOT, '.github', 'workflows', 'social-approval-notify.yml'), 'utf8');
  const wf = parse(text) as { jobs: Record<string, { if: string; steps: Array<{ run?: string }> }> };

  it('notify-new runs only for a PR whose head is in this repository', () => {
    expect(wf.jobs['notify-new'].if).toBe("github.event_name == 'pull_request_target' && github.event.pull_request.head.repo.full_name == github.repository");
  });

  const digestList = wf.jobs.digest.steps.map((s) => s.run ?? '').join('\n').match(/gh pr list [^\n]*--json ([A-Za-z,]+) --jq '([^']+)'/);
  it('the digest asks for the fork flag and keeps only PRs of this repository', () => {
    expect(digestList?.[1].split(',')).toContain('isCrossRepository');
    expect(digestList?.[2]).toContain('select(.isCrossRepository == false)');
  });

  const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
  it.skipIf(!hasJq)('the digest filter, run for real, drops the fork and keeps the others', () => {
    const prs = [
      { number: 1, url: 'u1', headRefOid: 's1', headRefName: 'tree/draft/a', isCrossRepository: false },
      { number: 2, url: 'u2', headRefOid: 's2', headRefName: 'tree/draft/a', isCrossRepository: true },
      { number: 3, url: 'u3', headRefOid: 's3', headRefName: 'main' },
    ];
    const out = execFileSync('jq', ['-r', String(digestList?.[2])], { input: JSON.stringify(prs), encoding: 'utf8' }).trim();
    expect(out).toBe('1\tu1\ts1\ttree/draft/a');
  });
});
