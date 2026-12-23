// The message a carousel is approved on, and when Tree may approve one. Which ✅ counts: reel-approvers.test.ts.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildApprovalPrompt, sendApprovalPrompt } from './approval-prompt.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { slidePictureName } from './lib/carousel-item.mjs';
import { carouselItem, picture } from './lib/carousel-test-item.ts';
import { buildJudgeRecord } from './lib/judge-rubric.mjs';
import { approvalSigPayload, approvalStatus, contentHash, mediaUrlFor, signApproval } from './lib/queue.mjs';
import { treeReelRefusal } from './lib/reel-approval.mjs';
import { judgedContent, shownStamp } from './lib/reel-item.mjs';
import { reelItem } from './lib/reel-test-item.ts';
import { filterAlreadyStamped } from './lib/stamp-health.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';

const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('./lib/reel-policy.mjs', async (original) => {
  const real = await original<typeof import('./lib/reel-policy.mjs')>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => { plan.accepted = true; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const KEY = 'test-signing-key';
const SHA = 'c'.repeat(40);
const FILE = 'social/queue/carousel-first-nights.json';
const CLAIMS = [{ word: 'first', quotes: ['opens in Omaha', 'a free set', 'kicks off'] }];
const signed = (item: Record<string, unknown>) => {
  const unsigned = { ...shownStamp(item), by: SOCIAL_APPROVERS[0], at: new Date().toISOString(), pr: 1, message: 'm', sha: SHA, contentHash: contentHash(item) };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
};
type Message = { content: string; embeds: { description: string }[] };
const build = (item: Record<string, unknown>, now?: Date) => {
  const critique = { judge: buildJudgeRecord({ model: 'm', scores: {}, body: judgedContent(item), at: '' } as never) };
  return buildApprovalPrompt({ number: 9, url: 'u' } as never, [{ file: FILE, ...item, critique }] as never, { headSha: SHA, ...(now && { now }) } as never) as unknown as Message[] & { skipped: unknown[] };
};

it('shows the caption, the times, the claims with their quotes, the stories and the alt texts', () => {
  const item = carouselItem({ claims: CLAIMS, scheduledAt: '2026-12-20T18:00:00Z', expiresAt: '2026-12-22T18:00:00Z', timing: 'dated' });
  const [{ content, embeds: [{ description }] }] = build(item, new Date('2026-12-20T12:00:00Z')); // fixed dates need a fixed clock, or the draft expires
  expect(content).toBe(`CAROUSEL, 5 pictures, for instagram, facebook\nGoes out in the first free slot from <t:1797789600:f>. Valid until <t:1797962400:f>; after that it is never posted.\n\`\`\`\n${item.body}\n\`\`\``);
  expect(description).toContain('Claim "first", backed by: "opens in Omaha", "a free set", "kicks off"');
  expect(description).toContain('[vault-a](https://www.longlivets.com/?item=vault-a)');
  for (const alt of item.altText) expect(description).toContain(alt);
});

it('leaves out the alt texts when there is no room, never the claims or the caption', () => {
  const [{ embeds: [{ description }] }] = build(carouselItem({ claims: CLAIMS, altText: carouselItem().media.map(() => 'a'.repeat(1000)) }));
  expect(description).toContain('Claim "first"');
  expect(description).toContain('too long to show');
  expect(description).not.toContain('aaaa');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(build(carouselItem({ body: 'x'.repeat(2100) })).skipped).toHaveLength(1);
  expect(build(carouselItem({ claims: [{ word: 'first', quotes: ['x'.repeat(4096)] }] })).skipped).toHaveLength(1);
});

it('holds every picture in order, read from the very commit the message names, and is taken back when one is not whole', async () => {
  const item = carouselItem();
  const send = async (kept: object[], bytes = picture) => {
    const read: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { read.push(url); return new Response(new Uint8Array(bytes(read.length > 5 ? read.length - 6 : read.length - 1))); });
    const discord = vi.fn(async (_url: string, init: { method: string; body: FormData }) => (init.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: '1', embeds: [{}], attachments: kept })));
    return { read, discord, result: await sendApprovalPrompt(build(item) as never, { webhook: 'https://discord/w', fetchImpl: discord } as never) };
  };
  const whole = item.slides.map((s, i) => ({ filename: slidePictureName(item, i), size: s.bytes }));
  expect((await send([...whole].reverse())).result.status).toBe('delivered');
  const good = await send(whole);
  expect(good.result.status).toBe('delivered');
  expect(good.read).toEqual(item.media.map((m) => mediaUrlFor(m).replace('/main/', `/${SHA}/`)));
  const form = good.discord.mock.calls[0][1].body;
  for (const [i, s] of item.slides.entries()) {
    const file = form.get(`files[${i}]`) as File;
    expect([file.name, file.type, Buffer.from(await file.arrayBuffer())]).toEqual([`carousel-first-nights-${i + 1}-${s.sha256.slice(0, 12)}.jpg`, 'image/jpeg', picture(i)]);
  }
  const wrong = [
    whole.slice(1),
    whole.map((f, i) => (i === 4 ? { ...f, size: f.size - 1 } : f)),
    whole.map((f, i) => (i === 4 ? whole[3] : f)),
    whole.map((f, i) => (i === 4 ? { ...f, filename: f.filename.replace('-5-', '-4-') } : f)),
  ];
  for (const kept of wrong) {
    const bad = await send(kept);
    expect(bad.result.failed).toEqual([expect.objectContaining({ error: expect.stringContaining('Discord did not keep the whole pictures') })]);
    expect(bad.discord.mock.calls[1][1].method).toBe('DELETE');
  }
  const other = await send(whole, () => Buffer.from('another picture'));
  expect(other.discord).not.toHaveBeenCalled();
});

