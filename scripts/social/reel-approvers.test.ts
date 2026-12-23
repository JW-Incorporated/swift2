// Which ✅ approves a reel: the owner's, on the one message that holds the reel's own video. Photos stay as they were.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { OWNER_DISCORD_ID } from '../marjorie/lib/chat-inbox.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { makeFakeGit } from './lib/fake-git.test-helper';
import { approvalStatus, contentHash, signApproval } from './lib/queue.mjs';
import { slidePictureName } from './lib/carousel-item.mjs';
import { carouselItem } from './lib/carousel-test-item.ts';
import { reelAssetName, reelDeadline } from './lib/reel-item.mjs';
import { REEL_APPROVERS } from './lib/reel-policy.mjs';
import { reelItem } from './lib/reel-test-item.ts';
import { story, type Story } from './lib/story-test-item.ts';
// @ts-expect-error — plain .mjs module, no type declarations
import { run } from './social-approval-poll.mjs';
import { stampFiles } from './stamp-approval.mjs';

/** The owner's yes, for tests only. */
const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('./lib/reel-policy.mjs', async (original) => {
  const real = await original<typeof import('./lib/reel-policy.mjs')>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});

const [OWNER, OTHER] = SOCIAL_APPROVERS;
const KEY = 'test-signing-key';
const SHA = 'a'.repeat(40);
const FILE = 'social/queue/twelve-worlds.json';
const MESSAGE = '222222222222222222';
const HOOK = 'https://discord.com/api/webhooks/999999999999999999/faketoken';
const MARKS: Record<string, string> = { '✅': '%E2%9C%85', '❌': '%E2%9D%8C', '✏️': '%E2%9C%8F%EF%B8%8F' };
const photo = { platform: 'x', body: 'hello world', scheduledAt: '2026-12-20T00:00:00Z' };
const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
type Reel = ReturnType<typeof reelItem>;
type Message = { id?: string; target?: string; files?: object[]; marks?: Record<string, string[]>; reply?: string; minute?: number };

