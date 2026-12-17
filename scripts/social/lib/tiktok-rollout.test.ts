// TikTok's start by date: nothing before 2026-12-22, one reel in that week, every reel from 2026-12-28.
import { describe, expect, it } from 'vitest';
import { mayGoToTikTok, plannedTargets, tiktokPhase } from './tiktok-rollout.mjs';
import { adapters, kinds, names, queue, run, sentTo, unclear, useLane } from './reel-lane-harness.ts';
import { reelItem } from './reel-test-item.ts';
import { PEER_REVIEW_BY, PEER_REVIEW_KIND, approvalStatus, contentHash, mediaDigest, signApproval } from './queue.mjs';
import { verdictHash } from './peer-review.mjs';
import { validateReelItem } from './reel-item.mjs';

describe('the dates', () => {
  it.each([
    ['2026-12-22T07:59:59Z', 'off'], // still the 21st in the owner's time zone
    ['2026-12-22T08:00:00Z', 'one'], // midnight Pacific
    ['2026-12-28T07:59:59Z', 'one'],
    ['2026-12-28T08:00:00Z', 'all'],
    ['2027-03-01T12:00:00Z', 'all'],
    ['not a date', 'off'],
  ])('%s is %s', (at, phase) => expect(tiktokPhase(at)).toBe(phase));

  it('the planner names TikTok for a piece from the first day on, and never before', () => {
    expect(plannedTargets(['instagram', 'facebook'], '2026-12-21T20:00:00Z')).toEqual(['instagram', 'facebook']);
    expect(plannedTargets(['instagram', 'facebook'], '2026-12-22T15:00:00Z')).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(plannedTargets(['instagram', 'facebook'], '2026-12-30T17:00:00Z')).toEqual(['instagram', 'facebook', 'tiktok']);
    // Never twice, and never before the first day, whatever the staged item said.
    expect(plannedTargets(['instagram', 'tiktok', 'facebook'], '2026-12-30T17:00:00Z')).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(plannedTargets(['instagram', 'tiktok'], '2026-12-21T20:00:00Z')).toEqual(['instagram']);
  });

  it('the lane lets one piece through in the first week and every piece after it', () => {
    expect(mayGoToTikTok({ now: new Date('2026-12-21T12:00:00Z'), others: 0 })).toBe(false);
    expect(mayGoToTikTok({ now: new Date('2026-12-22T12:00:00Z'), others: 0 })).toBe(true);
    expect(mayGoToTikTok({ now: new Date('2026-12-23T12:00:00Z'), others: 1 })).toBe(false);
    expect(mayGoToTikTok({ now: new Date('2026-12-28T08:00:00Z'), others: 5 })).toBe(true);
  });
});

