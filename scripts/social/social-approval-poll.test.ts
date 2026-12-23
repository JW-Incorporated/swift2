// Covers S1 (poll survives Discord rate limits) — discordGet's 429 retry/
// backoff and the per-message continue-on-failure behavior in run(). Both
// scheduled runs on 2026-09-11 (08:06Z and 12:47Z) failed with a raw
// `429 retry_after 1.035` because the old discordGet threw on the first 429
// it ever saw; these tests pin the fix so it can't regress silently.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
// @ts-expect-error — implementation is plain .mjs
import { run } from './social-approval-poll.mjs';
// @ts-expect-error — implementation is plain .mjs
import { buildApprovalPrompt } from './approval-prompt.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { makeFakeGit as makeFakeGitAt, type Tree } from './lib/fake-git.test-helper';
import { PENCIL_UNSUPPORTED_ON_HEADER } from './lib/feedback.mjs';
import { approvalStatus, contentHash, signApproval } from './lib/queue.mjs';
import { readRejectRows, vetoStatus } from './lib/peer-veto.mjs';

const CHECK_MARK = '%E2%9C%85';
const CROSS_MARK = '%E2%9D%8C';
const PENCIL_MARK = '%E2%9C%8F%EF%B8%8F';
const REPO = 'JW-Incorporated/swift2';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/999999999999999999/faketoken';
const CHANNEL_ID = '111111111111111111';
const BOT_TOKEN = 'fake-bot-token';
const MESSAGE_ID = '222222222222222222';
const PR_NUMBER = 4200;
const HEAD_SHA = 'a'.repeat(40);
const TEST_KEY = 'test-signing-key';
const QUEUE_FILE = '2026-09-20-example-x.json';
const APPROVER = SOCIAL_APPROVERS[0];
const APPROVER_SNOWFLAKE = APPROVER.slice('discord:'.length);
const NON_APPROVER_SNOWFLAKE = '888888888888888888';
const STALE_SHA = 'b'.repeat(40);

let root: string;
let savedEnv: NodeJS.ProcessEnv;
let savedCwd: string;

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

const HEADER_MESSAGE_ID = '333333333333333333';

function briefMessage() {
  return {
    id: MESSAGE_ID,
    webhook_id: '999999999999999999',
    content: `Draft 1 · X\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · social/queue/${QUEUE_FILE}`,
  };
}

function headerMessage() {
  return {
    id: HEADER_MESSAGE_ID,
    webhook_id: '999999999999999999',
    content: `PR #${PR_NUMBER} · 1 draft\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · *`,
  };
}

function makeFetchImpl(script: { check: Array<() => unknown>; cross?: Array<() => unknown>; pencil?: Array<() => unknown> }) {
  const calls = { messages: 0, check: 0, cross: 0, pencil: 0 };
  const crossScript = script.cross ?? [() => jsonResponse([])];
  const pencilScript = script.pencil ?? [() => jsonResponse([])];
  const impl = vi.fn(async (url: string) => {
    if (url.includes(`/reactions/${CHECK_MARK}`)) {
      const i = Math.min(calls.check++, script.check.length - 1);
      return script.check[i]();
    }
    if (url.includes(`/reactions/${CROSS_MARK}`)) {
      const i = Math.min(calls.cross++, crossScript.length - 1);
      return crossScript[i]();
    }
    if (url.includes(`/reactions/${PENCIL_MARK}`)) {
      const i = Math.min(calls.pencil++, pencilScript.length - 1);
      return pencilScript[i]();
    }
    if (url.includes('/messages?limit=100')) {
      calls.messages++;
      return jsonResponse([briefMessage()]);
    }
    throw new Error(`unexpected fetchImpl url: ${url}`);
  });
  return { impl, calls };
}

/** Fetches reactions keyed per message id, so a header message and a
 * draft's own message can be scripted independently in the same PR. */
function makeFetchImplByMessage(
  messages: Array<{ id: string; content: string }>,
  byMessage: Record<string, { check?: Array<() => unknown>; cross?: Array<() => unknown>; pencil?: Array<() => unknown> }>,
) {
  const calls = new Map<string, { check: number; cross: number; pencil: number }>();
  const impl = vi.fn(async (url: string) => {
    if (url.includes('/messages?limit=100')) return jsonResponse(messages);
    for (const [id, script] of Object.entries(byMessage)) {
      const checkScript = script.check ?? [() => jsonResponse([])];
      const crossScript = script.cross ?? [() => jsonResponse([])];
      const pencilScript = script.pencil ?? [() => jsonResponse([])];
      if (!calls.has(id)) calls.set(id, { check: 0, cross: 0, pencil: 0 });
      const c = calls.get(id)!;
      if (url.includes(`/messages/${id}/reactions/${CHECK_MARK}`)) {
        const i = Math.min(c.check++, checkScript.length - 1);
        return checkScript[i]();
      }
      if (url.includes(`/messages/${id}/reactions/${CROSS_MARK}`)) {
        const i = Math.min(c.cross++, crossScript.length - 1);
        return crossScript[i]();
      }
      if (url.includes(`/messages/${id}/reactions/${PENCIL_MARK}`)) {
        const i = Math.min(c.pencil++, pencilScript.length - 1);
        return pencilScript[i]();
      }
    }
    throw new Error(`unexpected fetchImpl url: ${url}`);
  });
  return { impl, calls };
}

function makeExecGh({ files = [] as Array<{ path: string }>, headRef = 'feature/x' } = {}) {
  const calls: string[][] = [];
  const impl = vi.fn((args: string[]) => {
    calls.push(args);
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
      return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: headRef, state: 'OPEN', number: PR_NUMBER, isCrossRepository: false });
    }
    if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) {
      return JSON.stringify({ files }); // empty keeps the merge phase inert for these tests
    }
    return '';
  });
  return { impl, calls };
}

function makeExecGit({ revParseHead = HEAD_SHA }: { revParseHead?: string } = {}) {
  const calls: string[][] = [];
  const impl = vi.fn((args: string[]) => {
    calls.push(args);
    if (args[0] === 'rev-parse' && args[1] === 'HEAD') return revParseHead;
    return '';
  });
  return { impl, calls };
}

beforeEach(async () => {
  savedEnv = process.env;
  savedCwd = process.cwd();
  root = await mkdtemp(path.join(tmpdir(), 'social-approval-poll-test-'));
  await mkdir(path.join(root, 'social', 'queue'), { recursive: true });
  await writeFile(
    path.join(root, 'social', 'queue', QUEUE_FILE),
    JSON.stringify({ platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' }, null, 2) + '\n',
  );
  process.chdir(root);
  process.env = {
    ...savedEnv,
    DISCORD_BOT_TOKEN: BOT_TOKEN,
    SOCIAL_APPROVAL_WEBHOOK_URL: WEBHOOK_URL,
    SOCIAL_APPROVAL_KEY: TEST_KEY,
    GH_TOKEN: 'fake-gh-token',
    REPO,
  };
  process.exitCode = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).startsWith(WEBHOOK_URL)) return jsonResponse({ channel_id: CHANNEL_ID });
      throw new Error(`unexpected global fetch url: ${url}`);
    }),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.chdir(savedCwd);
  process.env = savedEnv;
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

describe('discordGet 429 handling', () => {
  it('a 429-then-200 reaction fetch results in the message being stamped', async () => {
    const { impl: fetchImpl, calls } = makeFetchImpl({
      check: [
        () => jsonResponse({ message: '429: You are being rate limited.', retry_after: 0.01, global: false }, 429),
        () => jsonResponse([{ id: APPROVER_SNOWFLAKE }]),
      ],
    });
    const { impl: execGh } = makeExecGh();
    const { impl: execGit } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());

    await run({ execGh, execGit, fetchImpl, sleepImpl });

    expect(calls.check).toBe(2); // one 429, one retry that succeeded
    const raw = await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8');
    const item = JSON.parse(raw);
    expect(item.approval?.by).toBe(APPROVER);
    expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    expect(process.exitCode).toBe(0);
  });

  it('stamp commits and pushes to the PR\'s own head branch (headRefName), never main — checkout happens via gh, writes via git', async () => {
    const { impl: fetchImpl } = makeFetchImpl({
      check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])],
    });
    const { impl: execGh, calls: ghCalls } = makeExecGh();
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());

    await run({ execGh, execGit, fetchImpl, sleepImpl });

    // gh checks out the PR's branch before any local git write happens.
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'checkout' && c[2] === String(PR_NUMBER))).toBe(true);
    const checkoutIdx = ghCalls.findIndex((c) => c[0] === 'pr' && c[1] === 'checkout');
    const addIdx = gitCalls.findIndex((c) => c[0] === 'add');
    expect(checkoutIdx).toBeGreaterThanOrEqual(0);
    expect(addIdx).toBeGreaterThanOrEqual(0);
    // The stamp/commit/push sequence goes through git, never gh.
    expect(ghCalls.some((c) => c[0] === 'add' || c[0] === 'commit' || c[0] === 'push' || c[0] === 'rm')).toBe(false);
    expect(gitCalls.some((c) => c[0] === 'add')).toBe(true);
    expect(gitCalls.some((c) => c[0] === 'commit')).toBe(true);
    const pushCall = gitCalls.find((c) => c[0] === 'push');
    expect(pushCall).toEqual(['push', 'origin', 'HEAD:feature/x']); // headRefName from makeExecGh's pr view stub, never main
    expect(process.exitCode).toBe(0);
  });

  it('a 3x429 reaction fetch (exceeding retries) skips that message, logs a ::warning::, and the run still exits 0', async () => {
    const { impl: fetchImpl, calls } = makeFetchImpl({
      check: [
        () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
        () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
        () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
      ],
    });
    const { impl: execGh } = makeExecGh();
    const { impl: execGit } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(run({ execGh, execGit, fetchImpl, sleepImpl })).resolves.toBeUndefined();

    expect(calls.check).toBe(3);
    expect(errorSpy.mock.calls.some(([msg]) => typeof msg === 'string' && msg.includes('::warning::'))).toBe(true);
    const raw = await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8');
    const item = JSON.parse(raw);
    expect(item.approval).toBeUndefined();
    expect(process.exitCode).toBe(0);
  });

  it('a header ✅ never stamps a draft whose OWN message failed to fetch (exhausted retries) — an unreadable message could carry a ❌', async () => {
    const { impl: fetchImpl } = makeFetchImplByMessage([headerMessage(), briefMessage()], {
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // header itself: readable, approved
      [MESSAGE_ID]: {
        check: [
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
        ],
      },
    });
    const { impl: execGh } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await run({ execGh, execGit, fetchImpl, sleepImpl });

    expect(errorSpy.mock.calls.some(([msg]) => typeof msg === 'string' && msg.includes('::warning::'))).toBe(true);
    const raw = await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8');
    const item = JSON.parse(raw);
    expect(item.approval).toBeUndefined(); // header approval must not stamp through an unreadable draft message
    expect(process.exitCode).toBe(0);
  });

  it('an unresolved header blocks stamp/merge for the WHOLE PR, even a draft with its own successfully-fetched ✅', async () => {
    const { impl: fetchImpl } = makeFetchImplByMessage([headerMessage(), briefMessage()], {
      [HEADER_MESSAGE_ID]: {
        check: [
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
        ],
      }, // header itself: unresolved after exhausting retries — could carry an unseen PR-wide ❌
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // draft: readable, individually approved
    });
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await run({ execGh, execGit, fetchImpl, sleepImpl });

    expect(
      errorSpy.mock.calls.some(
        ([msg]) => typeof msg === 'string' && msg.includes('::warning::') && msg.includes(String(PR_NUMBER)) && msg.includes('header'),
      ),
    ).toBe(true);
    const raw = await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8');
    const item = JSON.parse(raw);
    expect(item.approval).toBeUndefined(); // individually-readable draft ✅ must not stamp when the PR's header is unresolved
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(process.exitCode).toBe(0);
  });

  it('a previously-stamped draft does NOT merge when a DIFFERENT remaining draft in the same PR has unresolved reactions this run (Codex finding, PR #4124)', async () => {
    const QUEUE_FILE_B = '2026-09-21-example-y.json';
    const itemA = { platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' };
    const stampedItemA = { ...itemA, approval: signedStamp(itemA, { sha: HEAD_SHA }) };
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify(stampedItemA, null, 2) + '\n');
    await writeFile(
      path.join(root, 'social', 'queue', QUEUE_FILE_B),
      JSON.stringify({ platform: 'x', body: 'second draft', scheduledAt: '2026-09-21T00:00:00Z' }, null, 2) + '\n',
    );

    const DRAFT_B_MESSAGE_ID = '444444444444444444';
    const draftBMessage = {
      id: DRAFT_B_MESSAGE_ID,
      webhook_id: '999999999999999999',
      content: `Draft 2 · Y\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · social/queue/${QUEUE_FILE_B}`,
    };

    const { impl: fetchImpl } = makeFetchImplByMessage([headerMessage(), briefMessage(), draftBMessage], {
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // header: readable, approved
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // draft A: readable, individually approved (already stamped)
      [DRAFT_B_MESSAGE_ID]: {
        check: [
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
          () => jsonResponse({ message: '429', retry_after: 0.01, global: false }, 429),
        ],
      }, // draft B: reaction fetch exhausts retries — unresolved this run
    });
    const { impl: execGh, calls: ghCalls } = makeExecGh({
      files: [{ path: `social/queue/${QUEUE_FILE}` }, { path: `social/queue/${QUEUE_FILE_B}` }],
    });
    const { impl: execGit } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await run({ execGh, execGit, fetchImpl, sleepImpl });

    expect(
      errorSpy.mock.calls.some(
        ([msg]) => typeof msg === 'string' && msg.includes('::warning::') && msg.includes(String(PR_NUMBER)) && msg.includes(QUEUE_FILE_B),
      ),
    ).toBe(true);
    // draft A's own valid, previously-stamped approval must not be enough to merge
    // while draft B in the same PR carries an unresolved (possibly ❌) reaction message.
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(process.exitCode).toBe(0);
  });
});