let root: string;
let cwd: string;
let env: NodeJS.ProcessEnv;
beforeEach(() => {
  plan.accepted = true;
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

const video = (item: Reel = reelItem(), change = {}) => [{ filename: reelAssetName(item), size: item.video.bytes, ...change }];
const signed = (item: Record<string, unknown>, by: string, stamp: Record<string, unknown> = {}) => {
  const unsigned = { v: 3, by, at: new Date().toISOString(), pr: 1, message: 'm', sha: SHA, contentHash: contentHash(item), ...stamp };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
};
const byVideo = { v: 5, kind: 'reel-video', video: reelItem().video.sha256 };

/** One run of the real poll over one PR with one draft. A message holds the reel's video unless it says otherwise. */
async function poll(item: object, messages: Message[], { git = makeFakeGit({ trees: { [SHA]: { [FILE]: JSON.stringify(item) } }, head: SHA, root }), push = () => '', now }: { git?: ReturnType<typeof makeFakeGit>; push?: () => string; now?: () => Date } = {}) {
  const at = git.state.trees[git.state.head][FILE];
  if (at) writeFileSync(FILE, at);
  const merged: string[][] = [];
  const said: string[] = [];
  const execGh = (args: string[]) => {
    if (args[1] === 'merge') merged.push(args);
    if (args[1] !== 'view') return '';
    return JSON.stringify(args.includes('files') ? { files: [{ path: FILE }] } : { headRefOid: SHA, headRefName: 'tree/draft/x', state: 'OPEN', number: 9, isCrossRepository: false });
  };
  const list = messages.flatMap(({ id = MESSAGE, target = FILE, files = video(), reply, minute = 0 }) => [
    { id, webhook_id: '999999999999999999', timestamp: `2026-12-13T00:${String(minute).padStart(2, '0')}:00Z`, content: `Draft\nref: PR #9 · ${SHA} · ${target}`, attachments: files },
    ...(reply ? [{ id: '333333333333333333', author: { id: reply.replace('discord:', '') }, content: 'another caption', timestamp: '2026-12-13T01:00:00Z', message_reference: { message_id: id } }] : []),
  ]);
  const fetchImpl = async (url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === 'POST') said.push(JSON.parse(String(init.body)).content);
    const mark = Object.keys(MARKS).find((m) => url.includes(`/reactions/${MARKS[m]}`));
    if (mark) return json((messages.find((m) => url.includes(`/messages/${m.id ?? MESSAGE}/`))?.marks?.[mark] ?? []).map((id) => ({ id: id.replace('discord:', '') })));
    return json(url.includes('/messages?') ? list : {});
  };
  const execGit = (args: string[]) => (args[0] === 'push' && args[2].endsWith('tree/draft/x') ? push() : git.impl(args));
  const crashed = await run({ execGh, execGit, fetchImpl, sleepImpl: async () => {}, checkDraftImpl: () => ({ ok: true, findings: [] }), ...(now ? { now } : {}) }).then(() => null, (err: Error) => err.message);
  const tree = git.state.trees[git.state.head][FILE];
  return { item: tree ? JSON.parse(tree) : null, merged: merged.length, said: said.join('\n'), git, crashed };
}
const refused = (result: Awaited<ReturnType<typeof poll>>) => {
  expect(result.item.approval).toBeUndefined();
  expect(result.merged).toBe(0);
};

it('is the one id that the rest of the repo calls the owner, and the photo list is unchanged', () => {
  expect(REEL_APPROVERS).toEqual([`discord:${OWNER_DISCORD_ID}`]);
  expect(SOCIAL_APPROVERS).toEqual([...REEL_APPROVERS, OTHER]);
});

describe('the owner\'s ✅ on a reel', () => {
  const ok = { '✅': [OWNER] };
  it.each([['alone', [OWNER]], ['after the other founder', [OTHER, OWNER]]])('%s, on the message with its video, approves it and signs which message and which video', async (_n, who) => {
    const { item, merged } = await poll(reelItem(), [{ marks: { '✅': who } }]);
    expect(item.approval).toMatchObject({ v: 5, kind: 'reel-video', by: OWNER, message: MESSAGE, video: reelItem().video.sha256 });
    expect(approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: KEY })).toEqual({ ok: true });
    for (const change of [{ message: '1' }, { video: 'b'.repeat(64) }, { sha: 'b'.repeat(40) }]) {
      expect(approvalStatus({ ...item, approval: { ...item.approval, ...change } }, { approvers: SOCIAL_APPROVERS, key: KEY }).ok).toBe(false);
    }
    expect(merged).toBe(1);
  });
  it.each<[string, Message]>([
    ['on the message for the whole PR', { target: '*' }],
    ['on a message for the whole PR that has a video', { target: '*', files: video() }],
    ['on a message without a video, like a photo\'s', { files: [] }],
    ['on a message for several items', { target: `${FILE},social/queue/other.json` }],
    ['on a message with two files', { files: [...video(), ...video()] }],
  ])('%s does nothing, and he is told why', async (_n, message) => {
    const result = await poll(reelItem(), [{ marks: ok, ...message }]);
    refused(result);
    expect(result.said).toContain('the one that holds its video');
  });
  it.each<[string, Message]>([
    ['size', { files: video(reelItem(), { size: 3 }) }],
    ['name', { files: video(reelItem(), { filename: 'twelve-worlds-000000000000.mp4' }) }],
  ])('on its own message does nothing when the file has another %s, and he is told that and how to get a new one', async (_n, message) => {
    const result = await poll(reelItem(), [{ marks: ok, ...message }]);
    refused(result);
    expect(result.said).toMatch(/Discord may have changed the file[\s\S]*starts social-approval-notify for this PR/);
  });
  it('counts on a good message when a broken one could not be deleted, and the stamp names the good one', async () => {
    const broken = { id: '444444444444444444', files: video(reelItem(), { size: 3 }), minute: 5 };
    refused(await poll(reelItem(), [{}, { ...broken, marks: ok }]));
    const { item } = await poll(reelItem(), [{ marks: ok }, { ...broken, marks: ok }]);
    expect(item.approval.message).toBe(MESSAGE);
  });
  it('does nothing once the reel has expired, and he is told', async () => {
    const result = await poll(reelItem({ timing: 'news', scheduledAt: new Date(Date.now() - 49 * 3_600_000).toISOString() }), [{ marks: ok }]);
    refused(result);
    expect(result.said).toContain('expired');
  });
  it.each<[string, Message]>([['on its message', {}], ['on the message for the whole PR', { target: '*' }]])('%s does nothing while the plan is not accepted', async (_n, message) => {
    plan.accepted = false;
    const result = await poll(reelItem(), [{ marks: ok, ...message }]);
    refused(result);
    expect(result.said).toContain('has not accepted the plan');
  });
});

