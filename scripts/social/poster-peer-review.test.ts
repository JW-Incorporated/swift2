// The poster's side of the peer review (docs/decisions.md 2026-12-17; review round 1, blockers 2 and 3): a
// peer-review item is held for its veto window, and a reject row in social/feedback removes it unsent. Same
// harness as post-queue.test.ts: a temp SOCIAL_ROOT, a stubbed fetch, main() imported fresh. Nothing real is sent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PEER_REVIEW_BY, PEER_REVIEW_KIND, contentHash, mediaDigest, signApproval } from './lib/queue.mjs';
import { verdictHash } from './lib/peer-review.mjs';
import { PEER_REVIEW_HOLD_MINUTES } from './lib/peer-veto.mjs';

vi.mock('./lib/approvers.mjs', () => ({ SOCIAL_APPROVERS: ['discord:100000000000000001'] }));

const KEY = 'test-signing-key-do-not-use-in-prod';
const PR = 88;
const FILE = 'peer-x.json';
const CREDS = { X_API_KEY: 'k', X_API_KEY_SECRET: 'k', X_ACCESS_TOKEN: 't', X_ACCESS_TOKEN_SECRET: 't', IG_ACCESS_TOKEN: 'i', IG_BUSINESS_ACCOUNT_ID: 'i' };
const REVIEW = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} };
const savedEnv = { ...process.env };
let root: string;

/** A peer-review stamped X item, stamped `minutesAgo` minutes ago, due a minute ago. */
function peerItem(minutesAgo: number) {
  const judge = { model: 'claude-opus-5-5', scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: '2026-12-17T10:00:00Z', bodyHash: 'sha256:x', review: REVIEW, sig: 'a'.repeat(64) };
  const item: Record<string, unknown> = { platform: 'x', body: 'the blank spaces map has a new chapter 🗺️', scheduledAt: new Date(Date.now() - 60_000).toISOString(), campaign: 'peer', critique: { judge } };
  const unsigned = { v: 4, kind: PEER_REVIEW_KIND, by: PEER_REVIEW_BY, at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), pr: PR, message: 'run 1', contentHash: contentHash(item), mediaDigest: mediaDigest(item, () => null), verdict: verdictHash(judge) };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
}

async function runPoster() {
  vi.resetModules();
  return (await import('./post-queue.mjs')).main();
}

function stubX() {
  const spy = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: { id: 'x-1' } }), text: async () => JSON.stringify({ data: { id: 'x-1' } }), headers: { get: () => null } }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'poster-peer-'));
  for (const dir of ['queue', 'posted', 'failed', 'feedback']) await mkdir(path.join(root, 'social', dir), { recursive: true });
  process.env = { ...savedEnv, ...CREDS, SOCIAL_ROOT: root, SOCIAL_POSTER_REPORT: path.join(root, 'report.md'), SOCIAL_APPROVAL_KEY: KEY };
  delete process.env.SOCIAL_FREEZE;
  delete process.env.GITHUB_STEP_SUMMARY;
  delete process.env.FB_PAGE_ID;
  process.exitCode = 0;
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...savedEnv };
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

describe('the poster and a peer-review item', () => {
  it('posts it once the veto window is over (the control for the two cases below)', async () => {
    const spy = stubX();
    await writeFile(path.join(root, 'social', 'queue', FILE), JSON.stringify(peerItem(PEER_REVIEW_HOLD_MINUTES + 5)));
    const outcomes = await runPoster();
    expect(outcomes[0]).toMatchObject({ kind: 'posted', platform: 'x' });
    expect(spy).toHaveBeenCalled();
  });

  it(`holds it for ${PEER_REVIEW_HOLD_MINUTES} minutes after the stamp, even when it is due: nothing sent, nothing spent, still queued`, async () => {
    const spy = stubX();
    await writeFile(path.join(root, 'social', 'queue', FILE), JSON.stringify(peerItem(PEER_REVIEW_HOLD_MINUTES - 5)));
    const outcomes = await runPoster();
    expect(spy).not.toHaveBeenCalled();
    expect(outcomes).toEqual([]);
    expect(await readdir(path.join(root, 'social', 'queue'))).toEqual([FILE]);
    expect(await readdir(path.join(root, 'social', 'failed'))).toEqual([]);
  });

  it('a reject row for its PR and file in social/feedback removes it from the queue and sends nothing', async () => {
    const spy = stubX();
    await writeFile(path.join(root, 'social', 'queue', FILE), JSON.stringify(peerItem(PEER_REVIEW_HOLD_MINUTES + 5)));
    await writeFile(path.join(root, 'social', 'feedback', '2026-W51.jsonl'), `${JSON.stringify({ pr: PR, file: `social/queue/${FILE}`, action: 'reject', reason: 'not this one' })}\n`);
    const outcomes = await runPoster();
    expect(spy).not.toHaveBeenCalled();
    expect(outcomes).toEqual([]);
    expect(await readdir(path.join(root, 'social', 'queue'))).toEqual([]);
    expect(await readdir(path.join(root, 'social', 'failed'))).toEqual([]);
    expect(await readdir(path.join(root, 'social', 'posted'))).toEqual([]);
  });
});