// S3 reason protocol (docs/specs/tree-overhaul/s3-reason-protocol.md) —
// AC1-AC8e.
function replyMessage({ id, parentId, authorId = APPROVER, content = 'a reason', timestamp = '2026-09-20T12:00:00Z' }: { id: string; parentId: string; authorId?: string; content?: string; timestamp?: string }) {
  return { id, author: { id: authorId.replace('discord:', '') }, content, timestamp, message_reference: { message_id: parentId } };
}

/** Wraps a base fetchImpl (GET-only, e.g. from makeFetchImplByMessage) so a
 * POST (nudge / edit-failure notice / "merged before approval") is captured
 * instead of falling through to that mock's "unexpected url" throw. */
function withPostCapture(baseImpl: (url: string, init?: RequestInit) => unknown) {
  const posts: Array<{ url: string; body: Record<string, unknown> }> = [];
  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts.push({ url, body: init.body ? JSON.parse(String(init.body)) : {} });
      return jsonResponse({ id: 'posted' });
    }
    return baseImpl(url, init);
  });
  return { impl, posts };
}

async function readQueueItem() {
  const raw = await readFile(path.join(root, 'social', 'queue', QUEUE_FILE), 'utf8');
  return JSON.parse(raw);
}

async function readLedgerLines() {
  return readAllLedgerRows();
}