describe('two polls at the same time', () => {
  const marks = { '✅': [OWNER] };
  it('the one that read the PR before the other stamped it neither stamps nor merges', async () => {
    const first = await poll(reelItem(), [{ marks }]);
    const stamped = first.item.approval;
    const second = await poll(reelItem(), [{ marks }], { git: first.git });
    expect([first.merged, second.merged]).toEqual([1, 0]);
    expect(second.item.approval).toEqual(stamped);
    expect(first.git.state.commits).toBe(1);
  });
  it('the one whose push is refused does not merge', async () => {
    const late = await poll(reelItem(), [{ marks }], { push: () => { throw new Error('rejected: non-fast-forward'); } });
    expect(late.merged).toBe(0);
  });
});

describe('the other founder', () => {
  it.each<[string, Message]>([['its own message', {}], ['a message for the whole PR', { target: '*' }]])('does not approve a reel on %s', async (_n, message) => {
    refused(await poll(reelItem(), [{ marks: { '✅': [OTHER] }, ...message }]));
  });
  it('cannot change its caption or hold up the owner\'s ✅ on its message', async () => {
    const result = await poll(reelItem(), [{ marks: { '✅': [OWNER], '✏️': [OTHER], '❌': [OTHER] }, reply: OTHER }]);
    expect(result.item.body).toBe(reelItem().body);
    expect(result.item.approval.by).toBe(OWNER);
  });
  it.each<[string, Message]>([['its own message', {}], ['a message for the whole PR', { target: '*' }]])('still approves a photo on %s, with the stamp photos always had', async (_n, message) => {
    const result = await poll(photo, [{ marks: { '✅': [OTHER] }, files: [], ...message }]);
    expect(Object.keys(result.item.approval)).toEqual(['v', 'by', 'at', 'pr', 'sha', 'message', 'contentHash', 'sig']);
    expect(result.item.approval).toMatchObject({ v: 3, by: OTHER });
    expect(result.merged).toBe(1);
  });
});

it('the owner\'s ❌ rejects a reel on any message, also one without its video', async () => {
  expect((await poll(reelItem(), [{ files: [], marks: { '❌': [OWNER] } }])).item).toBeNull();
});

describe('a stamp that is already there', () => {
  const check = (item: Record<string, unknown>) => approvalStatus(item, { approvers: SOCIAL_APPROVERS, key: KEY });
  const late = { ...byVideo, at: new Date(reelDeadline(reelItem()) + 60_000).toISOString() };
  it.each<[string, Record<string, unknown>, string]>([
    ['is a photo\'s', signed(reelItem(), OWNER), 'the one that holds its video'],
    ['is the other founder\'s', signed(reelItem(), OTHER, byVideo), 'cannot approve a reel'],
    ['was given for another video', signed(reelItem(), OWNER, { ...byVideo, video: 'b'.repeat(64) }), 'not the video of this reel'],
    ['was given after it expired', signed(reelItem(), OWNER, late), 'expired'],
  ])('is refused when it %s, for merging and for posting', async (_n, item, reason) => {
    expect(check(item)).toEqual({ ok: false, reason: expect.stringContaining(reason) });
    expect((await poll(item, [{}])).merged).toBe(0);
  });
  it('counts when it is right, and not while the plan is not accepted', async () => {
    const item = signed(reelItem(), OWNER, byVideo);
    expect([check(item).ok, (await poll(item, [{}])).merged]).toEqual([true, 1]);
    plan.accepted = false;
    expect([check(item).ok, (await poll(item, [{}])).merged]).toEqual([false, 0]);
  });
  it('of a reel\'s kind means nothing on a photo, and a photo\'s own is as good as before', async () => {
    plan.accepted = false;
    expect(check(signed(photo, OWNER, byVideo))).toEqual({ ok: false, reason: 'malformed approval record' });
    expect([check(signed(photo, OTHER)).ok, (await poll(signed(photo, OTHER), [{ files: [] }])).merged]).toEqual([true, 1]);
  });
});

it('the stamp itself cannot be written on a reel without all of that', () => {
  const stamp = (item: object, by: string, hash?: string, at = new Date()) => {
    writeFileSync(FILE, JSON.stringify(item));
    const { ok } = stampFiles([FILE], { by, at: at.toISOString(), pr: 9, message: 'm', sha: SHA, key: KEY, root, shown: hash } as never);
    expect(JSON.parse(readFileSync(FILE, 'utf8')).approval !== undefined).toBe(ok);
    return ok;
  };
  const hash = reelItem().video.sha256;
  expect([stamp(reelItem(), OTHER, hash), stamp(reelItem(), OWNER), stamp(reelItem(), OWNER, 'b'.repeat(64)), stamp(reelItem(), OWNER, hash, new Date(reelDeadline(reelItem()) + 60_000))]).toEqual([false, false, false, false]);
  expect([stamp(reelItem(), OWNER, hash), stamp(photo, OTHER)]).toEqual([true, true]);
  plan.accepted = false;
  expect([stamp(reelItem(), OWNER, hash), stamp(photo, OTHER)]).toEqual([false, true]);
});