describe('the reel lane on those dates', () => {
  useLane();
  // The harness opens TikTok on every day; `tiktokMay: undefined` puts the real date rule back.
  const on = (day: string) => ({ now: new Date(`${day}T18:00:00Z`), tiktokMay: undefined });
  const piece = (reelId: string, day: string) => reelItem({ reelId, scheduledAt: `${day}T15:00:00Z` });

  it('before 2026-12-22 a piece goes to Instagram and Facebook only, leaves no TikTok record and is done', async () => {
    await queue(piece('first-one', '2026-12-20'));
    expect(kinds(await run(on('2026-12-21')))).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(await run(on('2026-12-21'))).toEqual([]);
    expect(sentTo).toEqual(['instagram', 'facebook']);
    expect(await names('queue')).toEqual([]);
    expect([...(await names('posted')), ...(await names('failed')), ...(await names('reel-state'))].filter((n) => n.includes('tiktok'))).toEqual([]);
  });

  it('in the first week exactly one piece goes to TikTok', async () => {
    await queue(piece('first-one', '2026-12-22'));
    await run(on('2026-12-22'));
    expect(kinds(await run(on('2026-12-22')))).toEqual({ tiktok: 'posted' });
    await queue(piece('second-one', '2026-12-23'));
    expect(kinds(await run(on('2026-12-23')))).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(await run(on('2026-12-23'))).toEqual([]);
    expect(sentTo).toEqual(['instagram', 'facebook', 'tiktok', 'instagram', 'facebook']);
    expect(await names('queue')).toEqual([]);
  });

  it('from 2026-12-28 every piece goes to TikTok', async () => {
    await queue(piece('first-one', '2026-12-28'));
    await run(on('2026-12-28'));
    await run(on('2026-12-28'));
    await queue(piece('second-one', '2026-12-29'));
    await run(on('2026-12-29'));
    expect(kinds(await run(on('2026-12-29')))).toEqual({ tiktok: 'posted' });
    expect(await names('posted')).toContain('second-one--tiktok.json');
  });

  it('a failed first TikTok try uses up the first week\'s one slot: no other piece goes to TikTok before 12-28 (the safe way)', async () => {
    adapters.tiktok.publish.mockRejectedValue(Object.assign(new Error('refused'), { code: 'POST_REFUSED' }));
    await queue(piece('first-one', '2026-12-22'));
    await run(on('2026-12-22'));
    expect(kinds(await run(on('2026-12-22')))).toEqual({ tiktok: 'retrying' });
    await queue(piece('second-one', '2026-12-23'));
    await run(on('2026-12-23')); // the second piece to Instagram and Facebook
    await run(on('2026-12-23')); // the first piece's TikTok retry
    await run(on('2026-12-24'));
    expect(adapters.tiktok.publish.mock.calls.map(([ctx]) => (ctx as { item: { reelId: string } }).item.reelId).every((id) => id === 'first-one')).toBe(true);
    expect(await names('posted')).toEqual(['first-one--facebook.json', 'first-one--instagram.json', 'second-one--facebook.json', 'second-one--instagram.json']);
    expect([...(await names('reel-state')), ...(await names('failed'))].filter((n) => n.startsWith('second-one'))).toEqual([]);
  });

  it('a TikTok failure never holds back Instagram or Facebook, of this piece or the next', async () => {
    adapters.tiktok.publish.mockRejectedValue(unclear());
    await queue(piece('first-one', '2026-12-28'));
    expect(kinds(await run(on('2026-12-28')))).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(kinds(await run(on('2026-12-28')))).toEqual({ tiktok: 'failed' });
    await queue(piece('second-one', '2026-12-29'));
    expect(kinds(await run(on('2026-12-29')))).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(sentTo).toEqual(['instagram', 'facebook', 'instagram', 'facebook']);
  });
});

describe('the peer-review stamp covers TikTok', () => {
  const KEY = 'test-key';
  const readMedia = () => Buffer.from('poster');
  const stamped = () => {
    const judge = { model: 'claude-opus-5-5', scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: '2026-12-22T10:00:00Z', bodyHash: 'sha256:x', review: { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} }, sig: 'a'.repeat(64) };
    const item: Record<string, unknown> = { ...reelItem(), critique: { judge } };
    const unsigned = { v: 4, kind: PEER_REVIEW_KIND, by: PEER_REVIEW_BY, at: new Date().toISOString(), pr: 1, message: 'run 1', contentHash: contentHash(item), mediaDigest: mediaDigest(item, readMedia), verdict: verdictHash(judge) };
    return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
  };

  it('a reel for Instagram, Facebook and TikTok is a sound item, and one stamp approves all three', () => {
    const item = stamped();
    expect(item.targets).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(validateReelItem(item, { file: 'twelve-worlds.json' })).toEqual([]);
    expect(approvalStatus(item, { approvers: [], key: KEY, readMedia })).toEqual({ ok: true, kind: PEER_REVIEW_KIND });
  });

  it('the stamp signs the platforms: TikTok cannot be added or taken away after it', () => {
    const item = stamped();
    expect(approvalStatus({ ...item, targets: ['instagram', 'facebook'] }, { approvers: [], key: KEY, readMedia }).ok).toBe(false);
  });
});