// Architect-directed redesign (DEBUG.md "Architect (Fable) verdict", docs/
// decisions.md 2026-09-12): the poll listens on the UNION of every window
// message for a target (a ❌ anywhere wins) and gates minting/merging on v3
// stamps that sign the head SHA, never on a message id. Every test below was
// run against the pre-redesign code first and failed (PR #4139 body).
const REL_FILE = `social/queue/${QUEUE_FILE}`;
const QUEUE_FILE_G = '2026-09-21-example-y.json';
const REL_FILE_G = `social/queue/${QUEUE_FILE_G}`;
const G_MESSAGE_ID = '777777777777777777';
const DUP_MESSAGE_ID = '666666666666666666';
const NEW_HEADER_MESSAGE_ID = '888888888888888899';
const BASE_ITEM = { platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' };
const BASE_ITEM_G = { platform: 'x', body: 'second draft', scheduledAt: '2026-09-21T00:00:00Z' };

function signedStamp(item: Record<string, unknown>, { sha, at = '2026-09-10T00:00:00Z', message = MESSAGE_ID }: { sha: string; at?: string; message?: string }) {
  const unsigned = { v: 3, by: APPROVER, at, pr: PR_NUMBER, sha, message, contentHash: contentHash(item) };
  return { ...unsigned, sig: signApproval(unsigned, TEST_KEY) };
}

function refMessage({ id, sha, file, timestamp = '2026-09-19T00:00:00Z' }: { id: string; sha: string; file: string; timestamp?: string }) {
  const label = file === '*' ? `PR #${PR_NUMBER} · drafts` : `Draft · ${path.basename(file)}`;
  return { id, webhook_id: '999999999999999999', timestamp, content: `${label}\nref: PR #${PR_NUMBER} · ${sha} · ${file}` };
}

async function seedQueueFile(file: string, item: unknown) {
  const text = JSON.stringify(item, null, 2) + '\n';
  await writeFile(path.join(root, 'social', 'queue', file), text);
  return text;
}

/** Every row in every week file — state-derived rows carry the stamp's or
 * reply's own timestamp, so they land in THAT week's file, not "now"'s. */
function readAllLedgerRows() {
  const dir = path.join(root, 'social', 'feedback');
  if (!existsSync(dir)) return [] as Array<Record<string, unknown>>;
  return readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .flatMap((f) =>
      readFileSync(path.join(dir, f), 'utf8')
        .split('\n')
        .filter((l) => l.trim() !== '')
        .map((l) => JSON.parse(l) as Record<string, unknown>),
    );
}

/** The shared in-memory git (lib/fake-git.test-helper.ts), bound to this
 * test's temp root and defaulting to the PR head the gh stub reports. */
function makeFakeGit({ trees, head = HEAD_SHA }: { trees: Record<string, Tree>; head?: string }) {
  return makeFakeGitAt({ trees, head, root });
}

describe('S3 reason protocol', () => {
  it('AC1: ✏️ with a qualifying reply replaces the body, records edit provenance, and merges', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'On 22 Oct 2012, Taylor...' })], {
      [MESSAGE_ID]: { check: [() => jsonResponse([])], pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    const sleepImpl = vi.fn(() => Promise.resolve());
    const checkDraftImpl = vi.fn(() => ({ ok: true, findings: [] }));

    await run({ execGh, execGit, fetchImpl, sleepImpl, checkDraftImpl });

    const item = await readQueueItem();
    expect(item.body).toBe('On 22 Oct 2012, Taylor...');
    expect(item.edit).toEqual({ by: APPROVER, at: expect.any(String), message: MESSAGE_ID, reply: 'reply-1', fromBody: 'hello world' });
    expect(item.edit.at).toBe(item.approval.at); // one nowIso feeds both — that equality is what marks it an edit stamp
    expect(item.approval.sha).toBe(HEAD_SHA);
    expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    expect(checkDraftImpl).toHaveBeenCalledWith(path.posix.join('social', 'queue', QUEUE_FILE));
    // one commit for the edit+stamp on the PR's own branch, not two — the
    // ledger commit (if any) is a separate, later commit on social-ledger.
    expect(gitCalls.filter((c) => c[0] === 'commit' && c[2]?.startsWith('social-approval: edit '))).toHaveLength(1);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, action: 'edit', editedBody: 'On 22 Oct 2012, Taylor...', approver: APPROVER });
  });

  it('AC2: ✏️ with no reply leaves the file untouched and writes no ledger row, across two consecutive runs', async () => {
    for (let i = 0; i < 2; i++) {
      const { impl: baseImpl } = makeFetchImplByMessage([briefMessage()], {
        [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
      const { impl: execGit } = makeExecGit();
      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      const item = await readQueueItem();
      expect(item.edit).toBeUndefined();
      expect(item.approval).toBeUndefined();
    }
    expect(await readLedgerLines()).toHaveLength(0);
  });

  it('AC3: ❌ with a reply removes only that file, comments "reject: <file> — <reason>", and writes an action:"reject" row', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'too salesy' })], {
      [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.some((c) => c[0] === 'rm' && c[1] === path.posix.join('social', 'queue', QUEUE_FILE))).toBe(true);
    const commentCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'comment');
    expect(commentCall?.[commentCall.length - 1]).toBe(`reject: social/queue/${QUEUE_FILE} — too salesy`);
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, action: 'reject', reason: 'too salesy', approver: APPROVER });
  });

  // Bots v2 W2 (owner 2026-09-30, docs/decisions.md): a bare ❌ IS a complete
  // rejection now — reason "none given", no nudge, no second ❌ from the bot.
  it('AC4 (v2): ❌ with no reply rejects the file with reason "none given", posts no nudge, and adds no confirmation reaction', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.some((c) => c[0] === 'rm' && c[1] === path.posix.join('social', 'queue', QUEUE_FILE))).toBe(true);
    const commentCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'comment');
    expect(commentCall?.[commentCall.length - 1]).toBe(`reject: social/queue/${QUEUE_FILE} — none given`);
    expect(posts).toHaveLength(0); // no nudge, no notice
    expect(fetchImpl.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PUT')).toBe(false);
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'reject', reason: 'none given', replyId: null, approver: APPROVER });
  });

  it('AC5 + AC7: ✅ writes an action:"approve" row with reason:null, and a second run against the same state writes no duplicate', async () => {
    const { impl: baseImpl1 } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl1 } = withPostCapture(baseImpl1);
    const { impl: execGh1 } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit1 } = makeExecGit();
    await run({ execGh: execGh1, execGit: execGit1, fetchImpl: fetchImpl1, sleepImpl: vi.fn(() => Promise.resolve()) });

    let rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'approve', reason: null, replyId: null });

    // Second run: the file is now stamped, so nothing new should stamp or log.
    const { impl: baseImpl2 } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl2 } = withPostCapture(baseImpl2);
    const { impl: execGh2 } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit2 } = makeExecGit();
    await run({ execGh: execGh2, execGit: execGit2, fetchImpl: fetchImpl2, sleepImpl: vi.fn(() => Promise.resolve()) });

    rows = await readLedgerLines();
    expect(rows).toHaveLength(1); // idempotent — no duplicate row
  });

  it('AC6: a reply from a Discord id not in SOCIAL_APPROVERS is never a rejection and never the reason', async () => {
    // No reaction at all: a non-approver's reply must not reject anything.
    const { impl: baseImpl1 } = makeFetchImplByMessage(
      [briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, authorId: `discord:${NON_APPROVER_SNOWFLAKE}`, content: 'not an approver' })],
      { [MESSAGE_ID]: {} },
    );
    const { impl: fetchImpl1 } = withPostCapture(baseImpl1);
    const { impl: execGh1, calls: ghCalls1 } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit1, calls: gitCalls1 } = makeExecGit();
    await run({ execGh: execGh1, execGit: execGit1, fetchImpl: fetchImpl1, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(gitCalls1.some((c) => c[0] === 'rm')).toBe(false);
    expect(ghCalls1.some((c) => c[0] === 'pr' && c[1] === 'close')).toBe(false);
    expect(await readLedgerLines()).toHaveLength(0);

    // With the approver's own ❌: rejects, but the stranger's text is not the reason.
    const { impl: baseImpl2 } = makeFetchImplByMessage(
      [briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, authorId: `discord:${NON_APPROVER_SNOWFLAKE}`, content: 'not an approver' })],
      { [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } },
    );
    const { impl: fetchImpl2 } = withPostCapture(baseImpl2);
    const { impl: execGh2 } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit2, calls: gitCalls2 } = makeExecGit();
    await run({ execGh: execGh2, execGit: execGit2, fetchImpl: fetchImpl2, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(gitCalls2.some((c) => c[0] === 'rm')).toBe(true);
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'reject', reason: 'none given' });
  });

  describe('#4127 stale-SHA — the safety axis (v3 stamps sign the head they were minted on)', () => {
    // Fixture shape throughout: F was stamped by a run that looked at
    // STALE_SHA (so approval.sha === STALE_SHA); that run's own stamp commit
    // is what HEAD_SHA holds, unless a test says otherwise.
    const BASE_TEXT = JSON.stringify(BASE_ITEM, null, 2) + '\n';

    function stampedAtStale(extra: Record<string, unknown> = {}) {
      const base = { ...BASE_ITEM, ...extra };
      return { ...base, approval: signedStamp(base, { sha: STALE_SHA, message: MESSAGE_ID }) };
    }

    function noticeNaming(posts: Array<{ body: Record<string, unknown> }>, ...paths: string[]) {
      return posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`) && paths.every((x) => (p.body.content as string).includes(x)));
    }

    it("AC8: a PR stamped in run N whose head SHA advanced past the brief's ref: line still merges in run N+1", async () => {
      const stampedText = await seedQueueFile(QUEUE_FILE, stampedAtStale());
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [HEAD_SHA]: { [REL_FILE]: stampedText } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    });

    it('AC8b: merge is refused, and the notice names the path, when the stamp->head diff touches a path outside social/queue/**.json', async () => {
      const stampedText = await seedQueueFile(QUEUE_FILE, stampedAtStale());
      const PHOTO = 'apps/web/public/social/library/photos/some-photo.jpg';
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }, { path: PHOTO }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT, [PHOTO]: 'old bytes' }, [HEAD_SHA]: { [REL_FILE]: stampedText, [PHOTO]: 'new bytes' } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
      expect((await readQueueItem()).approval.sha).toBe(STALE_SHA); // the stale ✅ minted nothing new
      expect(noticeNaming(posts, PHOTO)).toBe(true);
    });

    it('AC8c: a ❌ arriving on a stale-SHA message still rejects the file', async () => {
      const stampedText = await seedQueueFile(QUEUE_FILE, stampedAtStale());
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'wrong photo' })], {
        [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit, calls: gitCalls } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [HEAD_SHA]: { [REL_FILE]: stampedText } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(gitCalls.some((c) => c[0] === 'rm')).toBe(true);
      const rows = readAllLedgerRows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ action: 'reject', reason: 'wrong photo', originalBody: 'hello world' });
    });

    it('finding 4a: a stale header ❌ with a qualifying reply still closes the PR (read, never dropped for being stale)', async () => {
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: HEADER_MESSAGE_ID, sha: STALE_SHA, file: '*' }), replyMessage({ id: 'reply-1', parentId: HEADER_MESSAGE_ID, content: 'campaign is dead' })], {
        [HEADER_MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeExecGit();

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      const closeCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'close');
      expect(closeCall).toBeDefined();
      expect(closeCall?.[closeCall.length - 1]).toContain('campaign is dead');
      const rows = readAllLedgerRows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ action: 'reject', file: '*', reason: 'campaign is dead', messageId: HEADER_MESSAGE_ID });
    });

    // Codex round 1, MEDIUM 5: rejecting the whole brief must not lose
    // every draft's calibration evidence — a founder rejecting an entire
    // brief (common when every draft in it is bad) used to contribute ZERO
    // rejected scores to calibration(), since it excludes `file: '*'` rows
    // entirely and the header path never captured a per-file critiqueTotal.
    it('an OPEN PR header reject captures each real draft file\'s critiqueTotal into its own per-file row, alongside the header\'s own row', async () => {
      const itemWithCritique = {
        ...BASE_ITEM,
        critique: { v: 1, scores: { onStrategy: 3, onVoice: 3, specific: 3, mediaEarnsItsPlace: 3, notEmbarrassed: 4 }, total: 16, rationale: 'x', rulesChecked: [], revision: 1 },
      };
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*' }), replyMessage({ id: 'reply-1', parentId: HEADER_MESSAGE_ID, content: 'all bad' })], {
        [HEADER_MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: JSON.stringify(itemWithCritique, null, 2) + '\n' } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      const rows = readAllLedgerRows();
      expect(rows).toHaveLength(2);
      expect(rows.find((r) => r.file === '*')).toMatchObject({ action: 'reject', reason: 'all bad', critiqueTotal: null });
      expect(rows.find((r) => r.file === REL_FILE)).toMatchObject({ action: 'reject', reason: 'all bad', critiqueTotal: 16, originalBody: BASE_ITEM.body });
    });

    it('finding 5: merge is refused when only an unsigned field (mediaCredit) changed on the file since its stamp — selfClean, not merely a still-valid signature', async () => {
      const MID_SHA = 'd'.repeat(40);
      const stampedText = JSON.stringify(stampedAtStale(), null, 2) + '\n';
      const driftedText = await seedQueueFile(QUEUE_FILE, { ...stampedAtStale(), mediaCredit: 'a different credit' });
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [MID_SHA]: { [REL_FILE]: stampedText }, [HEAD_SHA]: { [REL_FILE]: driftedText } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
      expect(noticeNaming(posts, REL_FILE)).toBe(true);
    });

    it('finding 1 (round 2): a stale header on the same PR never lets a sibling file with its own drift merge — the merge predicate is per file, header-independent', async () => {
      const driftedText = await seedQueueFile(QUEUE_FILE, { ...stampedAtStale(), mediaCredit: 'a different credit' });
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), refMessage({ id: HEADER_MESSAGE_ID, sha: STALE_SHA, file: '*' })], {
        [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
        [HEADER_MESSAGE_ID]: {},
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [HEAD_SHA]: { [REL_FILE]: driftedText } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    });

    it('finding 1 (round 2, no regression): a FRESH header ✅ at the current head mints an unstamped file whose own brief is stale, and merges', async () => {
      await seedQueueFile(QUEUE_FILE, BASE_ITEM);
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), headerMessage()], {
        [MESSAGE_ID]: {},
        [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: 'older draft text' }, [HEAD_SHA]: { [REL_FILE]: BASE_TEXT } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect((await readQueueItem()).approval.sha).toBe(HEAD_SHA);
      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    });

    it('a stale per-file ✅ on a brief posted BEFORE the draft itself changed mints nothing, and the notice says so', async () => {
      await seedQueueFile(QUEUE_FILE, BASE_ITEM);
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: 'older draft text' }, [HEAD_SHA]: { [REL_FILE]: BASE_TEXT } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect((await readQueueItem()).approval).toBeUndefined();
      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
      expect(noticeNaming(posts, REL_FILE)).toBe(true);
    });

    it("a stale per-file ✅ DOES mint when only already-stamped siblings changed since — the poll's own stamp commits never strand a sibling", async () => {
      await seedQueueFile(QUEUE_FILE, BASE_ITEM);
      const stampedG = { ...BASE_ITEM_G, approval: signedStamp(BASE_ITEM_G, { sha: STALE_SHA, message: G_MESSAGE_ID }) };
      const stampedTextG = await seedQueueFile(QUEUE_FILE_G, stampedG);
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), refMessage({ id: G_MESSAGE_ID, sha: STALE_SHA, file: REL_FILE_G })], {
        [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
        [G_MESSAGE_ID]: {},
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }, { path: REL_FILE_G }] });
      const { impl: execGit } = makeFakeGit({
        trees: {
          [STALE_SHA]: { [REL_FILE]: BASE_TEXT, [REL_FILE_G]: JSON.stringify(BASE_ITEM_G, null, 2) + '\n' },
          [HEAD_SHA]: { [REL_FILE]: BASE_TEXT, [REL_FILE_G]: stampedTextG },
        },
      });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect((await readQueueItem()).approval.sha).toBe(HEAD_SHA);
      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    });

    it('a NEW, unstamped queue file added since the brief blocks a stale ✅ from minting anything (the founder never saw it), and the notice names it', async () => {
      const stampedText = await seedQueueFile(QUEUE_FILE, stampedAtStale());
      const newText = await seedQueueFile(QUEUE_FILE_G, BASE_ITEM_G);
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }, { path: REL_FILE_G }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [HEAD_SHA]: { [REL_FILE]: stampedText, [REL_FILE_G]: newText } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
      expect(JSON.parse(await readFile(path.join(root, REL_FILE_G), 'utf8')).approval).toBeUndefined();
      expect(noticeNaming(posts, REL_FILE_G)).toBe(true);
    });

    it('a v2 (pre-2026-09-12) stamp on an OPEN PR is not enough to merge — a fresh ✅ at head re-mints it as v3 (the one-time transition)', async () => {
      const v2Unsigned = { v: 2, by: APPROVER, at: '2026-09-10T00:00:00Z', pr: PR_NUMBER, message: MESSAGE_ID, contentHash: contentHash(BASE_ITEM) };
      await seedQueueFile(QUEUE_FILE, { ...BASE_ITEM, approval: { ...v2Unsigned, sig: signApproval(v2Unsigned, TEST_KEY) } });
      const { impl: baseImpl } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeExecGit();

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      const item = await readQueueItem();
      expect(item.approval.v).toBe(3);
      expect(item.approval.sha).toBe(HEAD_SHA);
      expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    });

    it('a notice is posted at most once per PR per 24h — the poll finds its own prior notice by its trailer, no state file', async () => {
      await seedQueueFile(QUEUE_FILE, { ...stampedAtStale(), mediaCredit: 'a different credit' });
      const priorNotice = { id: 'notice-1', webhook_id: '999999999999999999', content: `PR #${PR_NUMBER} — can't approve or merge\nnotice: PR #${PR_NUMBER}`, timestamp: new Date().toISOString() };
      const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), priorNotice], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: BASE_TEXT }, [HEAD_SHA]: { [REL_FILE]: JSON.stringify({ ...stampedAtStale(), mediaCredit: 'a different credit' }, null, 2) + '\n' } } });

      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

      expect(posts.filter((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`))).toHaveLength(0);
    });
  });

  it('AC8d: an ✏️ reply that fails checkDraft leaves the file/ledger untouched and names the failing check', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'a caption way over the limit' })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    const checkDraftImpl = vi.fn(() => ({ ok: false, findings: ["length: weighted 321 exceeds X's real 280-character limit"] }));

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl });

    const item = await readQueueItem();
    expect(item.body).toBe('hello world'); // reverted — never left half-applied
    expect(item.edit).toBeUndefined();
    expect(gitCalls.some((c) => c[0] === 'commit')).toBe(false);
    expect(await readLedgerLines()).toHaveLength(0);
    expect(posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes("weighted 321 exceeds X's real 280-character limit"))).toBe(true);
  });

  it('AC8e: an ✏️ on the * header changes nothing and produces the pencil-unsupported nudge', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([headerMessage(), replyMessage({ id: 'reply-1', parentId: HEADER_MESSAGE_ID, content: 'a fix for both platforms' })], {
      [HEADER_MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'close')).toBe(false);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(PENCIL_UNSUPPORTED_ON_HEADER))).toBe(true);
  });

  it('finding 1: the real (non-mocked) checkDraft path enforces a real check without shelling out to a subprocess', async () => {
    // `platform` is invalid regardless of any repo context (checkSchema
    // short-circuits checkDraft before any context-dependent rule runs), so
    // this is deterministic. The OLD subprocess-based defaultCheckDraft
    // could never even find scripts/social/check-drafts.mjs relative to
    // this test's temp cwd (ENOENT) and would fail with a generic spawn
    // error; the real checker (imported once, trusted, at module load) can
    // and does report the ACTUAL schema violation by name.
    const badItem = { platform: 'not-a-real-platform', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' };
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify(badItem, null, 2) + '\n');
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'a fine replacement caption' })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    // No checkDraftImpl override — exercises the REAL defaultCheckDraft.
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const item = await readQueueItem();
    expect(item.body).toBe('hello world'); // reverted — the real checker caught it, no subprocess needed
    expect(gitCalls.some((c) => c[0] === 'commit')).toBe(false);
    expect(posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes('platform') && (p.body.content as string).includes('must be one of'))).toBe(true);
  });

  it('finding 2: merge is called with --match-head-commit pinned to the final locally-validated SHA', async () => {
    const { impl: fetchImpl } = makeFetchImpl({ check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] });
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const mergeCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'merge');
    expect(mergeCall).toBeDefined();
    const flagIdx = mergeCall?.indexOf('--match-head-commit') ?? -1;
    expect(flagIdx).toBeGreaterThan(-1);
    expect(mergeCall?.[flagIdx + 1]).toBe(HEAD_SHA);
  });

  it('finding 4b: two files approved via two DISTINCT messages in the same run each keep their OWN message id (never collapsed onto one)', async () => {
    const QUEUE_FILE_B = '2026-09-21-example-y.json';
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE_B), JSON.stringify({ platform: 'x', body: 'second draft', scheduledAt: '2026-09-21T00:00:00Z' }, null, 2) + '\n');
    const DRAFT_B_MESSAGE_ID = '555555555555555555';
    const draftBMessage = { id: DRAFT_B_MESSAGE_ID, webhook_id: '999999999999999999', content: `Draft 2 · Y\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · social/queue/${QUEUE_FILE_B}` };
    const OTHER_APPROVER = SOCIAL_APPROVERS[1];
    const OTHER_APPROVER_SNOWFLAKE = OTHER_APPROVER.slice('discord:'.length);

    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), draftBMessage], {
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      [DRAFT_B_MESSAGE_ID]: { check: [() => jsonResponse([{ id: OTHER_APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }, { path: `social/queue/${QUEUE_FILE_B}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const itemA = await readQueueItem();
    const itemB = JSON.parse(await readFile(path.join(root, 'social', 'queue', QUEUE_FILE_B), 'utf8'));
    expect(itemA.approval.message).toBe(MESSAGE_ID);
    expect(itemA.approval.by).toBe(APPROVER);
    expect(itemB.approval.message).toBe(DRAFT_B_MESSAGE_ID);
    expect(itemB.approval.by).toBe(OTHER_APPROVER);
    expect(approvalStatus(itemA, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    expect(approvalStatus(itemB, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
  });

  it('finding 2 (round 2): a header-driven ✅ records the header as audit-only provenance, and a LATER ❌+reason on the file\'s own brief is still read and rejects it', async () => {
    // DEBUG.md's mechanism: a header-driven stamp used to make the draft's
    // own brief message unmatchable on later runs, so a ❌ placed there
    // vanished. Nothing gates on approval.message any more — every window
    // message naming the file is read, every run.
    const { impl: baseImpl1 } = makeFetchImplByMessage([briefMessage(), headerMessage()], {
      [MESSAGE_ID]: {}, // the draft's own message: no reaction of its own this run
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // approved via the header only
    });
    const { impl: fetchImpl1 } = withPostCapture(baseImpl1);
    const { impl: execGh1, calls: ghCalls1 } = makeExecGh({ files: [{ path: REL_FILE }] });
    const { impl: execGit1 } = makeExecGit();

    await run({ execGh: execGh1, execGit: execGit1, fetchImpl: fetchImpl1, sleepImpl: vi.fn(() => Promise.resolve()) });

    const item = await readQueueItem();
    expect(item.approval.message).toBe(HEADER_MESSAGE_ID); // audit: the message the ✅ actually sat on
    expect(ghCalls1.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);

    // The merge didn't land (say CI was red); next run the founder ❌s the draft's own brief with a reason.
    const { impl: baseImpl2 } = makeFetchImplByMessage([briefMessage(), headerMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'on second thought, no' })], {
      [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl2 } = withPostCapture(baseImpl2);
    const { impl: execGh2, calls: ghCalls2 } = makeExecGh({ files: [{ path: REL_FILE }] });
    const { impl: execGit2, calls: gitCalls2 } = makeExecGit();

    await run({ execGh: execGh2, execGit: execGit2, fetchImpl: fetchImpl2, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls2.some((c) => c[0] === 'rm' && c[1] === REL_FILE)).toBe(true);
    expect(ghCalls2.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(readAllLedgerRows().some((r) => r.action === 'reject' && r.reason === 'on second thought, no' && r.messageId === MESSAGE_ID)).toBe(true);
  });

  it('finding 3a: a header ✅ does not stamp a file that has its own pending (no-reply) ✏️', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([headerMessage(), briefMessage()], {
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // ✏️, no reply -> pending
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const item = await readQueueItem();
    expect(item.approval).toBeUndefined(); // must NOT have been stamped via the header's ✅
    expect(gitCalls.some((c) => c[0] === 'commit')).toBe(false);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
  });

  it('finding 3b (v2): an already-stamped file with a bare ❌ is rejected, never merged', async () => {
    const itemA = { platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' };
    const stampedItem = { ...itemA, approval: signedStamp(itemA, { sha: HEAD_SHA }) };
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify(stampedItem, null, 2) + '\n');
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } }); // ❌, no reply -> reject (none given)
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
  });

  it('finding 3c: a ✏️ replacement that fails checkDraft on an already-approved file reverts it WITHOUT merging the restored original', async () => {
    const itemA = { platform: 'x', body: 'hello world', scheduledAt: '2026-09-20T00:00:00Z' };
    const stampedItem = { ...itemA, approval: signedStamp(itemA, { sha: HEAD_SHA }) };
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify(stampedItem, null, 2) + '\n');
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'a caption way over the limit' })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();
    const checkDraftImpl = vi.fn(() => ({ ok: false, findings: ["length: weighted 321 exceeds X's real 280-character limit"] }));

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl });

    const item = await readQueueItem();
    expect(item.body).toBe('hello world'); // reverted to the previously-approved original
    expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true); // ...which is STILL validly stamped
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false); // must not merge it this run regardless
  });

  it('finding 7: an earlier PR\'s ledger row survives a LATER pr in the same run throwing', async () => {
    const PR2 = PR_NUMBER + 1;
    const pr2Brief = { id: 'pr2-message', webhook_id: '999999999999999999', content: `Draft 1 · Y\nref: PR #${PR2} · ${HEAD_SHA} · social/queue/pr2-file.json` };
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), pr2Brief], {
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      // deliberately no entry for 'pr2-message' — its reactions fetch throws
      // (unexpected fetchImpl url), so PR2's own file is `unresolved` and
      // never approved/edited/rejected — PR2 contributes nothing of its own.
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = vi.fn((args: string[]) => {
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
        const prArg = Number(args[2]);
        return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: prArg === PR2 ? 'feature/y' : 'feature/x', state: 'OPEN', number: prArg, isCrossRepository: false });
      }
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) {
        if (Number(args[2]) === PR2) throw new Error('simulated crash resolving PR2 files');
        return JSON.stringify({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
      }
      return '';
    });
    const { impl: execGit } = makeExecGit();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    void errorSpy;

    await expect(run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) })).rejects.toThrow('simulated crash resolving PR2 files');

    const rows = await readLedgerLines();
    expect(rows.some((r) => r.pr === PR_NUMBER && r.action === 'approve')).toBe(true);
  });

  it('finding 8: a header-level reject writes a ledger row naming the reason (covered structurally above too — direct case)', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([headerMessage(), replyMessage({ id: 'reply-1', parentId: HEADER_MESSAGE_ID, content: 'campaign is stale' })], {
      [HEADER_MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'close')).toBe(true);
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, file: '*', action: 'reject', reason: 'campaign is stale', messageId: HEADER_MESSAGE_ID });
  });

  it('finding 10: retrying an already-applied ✏️ edit is a no-op (no new commit, provenance not corrupted)', async () => {
    const originalBody = 'hello world';
    const editedBody = 'On 22 Oct 2012, Taylor...';
    const editObj = { by: APPROVER, at: '2026-09-10T00:00:00Z', message: MESSAGE_ID, reply: 'reply-1', fromBody: originalBody };
    const editedItem = { platform: 'x', body: editedBody, scheduledAt: '2026-09-20T00:00:00Z', edit: editObj };
    const alreadyStamped = { ...editedItem, approval: signedStamp(editedItem, { sha: HEAD_SHA, at: editObj.at }) };
    await writeFile(path.join(root, 'social', 'queue', QUEUE_FILE), JSON.stringify(alreadyStamped, null, 2) + '\n');

    // Simulates a retry after an earlier run's merge attempt failed post-edit
    // — the SAME ✏️ + SAME reply are still the latest state on the message.
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: editedBody })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    const checkDraftImpl = vi.fn(() => ({ ok: true, findings: [] }));

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl });

    expect(checkDraftImpl).not.toHaveBeenCalled(); // already-applied — never even re-runs the check
    expect(gitCalls.some((c) => c[0] === 'commit' && String(c[2]).startsWith('social-approval:'))).toBe(false); // no needless extra edit/stamp commit
    const item = await readQueueItem();
    expect(item.edit).toEqual(editObj); // fromBody/at/message not corrupted by a re-application
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true); // the merge phase still retries independently
    const rows = readAllLedgerRows();
    expect(rows).toHaveLength(1); // the stamp's own row, derived from state — an edit row, never an approve row
    expect(rows[0]).toMatchObject({ action: 'edit', editedBody, originalBody, replyId: 'reply-1', ts: editObj.at });
  });

  it('finding 5a (round 2): a reject\'s ledger row survives a comment-post failure (queued before the risky call, not after)', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'too salesy' })], {
      [MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = vi.fn((args: string[]) => {
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
        return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'feature/x', state: 'OPEN', number: PR_NUMBER, isCrossRepository: false });
      }
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) {
        return JSON.stringify({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
      }
      if (args[0] === 'pr' && args[1] === 'comment') {
        throw new Error('simulated GitHub API failure posting the reject comment');
      }
      return '';
    });
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    void errorSpy;

    await expect(run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) })).rejects.toThrow('simulated GitHub API failure posting the reject comment');

    expect(gitCalls.some((c) => c[0] === 'rm')).toBe(true); // the deletion itself already landed
    const rows = await readLedgerLines();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'reject', reason: 'too salesy' });
  });

  function nonOpenExecGh(state: 'MERGED' | 'CLOSED') {
    return vi.fn((args: string[]) => {
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
        return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'feature/x', state, number: PR_NUMBER, isCrossRepository: false });
      }
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) return JSON.stringify({ files: [{ path: REL_FILE }] });
      return '';
    });
  }

  it('finding 5b (round 2): an already-MERGED PR whose ledger push failed earlier re-derives its lost approve row from the stamp at its merge-time ref — no checkout, no fresh reaction needed', async () => {
    const stampedText = JSON.stringify({ ...BASE_ITEM, approval: signedStamp(BASE_ITEM, { sha: STALE_SHA }) }, null, 2) + '\n';
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = nonOpenExecGh('MERGED');
    const { impl: execGit, calls: gitCalls } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(execGh.mock.calls.some((c) => c[0] === 'pr' && c[1] === 'checkout')).toBe(false);
    expect(gitCalls.some((c) => c[0] === 'show' && c[1] === `${HEAD_SHA}:${REL_FILE}`)).toBe(true);
    const rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, file: REL_FILE, action: 'approve', approver: APPROVER, messageId: MESSAGE_ID, reason: null, ts: '2026-09-10T00:00:00Z' });
  });

  it('finding 5b (round 2, negative): a CLOSED-without-merge PR does NOT get an approve row for an individually-stamped file — that approval was superseded, not lost', async () => {
    const stampedText = JSON.stringify({ ...BASE_ITEM, approval: signedStamp(BASE_ITEM, { sha: STALE_SHA }) }, null, 2) + '\n';
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = nonOpenExecGh('CLOSED');
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(readAllLedgerRows()).toHaveLength(0);
  });

  it('a CLOSED PR whose header ❌+reason row was lost re-derives it from the window — closed PRs are re-scanned for rows', async () => {
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*' }), replyMessage({ id: 'reply-1', parentId: HEADER_MESSAGE_ID, content: 'campaign is dead' })], {
      [HEADER_MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = nonOpenExecGh('CLOSED');
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: JSON.stringify(BASE_ITEM, null, 2) + '\n' } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const rows = readAllLedgerRows();
    // Codex round 1, MEDIUM 5: a header reject also writes one reject row
    // PER real social/queue/ file it covers (in addition to the header's
    // own `'*'` row), so calibration() has per-draft scores to read even
    // when a whole brief is rejected at once.
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ file: '*', action: 'reject', reason: 'campaign is dead', messageId: HEADER_MESSAGE_ID, replyId: 'reply-1' });
    expect(rows[1]).toMatchObject({ file: REL_FILE, action: 'reject', reason: 'campaign is dead', originalBody: BASE_ITEM.body, messageId: HEADER_MESSAGE_ID, replyId: 'reply-1' });
    expect(execGh.mock.calls.some((c) => c[0] === 'pr' && c[1] === 'close')).toBe(false); // already closed — never re-closed or re-commented
  });
});

