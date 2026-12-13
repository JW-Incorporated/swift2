// Whose Discord ✅ counts: for a reel only the founder who takes the decisions, for a photo both.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { OWNER_DISCORD_ID } from '../marjorie/lib/chat-inbox.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { makeFakeGit } from './lib/fake-git.test-helper';
import { approvalStatus, contentHash, signApproval } from './lib/queue.mjs';
import { REEL_APPROVERS } from './lib/reel-item.mjs';
import { reelItem } from './lib/reel-test-item.ts';
// @ts-expect-error — plain .mjs module, no type declarations
import { run } from './social-approval-poll.mjs';
import { stampFiles } from './stamp-approval.mjs';

const [OWNER, OTHER] = SOCIAL_APPROVERS;
const KEY = 'test-signing-key';
const SHA = 'a'.repeat(40);
const FILE = 'social/queue/2026-12-20-piece.json';
const HOOK = 'https://discord.com/api/webhooks/999999999999999999/faketoken';
const MARKS: Record<string, string> = { '✅': '%E2%9C%85', '❌': '%E2%9D%8C', '✏️': '%E2%9C%8F%EF%B8%8F' };
const photo = { platform: 'x', body: 'hello world', scheduledAt: '2026-12-20T00:00:00Z' };
const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });

let root: string;
let cwd: string;
let env: NodeJS.ProcessEnv;
beforeEach(() => {
  [cwd, env] = [process.cwd(), process.env];
  root = mkdtempSync(path.join(tmpdir(), 'reel-approvers-'));
  mkdirSync(path.join(root, 'social/queue'), { recursive: true });
  process.chdir(root);
  process.env = { ...env, DISCORD_BOT_TOKEN: 'fake', SOCIAL_APPROVAL_WEBHOOK_URL: HOOK, SOCIAL_APPROVAL_KEY: KEY, GH_TOKEN: 'fake', REPO: 'x/y' };
  vi.stubGlobal('fetch', vi.fn(async () => json({ channel_id: '111111111111111111' })));
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.chdir(cwd);
  process.env = env;
  process.exitCode = 0;
  rmSync(root, { recursive: true, force: true });
});

const signed = (item: Record<string, unknown>, by: string) => {
  const unsigned = { v: 3, by, at: '2026-12-13T00:00:00Z', pr: 1, message: 'm', sha: SHA, contentHash: contentHash(item) };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
};

/** One run of the real poll over one PR with one draft. `marks` = who put what on the message, in Discord's order. */
async function poll(item: object, marks: Record<string, string[]>, { target = FILE, reply }: { target?: string; reply?: string } = {}) {
  const text = JSON.stringify(item);
  writeFileSync(FILE, text);
  const git = makeFakeGit({ trees: { [SHA]: { [FILE]: text } }, head: SHA, root });
  const merged: string[][] = [];
  const execGh = (args: string[]) => {
    if (args[1] === 'merge') merged.push(args);
    if (args[1] !== 'view') return '';
    return JSON.stringify(args.includes('files') ? { files: [{ path: FILE }] } : { headRefOid: SHA, headRefName: 'tree/draft/x', state: 'OPEN', number: 9 });
  };
  const messages = [
    { id: '222222222222222222', webhook_id: '999999999999999999', timestamp: '2026-12-13T00:00:00Z', content: `Draft\nref: PR #9 · ${SHA} · ${target}` },
    ...(reply ? [{ id: '333333333333333333', author: { id: reply.replace('discord:', '') }, content: 'another caption', timestamp: '2026-12-13T01:00:00Z', message_reference: { message_id: '222222222222222222' } }] : []),
  ];
  const fetchImpl = async (url: string) => {
    const mark = Object.keys(MARKS).find((m) => url.includes(`/reactions/${MARKS[m]}`));
    if (mark) return json((marks[mark] ?? []).map((id) => ({ id: id.replace('discord:', '') })));
    return json(url.includes('/messages?') ? messages : {});
  };
  await run({ execGh, execGit: git.impl, fetchImpl, sleepImpl: async () => {}, checkDraftImpl: () => ({ ok: true, findings: [] }) });
  const tree = git.state.trees[git.state.head][FILE];
  return { item: tree ? JSON.parse(tree) : null, merged: merged.length };
}

it('is the one id that the rest of the repo calls the owner, and the photo list is unchanged', () => {
  expect(REEL_APPROVERS).toEqual([`discord:${OWNER_DISCORD_ID}`]);
  expect(SOCIAL_APPROVERS).toEqual([...REEL_APPROVERS, OTHER]);
});

describe.each([['on its own message', FILE], ['on a message for the whole PR', '*']])('a ✅ %s', (_n, target) => {
  it('of the other founder does not approve or merge a reel', async () => {
    const result = await poll(reelItem(), { '✅': [OTHER] }, { target });
    expect(result.item.approval).toBeUndefined();
    expect(result.merged).toBe(0);
  });
  it('of the owner approves a reel, also when the other founder was first', async () => {
    const result = await poll(reelItem(), { '✅': [OTHER, OWNER] }, { target });
    expect(result.item.approval.by).toBe(OWNER);
    expect(approvalStatus(result.item, { approvers: SOCIAL_APPROVERS, key: KEY })).toEqual({ ok: true });
    expect(result.merged).toBe(1);
  });
  it('of the other founder still approves a photo', async () => {
    const result = await poll(photo, { '✅': [OTHER] }, { target });
    expect(result.item.approval.by).toBe(OTHER);
    expect(result.merged).toBe(1);
  });
});

it('the other founder cannot change a reel\'s caption or hold up the owner\'s ✅ on its message', async () => {
  const result = await poll(reelItem(), { '✅': [OWNER], '✏️': [OTHER], '❌': [OTHER] }, { reply: OTHER });
  expect(result.item.body).toBe(reelItem().body);
  expect(result.item.approval.by).toBe(OWNER);
});

it('a reel already stamped in his name is not merged', async () => {
  expect((await poll(signed(reelItem(), OTHER), {})).merged).toBe(0);
  expect((await poll(signed(photo, OTHER), {})).merged).toBe(1);
});

it('a valid signature in his name is refused for a reel when posting, and kept for a photo', () => {
  const check = (item: Record<string, unknown>, by: string) => approvalStatus(signed(item, by), { approvers: SOCIAL_APPROVERS, key: KEY });
  expect(check(reelItem(), OTHER)).toMatchObject({ ok: false, reason: expect.stringContaining('cannot approve a reel') });
  expect([check(reelItem(), OWNER).ok, check(photo, OTHER).ok]).toEqual([true, true]);
});

it('the stamp itself cannot be written in his name on a reel', () => {
  const stamp = (item: object, by: string) => {
    writeFileSync(FILE, JSON.stringify(item));
    return stampFiles([FILE], { by, at: '2026-12-13T00:00:00Z', pr: 9, message: 'm', sha: SHA, key: KEY, root } as never).ok;
  };
  expect(stamp(reelItem(), OTHER)).toBe(false);
  expect(JSON.parse(readFileSync(FILE, 'utf8')).approval).toBeUndefined();
  expect([stamp(reelItem(), OWNER), stamp(photo, OTHER)]).toEqual([true, true]);
});
