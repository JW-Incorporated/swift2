// The proposed way reels get approved (lib/reel-approval.mjs). Off until the owner accepts it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApprovalPrompt, sendApprovalPrompt } from './approval-prompt.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { buildJudgeRecord } from './lib/judge-rubric.mjs';
import { contentHash, signApproval } from './lib/queue.mjs';
import { ownerApproved, treeReelRefusal } from './lib/reel-approval.mjs';
import { SERIES } from './lib/blank-spaces-series.mjs';
import { OWNER_ONLY_REELS, ownerOnlyReel } from './lib/owner-only-reels.mjs';
import { judgedContent, reelApprovalProblem, reelAssetName, reelDeadline, validateReelItem } from './lib/reel-item.mjs';
import { filterAlreadyStamped, makeGitState } from './lib/stamp-health.mjs';
import { makeFakeGit } from './lib/fake-git.test-helper';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';
import { runCli, stampTreeAuto } from './stamp-tree-auto.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';

/** The owner's yes, for tests only. */
const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('./lib/reel-policy.mjs', async (original) => {
  const real = await original<typeof import('./lib/reel-policy.mjs')>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => { plan.accepted = true; });

const KEY = 'test-signing-key';
const SHA = 'c'.repeat(40);
const PR = { number: 9, url: 'https://github.com/x/y/pull/9' };
const FILE = 'social/queue/twelve-worlds.json';

/** The posted record of a reel, as the lane writes it, approved by the owner unless told otherwise. */
function postedReel(reelId: string, platform = 'instagram', approval: Record<string, unknown> = {}, key = KEY) {
  const item = reelItem({ reelId, media: [`/social/library/reels/${reelId}.jpg`], targets: ['facebook', 'instagram'] });
  const unsigned = { v: 5, kind: 'reel-video', by: SOCIAL_APPROVERS[0], at: new Date().toISOString(), pr: 1, message: 'm', sha: SHA, video: item.video.sha256, contentHash: contentHash(item), ...approval };
  return { ...item, targets: undefined, approval: { ...unsigned, sig: signApproval(unsigned, key) }, platform, postedAt: '2026-12-13T01:00:00Z', platformPostId: '1', url: 'https://ig/1' };
}
const five = ['a', 'b', 'c', 'd', 'e'].map((id) => postedReel(id));

it('is off until the owner accepts it', () => {
  plan.accepted = false;
  expect(treeReelRefusal({ posted: five, key: KEY, judgeKey: 'j' })).toMatchObject({ wait: false, reason: expect.stringContaining('nobody has decided') });
  expect(ownerApproved(five[0], KEY)).toBe(false);
});

describe('when Tree may approve', () => {
  const ask = (posted: unknown[], judgeKey = 'j') => treeReelRefusal({ posted, key: KEY, judgeKey } as never)?.reason ?? null;

  it('only after five reels that the owner approved have been posted', () => {
    expect(ask([])).toContain('0 of them');
    expect(ask(five.slice(0, 4))).toContain('4 of them');
    expect(ask(five)).toBeNull();
  });
  it('counts a reel on two platforms once', () => {
    expect(ask([...five.slice(0, 4), postedReel('a', 'facebook')])).toContain('4 of them');
  });
  it.each([
    ['approved by Tree', { ...five[4], approval: { ...five[4].approval, v: 4, kind: 'tree-auto', by: 'tree:auto', mediaDigest: 'sha256:x' } }],
    ['approved without its video, the way a photo is', postedReel('e', 'instagram', { v: 3 })],
    ['approved on a message with another video', postedReel('e', 'instagram', { video: 'b'.repeat(64) })],
    ['approved after it had expired', postedReel('e', 'instagram', { at: new Date(reelDeadline(reelItem()) + 60_000).toISOString() })],
    ['with the message of the approval changed', { ...five[4], approval: { ...five[4].approval, message: 'n' } }],
    ['signed with another key', postedReel('e', 'instagram', {}, 'forged')],
    ['approved by somebody else', postedReel('e', 'instagram', { by: 'discord:11111111111111111' })],
    ['approved by the other founder', postedReel('e', 'instagram', { by: SOCIAL_APPROVERS[1] })],
    ['with the approval of another piece', { ...five[4], approval: five[0].approval }],
    ['with another video', { ...five[4], video: { ...five[4].video, sha256: 'b'.repeat(64) } }],
    ['on a platform he did not approve it for', { ...five[4], platform: 'tiktok' }],
    ['without an approval', { ...five[4], approval: undefined }],
    ['that is a photo', { ...five[4], mediaKind: 'photo' }],
  ])('does not count a record %s', (_n, record) => {
    expect(ownerApproved(five[4], KEY)).toBe(true);
    expect(ownerApproved(record, KEY)).toBe(false);
    expect(ask([...five.slice(0, 4), record])).toContain('4 of them');
  });
  it('never without the judge', () => expect(ask(five, '')).toContain('judge'));
});

describe('in Tree\'s workflow', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'reel-approval-'));
    for (const d of ['queue', 'posted']) mkdirSync(path.join(root, 'social', d), { recursive: true });
    writeFileSync(path.join(root, FILE), JSON.stringify(reelItem()));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const record = (r: { reelId: string }) => writeFileSync(path.join(root, `social/posted/${r.reelId}--instagram.json`), JSON.stringify(r));
  const stamp = (options = {}) => stampTreeAuto([FILE], { pr: 9, at: new Date().toISOString(), key: KEY, judgeKey: 'j', root, checkDraftsImpl: () => ({ ok: true, output: '' }), readMediaImpl: () => Buffer.from('p'), ...options } as never);

  it('no longer waits for the owner\'s first ones: with the peer review it waits only for the judge, without a red run', () => {
    five.slice(0, 4).forEach(record);
    expect(stamp()).toMatchObject({ ok: false, pending: true, stamped: [], reason: expect.stringContaining('waiting for the judge') });
    const said: string[] = [];
    expect(runCli(['--pr', '9', FILE], { env: { SOCIAL_JUDGE_KEY: 'j' }, stampImpl: () => stamp(), log: (l: string) => said.push(l) } as never)).toBe(0);
    expect(said.join()).toContain('waiting for the judge');
    expect(said.join()).not.toContain('waiting for the owner');
    writeFileSync(path.join(root, FILE), JSON.stringify(reelItem({ scheduledAt: new Date(Date.now() - 15 * 86_400_000).toISOString() })));
    expect(stamp()).toMatchObject({ ok: false, reason: expect.stringContaining('expired') });
    plan.accepted = false;
    const off = stamp();
    expect(off).toMatchObject({ ok: false, reason: expect.stringContaining('nobody has decided') });
    expect(off.pending).toBeUndefined();
  });

  it('the first gate lets a reel through only with the plan on', () => {
    const gate = () => evaluateGate({
      actor: 'sffan15-sys', pr: { state: 'open', base: 'main', headRef: 'tree/draft/x', headSha: SHA, author: 'claude[bot]', cross: false }, commitAuthors: ['claude[bot]'],
      changes: [{ status: 'A', path: FILE, mode: '100644', size: 900 }], drafts: { [FILE]: reelItem() },
    } as never);
    plan.accepted = false;
    expect(gate().ok).toBe(false);
    plan.accepted = true;
    expect(gate()).toMatchObject({ ok: true, queueFiles: [FILE] });
  });
});