describe('architect redesign — union listening + SHA-signed v3 stamps', () => {
  it('R1: a ❌+reason on a STALE DUPLICATE brief for a file blocks a fresh header ✅ from stamping/merging it — ❌ anywhere wins', async () => {
    const baseText = await seedQueueFile(QUEUE_FILE, BASE_ITEM);
    const { impl: baseImpl } = makeFetchImplByMessage(
      [
        refMessage({ id: HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*' }),
        refMessage({ id: MESSAGE_ID, sha: HEAD_SHA, file: REL_FILE }),
        refMessage({ id: DUP_MESSAGE_ID, sha: STALE_SHA, file: REL_FILE, timestamp: '2026-09-18T00:00:00Z' }),
        replyMessage({ id: 'reply-1', parentId: DUP_MESSAGE_ID, content: 'wrong photo' }),
      ],
      {
        [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
        [MESSAGE_ID]: {},
        [DUP_MESSAGE_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      },
    );
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });
    const { impl: execGit, calls: gitCalls } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: baseText }, [HEAD_SHA]: { [REL_FILE]: baseText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.some((c) => c[0] === 'rm' && c[1] === REL_FILE)).toBe(true);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(existsSync(path.join(root, REL_FILE))).toBe(false);
    const rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, file: REL_FILE, action: 'reject', reason: 'wrong photo', messageId: DUP_MESSAGE_ID, replyId: 'reply-1' });
  });

  it('R3: a why-only drift on a stamped file yields no merge plus a notice; a fresh header ✅ then re-mints ONLY that file and merges', async () => {
    const MID_SHA = 'd'.repeat(40);
    const stampedF = { ...BASE_ITEM, approval: signedStamp(BASE_ITEM, { sha: STALE_SHA, message: MESSAGE_ID }) };
    const stampedG = { ...BASE_ITEM_G, approval: signedStamp(BASE_ITEM_G, { sha: STALE_SHA, message: G_MESSAGE_ID }) };
    const driftedF = { ...stampedF, why: 'a rationale nobody approved' }; // unhashed field, so the v3 signature still verifies
    const baseTextF = JSON.stringify(BASE_ITEM, null, 2) + '\n';
    const baseTextG = JSON.stringify(BASE_ITEM_G, null, 2) + '\n';
    const stampedTextF = JSON.stringify(stampedF, null, 2) + '\n';
    const driftedTextF = await seedQueueFile(QUEUE_FILE, driftedF);
    const stampedTextG = await seedQueueFile(QUEUE_FILE_G, stampedG);
    const fakeGit = makeFakeGit({
      trees: {
        [STALE_SHA]: { [REL_FILE]: baseTextF, [REL_FILE_G]: baseTextG },
        [MID_SHA]: { [REL_FILE]: stampedTextF, [REL_FILE_G]: stampedTextG },
        [HEAD_SHA]: { [REL_FILE]: driftedTextF, [REL_FILE_G]: stampedTextG },
      },
    });
    const staleMessages = [
      refMessage({ id: HEADER_MESSAGE_ID, sha: STALE_SHA, file: '*' }),
      refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }),
      refMessage({ id: G_MESSAGE_ID, sha: STALE_SHA, file: REL_FILE_G }),
    ];
    const staleReactions = {
      [HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      [MESSAGE_ID]: {},
      [G_MESSAGE_ID]: {},
    };

    // Run 1: the only ✅ sits on a header posted BEFORE the drift.
    const { impl: baseImpl1 } = makeFetchImplByMessage(staleMessages, staleReactions);
    const { impl: fetchImpl1, posts: posts1 } = withPostCapture(baseImpl1);
    const { impl: execGh1, calls: ghCalls1 } = makeExecGh({ files: [{ path: REL_FILE }, { path: REL_FILE_G }] });
    await run({ execGh: execGh1, execGit: fakeGit.impl, fetchImpl: fetchImpl1, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls1.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    const notice = posts1.find((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`));
    expect(notice).toBeDefined();
    expect(notice?.body.content as string).toContain(REL_FILE);
    expect(notice?.body.content as string).not.toContain(REL_FILE_G);
    expect(JSON.parse(await readFile(path.join(root, REL_FILE), 'utf8')).approval.sha).toBe(STALE_SHA); // nothing re-minted from a stale ✅

    // Run 2: a fresh header brief at the current head, ✅'d.
    const { impl: baseImpl2 } = makeFetchImplByMessage([...staleMessages, refMessage({ id: NEW_HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*', timestamp: '2026-09-19T06:00:00Z' })], {
      ...staleReactions,
      [NEW_HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl2 } = withPostCapture(baseImpl2);
    const { impl: execGh2, calls: ghCalls2 } = makeExecGh({ files: [{ path: REL_FILE }, { path: REL_FILE_G }] });
    await run({ execGh: execGh2, execGit: fakeGit.impl, fetchImpl: fetchImpl2, sleepImpl: vi.fn(() => Promise.resolve()) });

    const itemF = JSON.parse(await readFile(path.join(root, REL_FILE), 'utf8'));
    const itemG = JSON.parse(await readFile(path.join(root, REL_FILE_G), 'utf8'));
    expect(itemF.approval.sha).toBe(HEAD_SHA); // re-minted against what the founder just saw
    expect(itemF.approval.message).toBe(NEW_HEADER_MESSAGE_ID);
    expect(approvalStatus(itemF, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    expect(itemG.approval).toEqual(stampedG.approval); // untouched sibling keeps its own stamp
    const mergeCall = ghCalls2.find((c) => c[0] === 'pr' && c[1] === 'merge');
    expect(mergeCall).toBeDefined();
    expect(mergeCall?.[mergeCall.indexOf('--match-head-commit') + 1]).toBe(fakeGit.state.head);
  });

  it('R4: a sibling deleted within the stamp->head range — no ledger row, no special commit shape — still lets an untouched stamped file merge', async () => {
    const REL_SIBLING = 'social/queue/2026-09-19-deleted-sibling.json';
    const stampedF = { ...BASE_ITEM, approval: signedStamp(BASE_ITEM, { sha: STALE_SHA }) };
    const baseTextF = JSON.stringify(BASE_ITEM, null, 2) + '\n';
    const stampedTextF = await seedQueueFile(QUEUE_FILE, stampedF);
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], {
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }, { path: REL_SIBLING }] });
    const { impl: execGit } = makeFakeGit({
      trees: {
        [STALE_SHA]: { [REL_FILE]: baseTextF, [REL_SIBLING]: '{"platform":"x","body":"gone","scheduledAt":"2026-09-20T00:00:00Z"}\n' },
        [HEAD_SHA]: { [REL_FILE]: stampedTextF, [REL_SIBLING]: null },
      },
    });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
  });

  it('R6: an approve row lost with a failed ledger push re-derives from the stamp on the next run, with no duplicate on the run after', async () => {
    const runOnce = async () => {
      const { impl: baseImpl } = makeFetchImplByMessage([briefMessage()], { [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh({ files: [{ path: REL_FILE }] });
      const { impl: execGit } = makeExecGit();
      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    };

    await runOnce();
    expect(readAllLedgerRows()).toHaveLength(1);
    const stampedAt = JSON.parse(await readFile(path.join(root, REL_FILE), 'utf8')).approval.at;
    await rm(path.join(root, 'social', 'feedback'), { recursive: true, force: true }); // the push that never landed

    await runOnce();
    let rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, file: REL_FILE, action: 'approve', approver: APPROVER, messageId: MESSAGE_ID, reason: null, replyId: null, ts: stampedAt });

    await runOnce();
    rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
  });

  it('R7: an edit-stamped file yields exactly one edit row and zero approve rows for that stamp — including when re-derived after the PR merged', async () => {
    const editedBody = 'On 22 Oct 2012, Taylor...';
    const { impl: baseImpl1 } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: editedBody })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl1 } = withPostCapture(baseImpl1);
    const { impl: execGh1 } = makeExecGh({ files: [{ path: REL_FILE }] });
    const { impl: execGit1 } = makeExecGit();
    await run({ execGh: execGh1, execGit: execGit1, fetchImpl: fetchImpl1, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl: vi.fn(() => ({ ok: true, findings: [] })) });

    const stampedText = await readFile(path.join(root, REL_FILE), 'utf8');
    expect(JSON.parse(stampedText).body).toBe(editedBody);
    await rm(path.join(root, 'social', 'feedback'), { recursive: true, force: true }); // the push that never landed

    const mergedRun = async () => {
      const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: editedBody })], {
        [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
      });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const execGh = vi.fn((args: string[]) => {
        if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
          return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'feature/x', state: 'MERGED', number: PR_NUMBER, isCrossRepository: false });
        }
        if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) return JSON.stringify({ files: [{ path: REL_FILE }] });
        return '';
      });
      const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });
      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    };

    await mergedRun();
    let rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pr: PR_NUMBER, file: REL_FILE, action: 'edit', editedBody, originalBody: 'hello world', replyId: 'reply-1', approver: APPROVER });
    expect(rows.filter((r) => r.action === 'approve')).toHaveLength(0);

    await mergedRun();
    rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
  });
});

// Round 4 (Codex review of the redesign): the recovery paths themselves.
// Both ran against the pre-fix code first and failed (PR body).
describe('architect redesign — round 4 recovery paths', () => {
  it('M1: a stale per-file ✅ that cannot mint falls through to a fresh header ✅ at head — the "fresh ✅ on the newest header" recovery path', async () => {
    const stampedF = { ...BASE_ITEM, approval: signedStamp(BASE_ITEM, { sha: STALE_SHA, message: MESSAGE_ID }) };
    const driftedText = await seedQueueFile(QUEUE_FILE, { ...stampedF, why: 'a rationale nobody approved' });
    const fakeGit = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: JSON.stringify(BASE_ITEM, null, 2) + '\n' }, [HEAD_SHA]: { [REL_FILE]: driftedText } } });
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), refMessage({ id: NEW_HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*' })], {
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // the file's own ✅ — on a brief older than the drift, so it can't mint
      [NEW_HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // a fresh header ✅ at the current head
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });

    await run({ execGh, execGit: fakeGit.impl, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const item = await readQueueItem();
    expect(item.approval.sha).toBe(HEAD_SHA);
    expect(item.approval.message).toBe(NEW_HEADER_MESSAGE_ID);
    const mergeCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'merge');
    expect(mergeCall).toBeDefined();
    expect(mergeCall?.[mergeCall.indexOf('--match-head-commit') + 1]).toBe(fakeGit.state.head);
  });

  it('M2: re-minting an edit stamp through a fresh header ✅ keeps it an edit stamp AND merges — an edit.at bump alone is self-clean', async () => {
    const MID_SHA = 'd'.repeat(40);
    const editedBody = 'On 22 Oct 2012, Taylor...';
    const at = '2026-09-10T00:00:00Z';
    const editedItem = { ...BASE_ITEM, body: editedBody, edit: { by: APPROVER, at, message: MESSAGE_ID, reply: 'reply-1', fromBody: BASE_ITEM.body } };
    const stamped = { ...editedItem, approval: signedStamp(editedItem, { sha: STALE_SHA, at }) };
    const driftedText = await seedQueueFile(QUEUE_FILE, { ...stamped, why: 'a rationale nobody approved' });
    const fakeGit = makeFakeGit({
      trees: {
        [STALE_SHA]: { [REL_FILE]: JSON.stringify(BASE_ITEM, null, 2) + '\n' },
        [MID_SHA]: { [REL_FILE]: JSON.stringify(stamped, null, 2) + '\n' },
        [HEAD_SHA]: { [REL_FILE]: driftedText },
      },
    });
    const { impl: baseImpl } = makeFetchImplByMessage(
      [refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE }), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: editedBody }), refMessage({ id: NEW_HEADER_MESSAGE_ID, sha: HEAD_SHA, file: '*' })],
      {
        [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // the ✏️ that produced the edit stamp — already applied
        [NEW_HEADER_MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] }, // the founder re-approves after the drift
      },
    );
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }] });

    await run({ execGh, execGit: fakeGit.impl, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl: vi.fn(() => ({ ok: true, findings: [] })) });

    const item = await readQueueItem();
    expect(item.body).toBe(editedBody);
    expect(item.approval.sha).toBe(HEAD_SHA);
    expect(item.edit.at).toBe(item.approval.at); // still an edit stamp
    expect(item.edit.fromBody).toBe(BASE_ITEM.body); // provenance untouched
    expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    const mergeCall = ghCalls.find((c) => c[0] === 'pr' && c[1] === 'merge');
    expect(mergeCall).toBeDefined(); // the poll must merge what it just legitimately re-signed
    const rows = readAllLedgerRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ action: 'edit', editedBody, originalBody: BASE_ITEM.body, replyId: 'reply-1' });
  });
});

// HIGH 3 (Codex round 1): a thread-fetch failure used to just `continue`,
// which looked identical to "no replies exist" — with ✏️ and ✅ both
// present and the founder's real edit sitting unread in a thread that
// failed to fetch, classifyReaction's own "✏️ with no reply yet, ✅ also
// present -> approve stands" fallback would stamp and merge the ORIGINAL
// caption instead of the edit. This is the exact "wrong content ships"
// scenario Codex reproduced.
describe('HIGH 3 — a failed thread fetch must never fall back to approving the original caption', () => {
  it('✏️ + ✅ present, the real edit only in a thread that fails to fetch -> no stamp, no merge, the original body survives untouched', async () => {
    const threadId = '900000000000000001';
    const draftMessage = { id: MESSAGE_ID, webhook_id: '999999999999999999', thread: { id: threadId }, content: `Draft 1 · X\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · ${REL_FILE}` };
    const { impl: baseImpl } = makeFetchImplByMessage([draftMessage], {
      [MESSAGE_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])], pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes(`/channels/${threadId}/messages`)) throw new Error('simulated Discord outage fetching thread messages');
      return baseImpl(url, init);
    });
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: `social/queue/${QUEUE_FILE}` }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const item = await readQueueItem();
    expect(item.approval).toBeUndefined(); // never stamped -- approving the original would BE the bug
    expect(item.body).toBe('hello world'); // the original caption, unchanged
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(await readLedgerLines()).toHaveLength(0);
  });
});

// Bots v2 W2 (owner 2026-09-30; docs/decisions.md): ONE approval post covers
// both halves of an IG+X pair — its ref line names every file, one ✅ stamps
// both, ANY owner reply rejects both (reason = the reply), and the poll marks
// the post ❌ itself (webhook fallback when the bot lacks Add Reactions).
describe('Bots v2 W2 — one approval post covers the whole pair', () => {
  const IG_FILE = '2026-09-20-example-ig.json';
  const IG_REL = `social/queue/${IG_FILE}`;
  const X_REL = `social/queue/${QUEUE_FILE}`;
  const POST_ID = '444444444444444444';
  const X_ITEM = { platform: 'x', body: 'x half', scheduledAt: '2026-09-20T00:00:00Z', campaign: 'mood:chip-poll:2026-09-b' };
  const IG_ITEM = { platform: 'instagram', body: 'ig half', scheduledAt: '2026-09-20T00:00:00Z', campaign: 'mood:chip-poll:2026-09-b' };
  const okPut = { ok: true, status: 204, json: async () => ({}), text: async () => '' };

  function postMessage(extra: Record<string, unknown> = {}) {
    return {
      id: POST_ID,
      webhook_id: '999999999999999999',
      timestamp: '2026-09-19T00:00:00Z',
      content: `**Tree · mood:chip-poll** · X + Instagram · PR #${PR_NUMBER}\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · ${X_REL},${IG_REL}`,
      ...extra,
    };
  }

  async function seedPair() {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    await seedQueueFile(IG_FILE, IG_ITEM);
  }

  const bothFiles = () => ({ files: [{ path: X_REL }, { path: IG_REL }] });
  const readItem = async (file: string) => JSON.parse(await readFile(path.join(root, 'social', 'queue', file), 'utf8'));
  const puts = (impl: { mock: { calls: unknown[][] } }) => impl.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PUT');
  /** GETs go to the scripted base; a reaction PUT answers with `putResponse`. */
  const withPut = (baseImpl: (url: string, init?: RequestInit) => unknown, putResponse: unknown = okPut) =>
    vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'PUT' ? putResponse : baseImpl(url, init)));

  it('one ✅ on the post stamps BOTH halves (a signed stamp per file) and merges', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage()], { [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    for (const file of [QUEUE_FILE, IG_FILE]) {
      const item = await readItem(file);
      expect(item.approval?.by).toBe(APPROVER);
      expect(item.approval?.message).toBe(POST_ID);
      expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    }
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    expect((await readLedgerLines()).map((r) => r.action)).toEqual(['approve', 'approve']);
  });

  it('a ✅ from someone who is not an approver stamps nothing', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage()], { [POST_ID]: { check: [() => jsonResponse([{ id: NON_APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect((await readItem(QUEUE_FILE)).approval).toBeUndefined();
    expect((await readItem(IG_FILE)).approval).toBeUndefined();
  });

  it('ANY owner reply to the post (no ❌ needed) rejects BOTH halves with the reply as the reason, then marks the post ❌', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'the photo is wrong for IG' })], { [POST_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(withPut(baseImpl));
    const { impl: execGh, calls: ghCalls } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.filter((c) => c[0] === 'rm').map((c) => c[1]).sort()).toEqual([IG_REL, X_REL].sort());
    const comments = ghCalls.filter((c) => c[0] === 'pr' && c[1] === 'comment').map((c) => c[c.length - 1]);
    expect(comments.sort()).toEqual([`reject: ${IG_REL} — the photo is wrong for IG`, `reject: ${X_REL} — the photo is wrong for IG`].sort());
    const rows = await readLedgerLines();
    expect(rows.map((r) => r.action)).toEqual(['reject', 'reject']);
    expect(rows.every((r) => r.reason === 'the photo is wrong for IG' && r.replyId === 'reply-1' && r.approver === APPROVER)).toBe(true);
    // The confirmation: ONE ❌ PUT on the post (not one per file), no nudge, no webhook fallback.
    const confirmations = puts(fetchImpl);
    expect(confirmations).toHaveLength(1);
    expect(String(confirmations[0][0])).toContain(`/messages/${POST_ID}/reactions/${CROSS_MARK}/@me`);
    expect((confirmations[0][1] as RequestInit).headers).toMatchObject({ Authorization: `Bot ${BOT_TOKEN}` });
    expect(posts).toHaveLength(0);
  });

  it("a reply inside the post's thread rejects both halves the same way", async () => {
    await seedPair();
    const threadId = '121212121212121212';
    const base = makeFetchImplByMessage([postMessage({ thread: { id: threadId } })], { [POST_ID]: {} }).impl;
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') return okPut;
      if (url.includes(`/channels/${threadId}/messages`)) return jsonResponse([{ id: 'thread-reply', author: { id: APPROVER_SNOWFLAKE }, content: 'wrong tone', timestamp: '2026-09-20T12:00:00Z' }]);
      return base(url);
    });
    const { impl: fetchImpl } = withPostCapture(impl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(2);
    expect((await readLedgerLines()).every((r) => r.reason === 'wrong tone')).toBe(true);
  });

  it('a reply wins over a ✅ on the same post — nothing is stamped or merged', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'hold on' })], {
      [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(withPut(baseImpl));
    const { impl: execGh, calls: ghCalls } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(2);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
  });

  it('✏️ + a reply on a two-file post is a rejection, never an edit (one caption cannot serve two platforms)', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'new caption for both' })], {
      [POST_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(withPut(baseImpl));
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl: vi.fn(() => ({ ok: true, findings: [] })) });
    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(2);
    expect((await readItem(QUEUE_FILE)).edit).toBeUndefined();
  });

  it('a bare ❌ on the post rejects both halves ("none given"), with no nudge and no extra bot reaction', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage()], { [POST_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(2);
    expect((await readLedgerLines()).every((r) => r.reason === 'none given')).toBe(true);
    expect(posts).toHaveLength(0);
    expect(puts(fetchImpl)).toHaveLength(0);
  });

  it('falls back to ONE short webhook message (flags 4, jump link) when the bot may not add reactions — and says a human action is needed', async () => {
    await seedPair();
    const forbidden = jsonResponse({ code: 50013, message: 'Missing Permissions' }, 403);
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'no' })], { [POST_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(withPut(baseImpl, forbidden));
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).startsWith(WEBHOOK_URL)) return jsonResponse({ channel_id: CHANNEL_ID, guild_id: '555000555000555000' });
        throw new Error(`unexpected global fetch url: ${url}`);
      }),
    );

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(WEBHOOK_URL);
    expect(posts[0].body.flags).toBe(4);
    expect(String(posts[0].body.content)).toContain('❌ Rejected — reason logged.');
    expect(String(posts[0].body.content)).toContain(`<https://discord.com/channels/555000555000555000/${CHANNEL_ID}/${POST_ID}>`);
    expect(String(posts[0].body.content).trimEnd().endsWith(`rejected: ${POST_ID}`)).toBe(true);
    expect(errorSpy.mock.calls.some(([msg]) => typeof msg === 'string' && msg.includes('Add Reactions'))).toBe(true);

    // A later run that can see its own fallback message in the window posts nothing more.
    const fallback = { id: 'fallback-1', webhook_id: '999999999999999999', content: String(posts[0].body.content), timestamp: new Date().toISOString() };
    const { impl: baseImpl2 } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'no' }), fallback], { [POST_ID]: {} });
    const { impl: fetchImpl2, posts: posts2 } = withPostCapture(withPut(baseImpl2, forbidden));
    await run({ execGh, execGit, fetchImpl: fetchImpl2, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(posts2).toHaveLength(0);
  });

  it('a transient failure adding the ❌ (429/5xx) posts nothing — it retries next run', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([postMessage(), replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'no' })], { [POST_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(withPut(baseImpl, jsonResponse({ message: 'rate limited' }, 429)));
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(posts).toHaveLength(0);
  });

  it('does not add a second ❌ when the bot has already marked the post (idempotent across runs)', async () => {
    await seedPair();
    const marked = postMessage({ reactions: [{ emoji: { name: '❌' }, count: 1, me: true }] });
    const { impl: baseImpl } = makeFetchImplByMessage([marked, replyMessage({ id: 'reply-1', parentId: POST_ID, content: 'no' })], { [POST_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect(puts(fetchImpl)).toHaveLength(0);
    expect(posts).toHaveLength(0);
  });

  it('every Tree notice the poll posts suppresses link previews (flags 4)', async () => {
    await seedPair();
    const { impl: baseImpl } = makeFetchImplByMessage([briefMessage(), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'bad caption' })], {
      [MESSAGE_ID]: { pencil: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: X_REL }] });
    const { impl: execGit } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()), checkDraftImpl: vi.fn(() => ({ ok: false, findings: ['length: too long'] })) });
    expect(posts.length).toBeGreaterThan(0);
    for (const p of posts) expect(p.body.flags).toBe(4);
  });
});

