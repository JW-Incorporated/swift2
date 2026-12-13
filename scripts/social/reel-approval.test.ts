// The proposed way reels get approved (lib/reel-approval.mjs). Off until the owner accepts it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApprovalPrompt, sendApprovalPrompt } from './approval-prompt.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { contentHash, signApproval } from './lib/queue.mjs';
import { REEL_PLAN_ACCEPTED, ownerApproved, treeReelRefusal } from './lib/reel-approval.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';
import { stampTreeAuto } from './stamp-tree-auto.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';

const KEY = 'test-signing-key';
const SHA = 'c'.repeat(40);
const PR = { number: 9, url: 'https://github.com/x/y/pull/9' };
const FILE = 'social/queue/twelve-worlds.json';

/** The posted record of a reel, as the lane writes it, approved by the owner unless told otherwise. */
function postedReel(reelId: string, platform = 'instagram', approval: Record<string, unknown> = {}, key = KEY) {
  const item = reelItem({ reelId, media: [`/social/library/reels/${reelId}.jpg`], targets: ['facebook', 'instagram'] });
  const unsigned = { v: 3, by: SOCIAL_APPROVERS[0], at: '2026-12-13T00:00:00Z', pr: 1, message: 'm', sha: SHA, contentHash: contentHash(item), ...approval };
  return { ...item, targets: undefined, approval: { ...unsigned, sig: signApproval(unsigned, key) }, platform, postedAt: '2026-12-13T01:00:00Z', platformPostId: '1', url: 'https://ig/1' };
}
const five = ['a', 'b', 'c', 'd', 'e'].map((id) => postedReel(id));

it('is off until the owner accepts it', () => {
  expect(REEL_PLAN_ACCEPTED).toBe(false);
  expect(treeReelRefusal({ posted: five, key: KEY, judgeKey: 'j' })).toContain('nobody has decided');
});

describe('when Tree may approve', () => {
  const ask = (posted: unknown[], judgeKey = 'j') => treeReelRefusal({ posted, key: KEY, judgeKey, accepted: true } as never);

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

  it('refuses before the fifth, and then still waits for the judge', () => {
    five.slice(0, 4).forEach(record);
    expect(stamp({ reelPlan: true })).toMatchObject({ ok: false, reason: expect.stringContaining('4 of them') });
    record(five[4]);
    expect(stamp({ reelPlan: true })).toMatchObject({ ok: false, pending: true });
    expect(stamp()).toMatchObject({ ok: false, reason: expect.stringContaining('nobody has decided') });
  });

  it('the first gate lets a reel through only with the plan on', () => {
    const gate = (reelPlan?: boolean) => evaluateGate({
      actor: 'sffan15-sys', pr: { state: 'open', base: 'main', headRef: 'tree/draft/x', headSha: SHA, author: 'claude[bot]', cross: false }, commitAuthors: ['claude[bot]'],
      changes: [{ status: 'A', path: FILE, mode: '100644', size: 900 }], drafts: { [FILE]: reelItem() }, reelPlan,
    } as never);
    expect(gate().ok).toBe(false);
    expect(gate(true)).toMatchObject({ ok: true, queueFiles: [FILE] });
  });
});

describe('the message to the owner', () => {
  const draft = () => ({ file: FILE, ...reelItem() });
  const build = (d: unknown = draft()) => buildApprovalPrompt(PR as never, [d] as never, { headSha: SHA, reelPlan: true } as never) as unknown as { content: string; embeds: { url: string }[]; reel: object }[] & { skipped: unknown[] };
  const discord = (size = REEL_BYTES.length) => vi.fn<(url: string, init: { body: FormData }) => Promise<Response>>(async () => Response.json({ id: '1', embeds: [{}], attachments: [{ size }] }));
  const send = (messages: unknown, fetchImpl: unknown, download = async () => REEL_BYTES) => sendApprovalPrompt(messages as never, { webhook: 'https://discord/w', fetchImpl, download } as never);

  it('holds the video itself, the platforms and the whole caption, bound to this file and commit', async () => {
    const messages = build();
    expect(messages[0].content).toBe(`REEL, 15 s, for instagram, facebook, tiktok\n\`\`\`\n${reelItem().body}\n\`\`\``);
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

  it('counts as failed when Discord did not keep the whole video', async () => {
    expect(await send(build(), discord(3))).toMatchObject({ status: 'partial' });
  });

  it('is refused, not cut, for a caption that does not fit or a reel that is not sound', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(build({ ...draft(), body: 'x'.repeat(2100) }).skipped).toHaveLength(1);
    expect(build({ ...draft(), video: null }).skipped).toHaveLength(1);
  });

  const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
  it.skipIf(!hasJq)('gets everything it needs from both manifests of the workflow, and a photo\'s entry stays as it was', () => {
    const workflow = readFileSync('.github/workflows/social-approval-notify.yml', 'utf8');
    const filters = [...workflow.matchAll(/'(\{file: \$file,[^']*)' \\\n +\| jq '([^']*)'/g)].map((m) => `${m[1]} | ${m[2]}`);
    expect(filters).toHaveLength(2);
    const run = (filter: string, item: object) => JSON.parse(execFileSync('jq', ['--arg', 'file', 'social/queue/twelve-worlds.json', filter], { input: JSON.stringify(item), encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }));
    for (const filter of filters) {
      const entry = run(filter, reelItem());
      expect(contentHash(entry)).toBe(contentHash(reelItem({ scheduledAt: entry.scheduledAt })));
      expect(build(entry)).toHaveLength(1);
      expect(Object.keys(run(filter, { platform: 'x', body: 'b' }))).toEqual(['file', 'platform', 'body', 'scheduledAt', 'campaign', 'mediaCredit', 'media', 'mediaKind', 'altText', 'why', 'lane', 'approval', 'critique', 'singlePlatformReason']);
    }
  });
});