describe('a reel made by hand under an exception (lib/owner-only-reels.mjs)', () => {
  const [[id, { stories, lifted, films, retired }]] = Object.entries(OWNER_ONLY_REELS);
  const as = (tree: boolean, item: Record<string, unknown>) => reelApprovalProblem(item as never, tree
    ? { v: 4, by: 'tree:auto', at: new Date().toISOString() } as never
    : { v: 5, by: SOCIAL_APPROVERS[0], at: new Date().toISOString(), video: (item.video as { sha256: string }).sha256 } as never);
  const disguises: [string, Record<string, unknown>][] = [
    ['under its own name', { reelId: id }],
    ['with a date behind its name', { reelId: `${id}-20261215` }],
    ...films.map((sha256, i): [string, Record<string, unknown>] => [`renamed, with the file of version ${i + 1}`, { video: { ...reelItem().video, sha256 } }]),
    ['renamed, with its words', { onScreenText: lifted[0].toUpperCase().split(', ') }],
    ['renamed, with its story', { sources: [Object.keys(stories)[0]] }],
  ];

  const queued = (change: object) => validateReelItem(reelItem(change) as never).join(' ');
  it.each(Object.values(OWNER_ONLY_REELS).flatMap((reel) => reel.retired))('a retired version is still known and cannot be queued, whoever approves it: %s', (sha256) => {
    const change = { video: { ...reelItem().video, sha256 } };
    expect(ownerOnlyReel(reelItem(change) as never)).not.toBeNull();
    expect(as(true, reelItem(change))).toContain('only a peer review at the strict bar');
    expect(as(false, reelItem(change))).toContain('was retired');
    expect(queued(change)).toContain('was retired');
  });

  it('knows every version the owner turned down, and none of them is also allowed', () => {
    expect(retired).toEqual(expect.arrayContaining(['4cef340c722a2bb5308a7a3a6241f0f8e9e2aec259f828d9fddf7097f9a4b5e1', '16c94d7a02a631cfcf0116b6cca98fc0d5fbffc0a6618a5accd323729f2653fb']));
    const all = Object.values(OWNER_ONLY_REELS);
    expect(all.flatMap((reel) => reel.films).filter((file) => all.some((reel) => reel.retired.includes(file)))).toEqual([]);
  });

  it.each([
    'the two years she was single before calvin harris have shake it off, blank space AND bad blood.',
    'of course the page is called blank spaces, after the song.',
    'i love that blank space came out in 2014.',
    "it's all to scale on the blank spaces page at longlivets.com.",
  ])('a caption may name the map and the song: %s', (body) => expect(queued({ reelId: id, media: [`/social/library/reels/${id}.jpg`], body })).toBe(''));

  it.each([
    [{ body: 'i could scroll her blank spaces for hours.' }],
    [{ body: "next up: a blank space that's a whole album." }],
    [{ title: 'An older blank space' }],
    [{ onScreenText: ['Eight blank spaces on her timeline.'] }],
  ])('a caption, title or line may not call one stretch a blank space: %j', (change) => {
    expect(queued({ reelId: id, ...change })).toContain('the name of the whole map');
    expect(as(false, reelItem({ reelId: id, ...change }))).toContain('the name of the whole map');
    expect(queued(change)).toBe('');
  });

  it.each(disguises)('never counts with a stamp of Tree, only with the owner\'s: %s', (_n, change) => {
    expect(as(true, reelItem())).toBeNull();
    expect(as(true, reelItem(change))).toContain('only a peer review at the strict bar');
    expect(as(false, reelItem(change))).toBeNull();
  });

  it.each(disguises)('is left to the owner by Tree\'s workflow after five approved reels: %s', (_n, change) => {
    const root = mkdtempSync(path.join(tmpdir(), 'owner-only-'));
    try {
      for (const d of ['queue', 'posted']) mkdirSync(path.join(root, 'social', d), { recursive: true });
      five.forEach((r) => writeFileSync(path.join(root, `social/posted/${r.reelId}--instagram.json`), JSON.stringify(r)));
      const stamp = (item: object) => {
        writeFileSync(path.join(root, FILE), JSON.stringify(item));
        return stampTreeAuto([FILE], { pr: 9, at: new Date().toISOString(), key: KEY, judgeKey: 'j', root, checkDraftsImpl: () => ({ ok: true, output: '' }), readMediaImpl: () => Buffer.from('p') } as never);
      };
      expect(stamp(reelItem()).reason).toContain('waiting for the judge');
      expect(stamp(reelItem(change))).toMatchObject({ ok: false, pending: true, stamped: [], reason: expect.stringContaining('waiting for the judge') });
      expect(readFileSync(path.join(root, FILE), 'utf8')).not.toContain('approval');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  it.each(Object.keys(SERIES))('holds for the series too: %s', (own) => {
    const { hook, films: files } = OWNER_ONLY_REELS[own as keyof typeof OWNER_ONLY_REELS] as unknown as { hook: string; films: string[] };
    for (const change of [{ reelId: own }, { reelId: `${own}-20261223` }, { onScreenText: [hook.toUpperCase()] }, ...files.map((sha256) => ({ video: { ...reelItem().video, sha256 } }))]) {
      expect(ownerOnlyReel(reelItem(change) as never)).toBe(own);
      expect(as(true, reelItem(change))).toContain('only a peer review at the strict bar');
    }
  });

  it.each(Object.keys(SERIES))('knows %s by its stories alone', (own) => {
    const { stories, tells } = OWNER_ONLY_REELS[own as keyof typeof OWNER_ONLY_REELS] as unknown as { stories: object; tells: string[] };
    const told = (...sources: string[]) => ownerOnlyReel(reelItem({ sources }) as never);
    const shown = Object.keys(stories);
    for (const story of tells) expect(told('another-story', story)).toBe(own);
    expect(told('another-story', shown[0]!, shown.at(-1)!)).toBe(own);
    // One picture alone proves nothing: an ordinary reel may show it too.
    for (const story of shown.filter((id) => !tells.includes(id))) expect(told('another-story', story)).toBeNull();
  });

  it('does not bring Tree\'s turn closer when the owner approves it', () => {
    expect(ownerApproved(postedReel(id), KEY)).toBe(true);
    expect(treeReelRefusal({ posted: [...five.slice(0, 4), postedReel(id)], key: KEY, judgeKey: 'j' } as never)?.reason).toContain('4 of them');
  });
});

describe('the message to the owner', () => {
  const draft = () => ({ file: FILE, ...reelItem() });
  /** With the judge's scores for exactly this reel, as its commit on the draft branch leaves it. */
  const judged = (d: object) => ({ ...d, critique: { judge: buildJudgeRecord({ model: 'm', scores: {}, body: judgedContent(d as never), at: '' } as never) } });
  const build = (d: object = draft(), ready = judged(d), now?: Date) => buildApprovalPrompt(PR as never, [ready] as never, { headSha: SHA, ...(now && { now }) } as never) as unknown as { content: string; embeds: { url: string }[]; reel: object }[] & { skipped: unknown[] };
  const discord = (size = REEL_BYTES.length) => vi.fn<(url: string, init: { body: FormData }) => Promise<Response>>(async () => Response.json({ id: '1', embeds: [{}], attachments: [{ filename: reelAssetName(reelItem()), size }] }));
  const send = (messages: unknown, fetchImpl: unknown, download = async () => REEL_BYTES) => sendApprovalPrompt(messages as never, { webhook: 'https://discord/w', fetchImpl, download } as never);

  it('holds the video itself, the platforms, the times, the stories and the whole caption, bound to this file and commit', async () => {
    const at = '2026-12-20T18:00:00Z';
    const d = { ...draft(), scheduledAt: at, timing: 'news' };
    const messages = build(d, judged(d), new Date('2026-12-20T12:00:00Z')); // fixed dates need a fixed clock, or the draft expires
    const t = Date.parse(at) / 1000;
    expect(messages[0].content).toBe(`REEL, 15 s, for instagram, facebook, tiktok\nGoes out in the first free slot from <t:${t}:f>. Valid until <t:${t + 48 * 3600}:f>; after that it is never posted.\n\`\`\`\n${reelItem().body}\n\`\`\``);
    expect(messages[0].embeds[0]).toMatchObject({ description: 'Made from: [red-era-opens](https://www.longlivets.com/?item=red-era-opens), [tloas-cover](https://www.longlivets.com/?item=tloas-cover)' });
    const fetched = discord();
    expect(await send(messages, fetched)).toMatchObject({ status: 'delivered' });
    const form = fetched.mock.calls[0][1].body;
    const video = form.get('files[0]') as File;
    expect([video.type, Buffer.from(await video.arrayBuffer()).equals(REEL_BYTES)]).toEqual(['video/mp4', true]);
    const { embeds, allowed_mentions: mentions } = JSON.parse(String(form.get('payload_json')));
    expect(decodeURIComponent(embeds[0].url)).toContain(SHA);
    expect(decodeURIComponent(embeds[0].url)).toContain('twelve-worlds.json');
    expect(mentions).toEqual({ parse: [] });
  });

  it('is not sent when the stored video is not the one in the draft', async () => {
    const fetched = discord();
    const result = await send(build(), fetched, async () => { throw new Error('not the approved video'); });
    expect(result).toMatchObject({ status: 'partial', failed: [{ error: 'not the approved video' }] });
    expect(fetched).not.toHaveBeenCalled();
  });

  it('is taken back when Discord did not keep the whole video, and says so when that fails too', async () => {
    const answer = (gone: () => Promise<Response>) => vi.fn((_url: string, init: { method: string }) => (init.method === 'DELETE' ? gone() : discord(3)('', init as never)));
    const good = answer(async () => new Response(null, { status: 204 }));
    expect(await send(build(), good)).toMatchObject({ status: 'partial', failed: [{ error: expect.stringContaining('The message was deleted') }] });
    expect(good.mock.calls[1]).toEqual(['https://discord/w/messages/1', { method: 'DELETE' }]);
    for (const bad of [async () => new Response(null, { status: 500 }), async () => { throw new Error('down'); }]) {
      expect(await send(build(), answer(bad))).toMatchObject({ status: 'partial', failed: [{ error: expect.stringContaining('could NOT be deleted') }] });
    }
  });
  it('is never part of another post, and is not sent at all before the owner accepts the plan', () => {
    const photos = ['instagram', 'x'].map((platform) => ({ file: `social/queue/p-${platform}.json`, platform, body: 'b', campaign: 'c', scheduledAt: '2026-12-20T00:00:00Z', media: ['/social/a.jpg'] }));
    const all = () => buildApprovalPrompt(PR as never, [...photos, judged({ ...draft(), campaign: 'c' })] as never, { headSha: SHA } as never) as unknown as { embeds: { url: string }[]; reel?: object }[];
    expect(all().map((m) => [decodeURIComponent(m.embeds[0].url).split('files=')[1], Boolean(m.reel)])).toEqual([['social/queue/p-x.json,social/queue/p-instagram.json', false], [FILE, true]]);
    plan.accepted = false;
    expect(all()).toHaveLength(1);
  });

  it('waits for the judge: his ✅ would not count for the commit that brings the scores', () => {
    expect(build(draft(), draft() as never)).toHaveLength(0);
    expect(build(draft(), { ...judged(draft()), body: 'changed after the judge' } as never)).toHaveLength(0);
    expect(build()).toHaveLength(1);
  });

  it('is refused, not cut, for a caption that does not fit or a reel that is not sound', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(build({ ...draft(), body: 'x'.repeat(2100) }).skipped).toHaveLength(1);
    expect(build({ ...draft(), video: null }).skipped).toHaveLength(1);
  });

  const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
  const workflow = readFileSync('.github/workflows/social-approval-notify.yml', 'utf8');
  const filters = [...workflow.matchAll(/'(\{file: \$file,[^']*)' \\\n +\| jq '([^']*)'/g)].map((m) => `${m[1]} | ${m[2]}`);
  const run = (filter: string, item: object) => JSON.parse(execFileSync('jq', ['--arg', 'file', FILE, filter], { input: JSON.stringify(item), encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }));

  it.skipIf(!hasJq)('is not sent again for a reel he has approved: the workflow\'s own jq keeps every signed field, so the filter knows the stamp', () => {
    expect(filters).toHaveLength(2);
    const item = reelItem({ timing: 'dated', expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    const unsigned = { v: 5, kind: 'reel-video', by: SOCIAL_APPROVERS[0], at: new Date().toISOString(), pr: 9, message: 'm', sha: SHA, video: item.video.sha256, contentHash: contentHash(item) };
    const stamped = { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
    const head = 'd'.repeat(40);
    const git = makeFakeGit({ root: '.', head, trees: { [SHA]: { [FILE]: JSON.stringify(item) }, [head]: { [FILE]: JSON.stringify(stamped) } } });
    const asked = (entry: object) => filterAlreadyStamped([entry] as never, { head, gitState: makeGitState(git.impl, 9), approvers: SOCIAL_APPROVERS } as never).length;
    for (const filter of filters) {
      expect(asked(run(filter, stamped))).toBe(0);
      expect(asked(run(filter, item))).toBe(1);
      for (const field of ['reelId', 'targets', 'timing', 'expiresAt', 'video', 'onScreenText', 'sources']) {
        expect([field, asked(run(filter.replace(`${field}, `, '').replace(`, ${field}}`, '}'), stamped))]).toEqual([field, 1]);
      }
    }
  });
  it.skipIf(!hasJq)('gets everything it needs from both manifests of the workflow, and a photo\'s entry stays as it was', () => {
    expect(filters).toHaveLength(2);
    for (const filter of filters) {
      const entry = run(filter, reelItem());
      expect(contentHash(entry)).toBe(contentHash(reelItem({ scheduledAt: entry.scheduledAt })));
      expect(build(entry)).toHaveLength(1);
      expect(Object.keys(run(filter, { platform: 'x', body: 'b' }))).toEqual(['file', 'platform', 'body', 'scheduledAt', 'campaign', 'mediaCredit', 'media', 'mediaKind', 'altText', 'why', 'lane', 'approval', 'critique', 'singlePlatformReason', 'extraSlot']);
    }
  });
});