describe('#5989 minimal approval post — formatter output is what the poll parses', () => {
  const IG_FILE = '2026-09-20-example-ig.json';
  const IG_REL = `social/queue/${IG_FILE}`;
  const X_REL = `social/queue/${QUEUE_FILE}`;
  const POST_ID = '555555555555555555';
  const campaign = 'mood:chip-poll:2026-09-b';
  const X_ITEM = { platform: 'x', body: 'x half', scheduledAt: '2026-09-20T00:00:00Z', campaign };
  const IG_ITEM = { platform: 'instagram', body: 'ig half', scheduledAt: '2026-09-20T00:00:00Z', campaign };

  /** The webhook message exactly as Discord returns it: content, embeds, webhook_id. */
  function minimalPost() {
    const drafts = [
      { file: X_REL, ...X_ITEM, media: ['/social/library/photos/a.jpg'] },
      { file: IG_REL, ...IG_ITEM, media: ['/social/library/photos/b.jpg'] },
    ];
    const [msg] = buildApprovalPrompt({ number: PR_NUMBER, url: 'u' }, drafts, { headSha: HEAD_SHA, repo: REPO }) as Array<{ content: string; embeds: unknown[] }>;
    return { id: POST_ID, webhook_id: '999999999999999999', timestamp: '2026-09-19T00:00:00Z', content: msg.content, embeds: msg.embeds };
  }

  const readItem = async (file: string) => JSON.parse(await readFile(path.join(root, 'social', 'queue', file), 'utf8'));
  const bothFiles = () => ({ files: [{ path: X_REL }, { path: IG_REL }] });

  it('the visible content carries no ref at all, only the first embed url does', () => {
    const post = minimalPost();
    expect(post.content).not.toContain('ref');
    expect(post.content).not.toContain(HEAD_SHA);
    const embed = post.embeds[0] as { url: string; footer?: unknown; title?: unknown };
    expect(embed.footer).toBeUndefined();
    expect(embed.title).toBeUndefined();
    expect(embed.url).toBe(`https://github.com/JW-Incorporated/swift2/pull/${PR_NUMBER}?ref=${HEAD_SHA}&files=${encodeURIComponent(`${X_REL},${IG_REL}`)}`);
  });

  it('a legacy footer ref (previous round) still stamps both halves', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    await seedQueueFile(IG_FILE, IG_ITEM);
    const legacy = { ...minimalPost(), embeds: [{ footer: { text: `ref: PR #${PR_NUMBER} · ${HEAD_SHA} · ${X_REL},${IG_REL}` } }] };
    const { impl: baseImpl } = makeFetchImplByMessage([legacy], { [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect((await readItem(QUEUE_FILE)).approval?.by).toBe(APPROVER);
    expect((await readItem(IG_FILE)).approval?.by).toBe(APPROVER);
  });

  it('a legacy last-content-line ref still binds', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    const legacy = { ...refMessage({ id: POST_ID, sha: HEAD_SHA, file: X_REL }), embeds: [] };
    const { impl: baseImpl } = makeFetchImplByMessage([legacy], { [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: X_REL }] });
    const { impl: execGit } = makeExecGit();
    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
    expect((await readItem(QUEUE_FILE)).approval?.by).toBe(APPROVER);
  });

  describe('an unparseable prompt from our webhook', () => {
    const garbled = () => ({ ...minimalPost(), embeds: [{ url: `https://github.com/JW-Incorporated/swift2/pull/${PR_NUMBER}?ref=nothex&files=x` }] });
    afterEach(() => { process.exitCode = 0; });

    it('fails the job loudly when an owner reacted', async () => {
      process.exitCode = 0;
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { impl: baseImpl } = makeFetchImplByMessage([garbled()], { [POST_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh(bothFiles());
      const { impl: execGit } = makeExecGit();
      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
      expect(process.exitCode).toBe(1);
      expect(errSpy.mock.calls.some(([m]) => String(m).includes('no parseable ref'))).toBe(true);
      errSpy.mockRestore();
    });

    it('only warns (exit stays 0) when nobody reacted', async () => {
      process.exitCode = 0;
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { impl: baseImpl } = makeFetchImplByMessage([garbled()], { [POST_ID]: {} });
      const { impl: fetchImpl } = withPostCapture(baseImpl);
      const { impl: execGh } = makeExecGh(bothFiles());
      const { impl: execGit } = makeExecGit();
      await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });
      expect(process.exitCode).toBe(0);
      expect(errSpy.mock.calls.some(([m]) => String(m).startsWith('::warning::') && String(m).includes('no parseable ref'))).toBe(true);
      errSpy.mockRestore();
    });
  });

  it('an owner ✅ stamps BOTH halves and merges', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    await seedQueueFile(IG_FILE, IG_ITEM);
    const { impl: baseImpl } = makeFetchImplByMessage([minimalPost()], { [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh(bothFiles());
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    for (const file of [QUEUE_FILE, IG_FILE]) {
      const item = await readItem(file);
      expect(item.approval?.by).toBe(APPROVER);
      expect(item.approval?.message).toBe(POST_ID);
      expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: TEST_KEY }).ok).toBe(true);
    }
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
  });

  it('an owner ❌ rejects BOTH halves and stamps nothing', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    await seedQueueFile(IG_FILE, IG_ITEM);
    const { impl: baseImpl } = makeFetchImplByMessage([minimalPost()], { [POST_ID]: { cross: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(2);
    expect((await readLedgerLines()).every((r) => r.action === 'reject')).toBe(true);
    expect((await readItem(QUEUE_FILE)).approval).toBeUndefined();
  });

  it('a ✅ or ❌ from someone who is not an owner is ignored', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    await seedQueueFile(IG_FILE, IG_ITEM);
    const { impl: baseImpl } = makeFetchImplByMessage([minimalPost()], {
      [POST_ID]: { check: [() => jsonResponse([{ id: NON_APPROVER_SNOWFLAKE }])], cross: [() => jsonResponse([{ id: NON_APPROVER_SNOWFLAKE }])] },
    });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh(bothFiles());
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect((await readItem(QUEUE_FILE)).approval).toBeUndefined();
    expect((await readItem(IG_FILE)).approval).toBeUndefined();
    expect(gitCalls.filter((c) => c[0] === 'rm')).toHaveLength(0);
  });

  it('a footer that is not an exact ref line binds nothing', async () => {
    await seedQueueFile(QUEUE_FILE, X_ITEM);
    const bogus = { ...minimalPost(), embeds: [{ footer: { text: `see ref: PR #${PR_NUMBER} · ${HEAD_SHA} · ${X_REL}` } }] };
    const { impl: baseImpl } = makeFetchImplByMessage([bogus], { [POST_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh } = makeExecGh({ files: [{ path: X_REL }] });
    const { impl: execGit } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect((await readItem(QUEUE_FILE)).approval).toBeUndefined();
  });
});

// Review round 1 on the W2 branch (finding 3 and 4).
describe('Bots v2 W2 — review fixes', () => {
  const X_REL2 = `social/queue/${QUEUE_FILE}`;
  const IG_REL2 = 'social/queue/2026-09-20-example-ig.json';
  const OLD_ID = '444444444444444400';
  const NEW_ID = '444444444444444411';
  const postAt = (id: string, timestamp: string, extra: Record<string, unknown> = {}) => ({
    id,
    webhook_id: '999999999999999999',
    timestamp,
    content: `**Tree · mood** · X + Instagram · PR #${PR_NUMBER}\nref: PR #${PR_NUMBER} · ${HEAD_SHA} · ${X_REL2},${IG_REL2}`,
    ...extra,
  });
  const okPut = { ok: true, status: 204, json: async () => ({}), text: async () => '' };

  it('finding 3: a STALE reply on an older re-posted message does not override a newer message\'s ✅', async () => {
    await seedQueueFile(QUEUE_FILE, { platform: 'x', body: 'x half', scheduledAt: '2026-09-20T00:00:00Z' });
    await seedQueueFile('2026-09-20-example-ig.json', { platform: 'instagram', body: 'ig half', scheduledAt: '2026-09-20T00:00:00Z' });
    const { impl: baseImpl } = makeFetchImplByMessage(
      [postAt(OLD_ID, '2026-09-19T00:00:00Z'), postAt(NEW_ID, '2026-09-20T00:00:00Z'), replyMessage({ id: 'old-reply', parentId: OLD_ID, content: 'not this one', timestamp: '2026-09-19T01:00:00Z' })],
      { [OLD_ID]: {}, [NEW_ID]: { check: [() => jsonResponse([{ id: APPROVER_SNOWFLAKE }])] } },
    );
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: X_REL2 }, { path: IG_REL2 }] });
    const { impl: execGit, calls: gitCalls } = makeExecGit();

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(gitCalls.some((c) => c[0] === 'rm')).toBe(false);
    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(true);
    expect((await readLedgerLines()).map((r) => r.action)).toEqual(['approve', 'approve']);
  });

  it('finding 4: a ❌ confirmation that failed transiently is retried after the PR has closed (file already gone at head)', async () => {
    const replyOnPost = replyMessage({ id: 'reply-1', parentId: NEW_ID, content: 'no thanks' });
    const { impl: baseImpl } = makeFetchImplByMessage([postAt(NEW_ID, '2026-09-20T00:00:00Z'), replyOnPost], { [NEW_ID]: {} });
    const impl = vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'PUT' ? okPut : baseImpl(url, init)));
    const { impl: fetchImpl } = withPostCapture(impl);
    const execGh = vi.fn((args: string[]) => {
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
        return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'feature/x', state: 'CLOSED', number: PR_NUMBER, isCrossRepository: false });
      }
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) return JSON.stringify({ files: [{ path: X_REL2 }, { path: IG_REL2 }] });
      return '';
    });
    // Both halves were already removed by the run that rejected them.
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: {} } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    const confirmations = impl.mock.calls.filter(([, init]) => init?.method === 'PUT');
    expect(confirmations).toHaveLength(1);
    expect(String(confirmations[0][0])).toContain(`/messages/${NEW_ID}/reactions/${CROSS_MARK}/@me`);
  });
});