describe('a carousel', () => {
  const item = carouselItem();
  const pictures = item.slides.map((s, i) => ({ filename: slidePictureName(item, i), size: s.bytes }));
  const marks = { '✅': [OWNER] };
  it('is approved by the owner on the message with all its pictures, and the stamp signs message and pictures', async () => {
    const result = await poll(item, [{ marks, files: pictures }]);
    expect(result.item.approval).toMatchObject({ v: 5, kind: 'carousel-pictures', by: OWNER, message: MESSAGE, pictures: item.slides.map((s) => s.sha256).join(',') });
    expect(result.item.approval.video).toBeUndefined();
    const reordered = await poll(item, [{ marks, files: [...pictures].reverse() }]);
    expect(reordered.item.approval.pictures).toBe(result.item.approval.pictures);
    expect(result.merged).toBe(1);
    const check = (change: object) => approvalStatus({ ...result.item, approval: { ...result.item.approval, ...change } }, { approvers: SOCIAL_APPROVERS, key: KEY }).ok;
    expect([check({}), check({ message: '1' }), check({ pictures: 'b' }), check({ kind: 'reel-video', video: reelItem().video.sha256 })]).toEqual([true, false, false, false]);
  });
  it.each<[string, Message, string]>([
    ['with one picture missing', { files: pictures.slice(1) }, 'the one that holds its pictures'],
    ['with two pictures under each other\'s number', { files: pictures.map((p, i) => (i < 2 ? { ...p, filename: p.filename.replace(/-[12]-([0-9a-f]{12})/, `-${2 - i}-$1`) } : p)) }, 'Discord may have changed the file'],
    ['with one picture twice and another missing', { files: pictures.map((p, i) => (i === 1 ? pictures[0] : p)) }, 'Discord may have changed the file'],
    ['with one picture of another size', { files: pictures.map((p, i) => (i === 3 ? { ...p, size: 1 } : p)) }, 'Discord may have changed the file'],
    ['with another picture', { files: pictures.map((p, i) => (i === 3 ? { ...p, filename: 'x.jpg' } : p)) }, 'Discord may have changed the file'],
    ['for the whole PR', { target: '*', files: pictures }, 'the one that holds its pictures'],
  ])('is not approved on a message %s, and he is told why', async (_n, message, reason) => {
    const result = await poll(item, [{ marks, ...message }]);
    refused(result);
    expect(result.said).toContain(reason);
  });
  it('is not approved by the other founder, nor with a photo\'s stamp, nor while the plan is off', async () => {
    refused(await poll(item, [{ marks: { '✅': [OTHER] }, files: pictures }]));
    expect(approvalStatus(signed(item, OWNER), { approvers: SOCIAL_APPROVERS, key: KEY }).ok).toBe(false);
    plan.accepted = false;
    refused(await poll(item, [{ marks, files: pictures }]));
  });
});

describe('a story', () => {
  const still = (item: Story) => ({ filename: slidePictureName(item, 0), size: item.slides[0].bytes });
  const marks = { '✅': [OWNER] };
  /** The afternoon before the story of 2027-03-13 goes out. By the real clock the poll finds it over from that day on, and approves nothing. */
  const inTime = { now: () => new Date('2027-03-12T16:00:00Z') };
  it('is approved by the owner on the message with its still, and not on any other', async () => {
    const item = await story();
    const { item: stamped, merged } = await poll(item, [{ marks, files: [still(item)] }], inTime);
    expect(stamped.approval).toMatchObject({ v: 5, kind: 'story-still', by: OWNER, still: item.slides[0].sha256 });
    expect(merged).toBe(1);
    const other = await poll(item, [{ marks, files: [{ ...still(item), filename: 'x.jpg' }] }], inTime);
    refused(other);
    expect(other.said).toContain('the still on its message does not have');
    refused(await poll(item, [{ marks: { '✅': [OTHER] }, files: [still(item)] }], inTime));
  });
  it('is not approved after its end', async () => {
    const item = await story('day', { scheduledAt: '2026-03-13T09:00:00.000Z' });
    refused(await poll(item, [{ marks, files: [still(item)] }]));
  });
});