it('gets no message before the judge, and none while the plan is off', () => {
  const raw = [{ file: FILE, ...carouselItem() }];
  expect(buildApprovalPrompt({ number: 9, url: 'u' } as never, raw as never, { headSha: SHA } as never)).toHaveLength(0);
  expect(build(carouselItem())).toHaveLength(1);
  plan.accepted = false;
  expect(build(carouselItem())).toHaveLength(0);
});

it('Tree may approve one only after three posted carousels of his, and reels do not count for it', () => {
  const ask = (kind: string, posted: object[]) => treeReelRefusal({ kind, posted, key: KEY, judgeKey: 'j' } as never);
  const posted = (item: Record<string, unknown>) => ({ ...signed(item), targets: undefined, platform: 'instagram', postedAt: 'x', platformPostId: '1', url: 'u' });
  const reels = ['a', 'b', 'c', 'd', 'e'].map((reelId) => posted(reelItem({ reelId, media: [`/social/library/reels/${reelId}.jpg`] })));
  const carousels = ['carousel-a', 'carousel-b', 'carousel-c'].map((pieceId) => posted(carouselItem({ pieceId })));
  expect(ask('reel', reels)).toBeNull();
  expect(ask('carousel', reels)).toMatchObject({ wait: true, reason: expect.stringMatching(/first 3 carousels.*0 of them/) });
  expect(ask('carousel', [...reels, ...carousels.slice(1)])).toMatchObject({ wait: true });
  expect(ask('carousel', carousels)).toBeNull();
  expect(ask('reel', carousels)).toMatchObject({ wait: true });
  // A claim no longer waits for the owner either: the peer review holds it to the strict bar (docs/decisions.md 2026-12-21).
  expect(treeReelRefusal({ kind: 'carousel', posted: [], key: KEY, judgeKey: 'j', peerReviewed: true } as never)).toBeNull();
});

it('a stamp signs its pictures, and one by Tree alone never counts on a bound claim, only a strict peer review does', () => {
  const { approval } = signed(carouselItem()) as unknown as { approval: { pictures: string } };
  expect(approvalSigPayload(approval)).toContain(`|${approval.pictures}|`);
  const byTree = (item: Record<string, unknown>) => approvalStatus({ ...item, approval: { v: 4, kind: 'tree-auto', by: 'tree:auto', at: new Date().toISOString(), pr: 1, message: 'm', contentHash: contentHash(item), mediaDigest: 'sha256:x', sig: 'hmac-sha256:x' } }, { approvers: SOCIAL_APPROVERS });
  expect(byTree(carouselItem()).ok).toBe(true);
  expect(byTree(carouselItem({ claims: CLAIMS }))).toMatchObject({ ok: false, reason: expect.stringContaining('only a peer review at the strict bar') });
});

it('the first gate lets a carousel through only with the plan on, and a claim on a photo never', () => {
  const gate = (draft: object) => evaluateGate({
    actor: 'sffan15-sys', pr: { state: 'open', base: 'main', headRef: 'tree/draft/x', headSha: SHA, author: 'claude[bot]', cross: false }, commitAuthors: ['claude[bot]'],
    changes: [{ status: 'A', path: FILE, mode: '100644', size: 900 }], drafts: { [FILE]: draft },
  } as never).ok;
  expect([gate(carouselItem()), gate(carouselItem({ claims: CLAIMS })), gate({ platform: 'x', body: 'b', claims: CLAIMS })]).toEqual([true, true, false]);
  plan.accepted = false;
  expect(gate(carouselItem())).toBe(false);
});

const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
it.skipIf(!hasJq)('is not asked about again once approved: the workflow\'s own jq keeps every signed field', () => {
  const workflow = readFileSync('.github/workflows/social-approval-notify.yml', 'utf8');
  const filters = [...workflow.matchAll(/'(\{file: \$file,[^']*)' \\\n +\| jq '([^']*)'/g)].map((m) => `${m[1]} | ${m[2]}`);
  expect(filters).toHaveLength(2);
  const stamped = signed(carouselItem({ claims: CLAIMS, expiresAt: new Date(Date.now() + 86_400_000).toISOString() }));
  const asked = (filter: string) => {
    const entry = JSON.parse(execFileSync('jq', ['--arg', 'file', 'f.json', filter], { input: JSON.stringify(stamped), encoding: 'utf8' }));
    return filterAlreadyStamped([entry], { head: null, gitState: null, approvers: SOCIAL_APPROVERS } as never).length;
  };
  for (const filter of filters) {
    expect(asked(filter)).toBe(0);
    for (const field of ['pieceId', 'targets', 'timing', 'expiresAt', 'slides', 'sources', 'claims']) expect([field, asked(filter.replace(new RegExp(`, ${field}(?=[,}])`), ''))]).toEqual([field, 1]);
  }
});