describe('v4 tree-auto stamps — the poll stays out of social-tree-approve.yml\'s way', () => {
  function treeAutoStamp(item: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-09-10T00:00:00Z', pr: PR_NUMBER, message: 'run 1', contentHash: contentHash(item), mediaDigest: 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', ...overrides };
    return { ...unsigned, sig: signApproval(unsigned, TEST_KEY) };
  }

  function nonOpenExecGh(state: 'MERGED' | 'CLOSED') {
    return vi.fn((args: string[]) => {
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('headRefOid,headRefName,state,number,isCrossRepository')) {
        return JSON.stringify({ headRefOid: HEAD_SHA, headRefName: 'tree/draft/x', state, number: PR_NUMBER, isCrossRepository: false });
      }
      if (args[0] === 'pr' && args[1] === 'view' && args.includes('files')) return JSON.stringify({ files: [{ path: REL_FILE }] });
      return '';
    });
  }

  it('an OPEN PR whose draft carries a tree-auto stamp (even drifted) raises no drift notice, mints nothing and never merges', async () => {
    const stamped = { ...BASE_ITEM, approval: treeAutoStamp(BASE_ITEM) };
    const drifted = { ...stamped, why: 'changed after the stamp' }; // would be an R3-style notice under v3
    const stampedText = JSON.stringify(stamped, null, 2) + '\n';
    const driftedText = await seedQueueFile(QUEUE_FILE, drifted);
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }], headRef: 'tree/draft/2026-10-09' });
    const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: stampedText }, [HEAD_SHA]: { [REL_FILE]: driftedText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`))).toBe(false);
    expect(JSON.parse(await readFile(path.join(root, REL_FILE), 'utf8')).approval.v).toBe(4);
    expect(readAllLedgerRows()).toEqual([]);
  });

  it('L7: an OPEN PR with an unknown stamp kind (v4, kind not tree-auto) is reported as a problem, never honoured or merged', async () => {
    const odd = { ...BASE_ITEM, approval: treeAutoStamp(BASE_ITEM, { kind: 'something-new' }) };
    const oddText = await seedQueueFile(QUEUE_FILE, odd);
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }], headRef: 'tree/draft/2026-10-09' });
    const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: oddText }, [HEAD_SHA]: { [REL_FILE]: oddText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(posts.some((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`))).toBe(true);
  });

  it('an already-MERGED PR with a tree-auto stamp writes NO ledger approve row (it must never count toward autonomy eligibility)', async () => {
    const stampedText = JSON.stringify({ ...BASE_ITEM, approval: treeAutoStamp(BASE_ITEM) }, null, 2) + '\n';
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const execGh = nonOpenExecGh('MERGED');
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(readAllLedgerRows()).toEqual([]);
  });

  // docs/decisions.md 2026-12-17: a peer-review stamp merges at once, so the owner's veto comes after the merge.
  it('a reply on the heads-up of a MERGED peer-review draft writes the reject row the poster reads (the veto)', async () => {
    const judge = { model: 'claude-opus-5-5', scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: '2026-09-10T00:00:00Z', bodyHash: 'sha256:x', review: { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} } };
    const item = { ...BASE_ITEM, critique: { judge } };
    const stampedText = JSON.stringify({ ...item, approval: treeAutoStamp(item, { kind: 'peer-review', by: 'judge:peer-review', verdict: 'sha256:v' }) }, null, 2) + '\n';
    const okPut = { ok: true, status: 204, json: async () => ({}), text: async () => '' };
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: HEAD_SHA, file: REL_FILE }), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'not this one' })], { [MESSAGE_ID]: {} });
    const impl = vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'PUT' ? okPut : baseImpl(url, init)));
    const { impl: fetchImpl } = withPostCapture(impl);
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });

    await run({ execGh: nonOpenExecGh('MERGED'), execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(readAllLedgerRows()).toEqual([expect.objectContaining({ action: 'reject', pr: PR_NUMBER, file: REL_FILE, reason: 'not this one' })]);
    const rows = readRejectRows(root);
    expect(vetoStatus(JSON.parse(stampedText), path.basename(REL_FILE), rows)).toMatchObject({ ok: false });
    expect(impl.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true);
  });

  it('a reply to the whole PR message of a MERGED peer-review draft writes a `*` veto row that covers every file', async () => {
    const judge = { model: 'claude-opus-5-5', scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: '2026-09-10T00:00:00Z', bodyHash: 'sha256:x', review: { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} } };
    const item = { ...BASE_ITEM, critique: { judge } };
    const stamped = { ...item, approval: treeAutoStamp(item, { kind: 'peer-review', by: 'judge:peer-review', verdict: 'sha256:v' }) };
    const okPut = { ok: true, status: 204, json: async () => ({}), text: async () => '' };
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: HEAD_SHA, file: '*' }), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'none of these' })], { [MESSAGE_ID]: {} });
    const impl = vi.fn(async (url: string, init?: RequestInit) => (init?.method === 'PUT' ? okPut : baseImpl(url, init)));
    const { impl: fetchImpl } = withPostCapture(impl);
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: JSON.stringify(stamped, null, 2) + '\n' } } });

    await run({ execGh: nonOpenExecGh('MERGED'), execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(readAllLedgerRows()).toEqual([expect.objectContaining({ action: 'reject', pr: PR_NUMBER, file: '*', reason: 'none of these' })]);
    expect(vetoStatus(stamped, path.basename(REL_FILE), readRejectRows(root))).toMatchObject({ ok: false });
  });

  it('the same reply on a MERGED tree-auto draft writes nothing (only a peer-review stamp can be vetoed after the merge)', async () => {
    const stampedText = JSON.stringify({ ...BASE_ITEM, approval: treeAutoStamp(BASE_ITEM) }, null, 2) + '\n';
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: HEAD_SHA, file: REL_FILE }), replyMessage({ id: 'reply-1', parentId: MESSAGE_ID, content: 'not this one' })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl } = withPostCapture(baseImpl);
    const { impl: execGit } = makeFakeGit({ trees: { [HEAD_SHA]: { [REL_FILE]: stampedText } } });

    await run({ execGh: nonOpenExecGh('MERGED'), execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(readAllLedgerRows()).toEqual([]);
  });
});

describe('v4 tree-auto stamps are honoured only on tree/draft/* branches (L7)', () => {
  it('a valid tree-auto stamp on a feature branch raises a notice and never merges', async () => {
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-09-10T00:00:00Z', pr: PR_NUMBER, message: 'run 1', contentHash: contentHash(BASE_ITEM), mediaDigest: 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' };
    const stamped = { ...BASE_ITEM, approval: { ...unsigned, sig: signApproval(unsigned, TEST_KEY) } };
    const text = await seedQueueFile(QUEUE_FILE, stamped);
    const { impl: baseImpl } = makeFetchImplByMessage([refMessage({ id: MESSAGE_ID, sha: STALE_SHA, file: REL_FILE })], { [MESSAGE_ID]: {} });
    const { impl: fetchImpl, posts } = withPostCapture(baseImpl);
    const { impl: execGh, calls: ghCalls } = makeExecGh({ files: [{ path: REL_FILE }], headRef: 'feature/not-a-tree-branch' });
    const { impl: execGit } = makeFakeGit({ trees: { [STALE_SHA]: { [REL_FILE]: text }, [HEAD_SHA]: { [REL_FILE]: text } } });

    await run({ execGh, execGit, fetchImpl, sleepImpl: vi.fn(() => Promise.resolve()) });

    expect(ghCalls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    const notice = posts.find((p) => typeof p.body.content === 'string' && (p.body.content as string).includes(`notice: PR #${PR_NUMBER}`));
    expect(notice?.body.content as string).toContain('only honoured on tree/draft');
  });
});
