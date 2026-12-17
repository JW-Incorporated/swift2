// The peer review that replaces the owner's ✅ (docs/decisions.md 2026-12-17): the deterministic duplicate
// check, the pass rule, and the verdict hash a peer-review stamp signs.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { JUDGE_MIN_SCORE, checkJudge, judgeSigPayload } from './judge-rubric.mjs';
import {
  CAPTION_NEAR_IDENTICAL,
  DUPLICATE_LOOKBACK_DAYS,
  buildReviewRecord,
  captionSimilarity,
  failedPeerChecks,
  findDuplicate,
  heldBackLine,
  parsePeerReview,
  peerReviewPassed,
  verdictHash,
} from './peer-review.mjs';
import { PEER_REVIEW_HOLD_MINUTES, isPeerReviewStamp, peerReviewHeld, readRejectRows, vetoStatus } from './peer-veto.mjs';
import { headsUpLine } from './approval-post.mjs';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const day = 86_400_000;
const posted = (over: Record<string, unknown> = {}) => ({ platform: 'instagram', body: 'folklore turned four and the cardigan still fits 🤍', campaign: 'old:folklore', media: ['/social/cards/folklore-4.png'], postedAt: new Date(NOW - 10 * day).toISOString(), ...over });
const draft = (over: Record<string, unknown> = {}) => ({ platform: 'instagram', body: 'the speak now vault track we never stop replaying 💜', campaign: 'new:speak-now', media: ['/social/cards/speak-now.png'], ...over });
const PASS = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} };
const judgeWith = (review: unknown, scores = { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }) => ({ model: 'claude-opus-5-5', scores, at: '2026-12-17T10:00:00Z', bodyHash: 'sha256:x', review });

describe('findDuplicate — deterministic, before any model', () => {
  it('holds a draft with the same source item, the same media file or film, or a near-identical caption', () => {
    expect(findDuplicate(draft({ body: 'look https://www.longlivets.com/?item=vault-1 💜' }), { posted: [posted({ body: 'x ?item=vault-1' })], now: NOW }).hit).toMatch(/same source "vault-1" as posted instagram post of 2026-12-07/);
    expect(findDuplicate(draft({ media: ['/social/cards/folklore-4.png'] }), { posted: [posted()], now: NOW }).hit).toMatch(/same file as posted/);
    expect(findDuplicate(draft({ mediaKind: 'reel', video: { sha256: 'a'.repeat(64) } }), { posted: [posted({ video: { sha256: 'a'.repeat(64) } })], now: NOW }).hit).toMatch(/same film/);
    expect(findDuplicate(draft({ body: 'Folklore turned FOUR, and the cardigan still fits!!' }), { posted: [posted()], now: NOW }).hit).toMatch(/caption near-identical/);
  });

  it('checks the queue and the other open draft PRs too, but never a post against its own other half', () => {
    const queued = [{ name: 'other-pr-ig', item: draft({ campaign: 'someone-else' }) }];
    expect(findDuplicate(draft(), { queued, now: NOW, name: 'mine-ig' }).hit).toMatch(/as queued other-pr-ig/);
    const pair = [{ name: 'mine-x', item: draft({ platform: 'x' }) }];
    expect(findDuplicate(draft(), { queued: pair, now: NOW, name: 'mine-ig' }).hit).toBeNull();
    expect(findDuplicate(draft(), { queued: [{ name: 'mine-ig', item: draft() }], now: NOW, name: 'mine-ig' }).hit).toBeNull();
  });

  it(`looks back ${DUPLICATE_LOOKBACK_DAYS} days only, leaves library photos and era art to check-drafts, and passes a new post`, () => {
    expect(findDuplicate(draft({ media: ['/social/cards/folklore-4.png'] }), { posted: [posted({ postedAt: new Date(NOW - 61 * day).toISOString() })], now: NOW }).hit).toBeNull();
    expect(findDuplicate(draft({ media: ['/social/library/photos/a.jpg'] }), { posted: [posted({ media: ['/social/library/photos/a.jpg'] })], now: NOW }).hit).toBeNull();
    expect(findDuplicate(draft({ media: ['/eras/lover.png'] }), { posted: [posted({ media: ['/eras/lover.png'] })], now: NOW }).hit).toBeNull();
    expect(findDuplicate(draft(), { posted: [posted()], now: NOW }).hit).toBeNull();
  });

  it('hands the model the five closest past posts, closest first', () => {
    const many = Array.from({ length: 8 }, (_, i) => posted({ campaign: `p${i}`, body: i === 3 ? 'the speak now vault track we love' : `unrelated post number ${i}`, media: [] }));
    const { nearest } = findDuplicate(draft(), { posted: many, now: NOW });
    expect(nearest).toHaveLength(5);
    expect(nearest[0].body).toBe('the speak now vault track we love');
  });

  it('the threshold is a real near-identical bar, not a topic match', () => {
    expect(CAPTION_NEAR_IDENTICAL).toBe(0.8);
    expect(captionSimilarity('speak now is my favourite era', 'speak now is my favorite album')).toBeLessThan(CAPTION_NEAR_IDENTICAL);
  });
});

describe('the pass rule (computed from the facts, never from a stored flag)', () => {
  it('passes only when all three checks pass, with the judge scores mapped in', () => {
    expect(peerReviewPassed(judgeWith(PASS))).toBe(true);
    expect(failedPeerChecks(judgeWith({ ...PASS, engaging: 3 }))[0]).toMatchObject({ check: 'engaging' });
    expect(failedPeerChecks(judgeWith({ ...PASS, voice: 3 }))[0]).toMatchObject({ check: 'voice' });
    expect(failedPeerChecks(judgeWith({ ...PASS, speaksAsTaylor: true }))[0]).toMatchObject({ check: 'voice', why: 'it speaks as Taylor' });
    expect(failedPeerChecks(judgeWith({ ...PASS, sameAsPast: true }))[0]).toMatchObject({ check: 'duplicate' });
    expect(failedPeerChecks(judgeWith(PASS, { onVoice: 3, specific: 4, formula: 4, notEmbarrassed: 4 }))[0]).toMatchObject({ check: 'voice' });
    expect(failedPeerChecks(judgeWith(PASS, { onVoice: 4, specific: 3, formula: 4, notEmbarrassed: 4 }))[0]).toMatchObject({ check: 'engaging' });
    expect(JUDGE_MIN_SCORE).toBe(4); // peer-review.mjs's own copy of the floor
  });

  it('a deterministic hit fails without a model answer, and says why in one line', () => {
    const judge = judgeWith(buildReviewRecord({ hit: 'same file as posted old:folklore' }));
    expect(peerReviewPassed(judge)).toBe(false);
    expect(heldBackLine(judge)).toBe('held back: duplicate, same file as posted old:folklore');
  });

  it('a missing or foreign review is a fail, and checkJudge reports it only when the review is required', () => {
    expect(peerReviewPassed(judgeWith(undefined))).toBe(false);
    expect(peerReviewPassed(judgeWith({ ...PASS, v: 2 }))).toBe(false);
    const item = { body: 'b', critique: { judge: judgeWith(undefined) } };
    expect(checkJudge(item, { requireReview: true }).some((f: string) => f.startsWith('peer review: duplicate failed'))).toBe(true);
    expect(checkJudge(item).some((f: string) => f.startsWith('peer review'))).toBe(false);
  });

  it('parses only an answer of exactly the schema shape', () => {
    expect(parsePeerReview({ sameAsPast: false, engaging: 5, swiftieVoice: 4, speaksAsTaylor: false, engaging_reason: 'yes' })).toMatchObject({ engaging: 5, voice: 4 });
    expect(parsePeerReview({ sameAsPast: 'no', engaging: 5, swiftieVoice: 4, speaksAsTaylor: false })).toBeNull();
    expect(parsePeerReview({ sameAsPast: false, engaging: 6, swiftieVoice: 4, speaksAsTaylor: false })).toBeNull();
  });
});

describe('signing and the verdict hash', () => {
  it('the judge signature covers the review, and a record without one signs exactly what it always did', () => {
    const plain = judgeWith(undefined);
    delete (plain as Record<string, unknown>).review;
    expect(judgeSigPayload(plain, 'f.json')).toBe(`judge-v1:${JSON.stringify({ model: plain.model, scores: plain.scores, at: plain.at, bodyHash: plain.bodyHash, file: 'f.json' })}`);
    expect(judgeSigPayload(judgeWith(PASS), 'f.json')).not.toBe(judgeSigPayload(judgeWith({ ...PASS, engaging: 5 }), 'f.json'));
  });

  it('the verdict hash changes with any part of the record', () => {
    const base = { ...judgeWith(PASS), sig: 'a'.repeat(64) };
    expect(verdictHash(base)).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(verdictHash({ ...base, review: { ...PASS, voice: 5 } })).not.toBe(verdictHash(base));
    expect(verdictHash({ ...base, sig: 'b'.repeat(64) })).not.toBe(verdictHash(base));
  });
});

describe('the heads-up line and the veto', () => {
  const item = { platform: 'x', body: 'b', scheduledAt: '2026-12-18T15:00:00Z', critique: { judge: judgeWith(PASS) } };

  it('says when it posts and how to stop it, and only for drafts that passed', () => {
    expect(headsUpLine([item])).toBe(`passed peer review, posts at <t:${Date.parse(item.scheduledAt) / 1000}:f>; reply or ❌ to stop it`);
    expect(headsUpLine([item, { ...item, critique: { judge: judgeWith({ ...PASS, engaging: 2 }) } }])).toBeNull();
    expect(headsUpLine([{ ...item, critique: {} }])).toBeNull();
  });

  it('a reply or ❌ recorded after the merge blocks a passed item at the poster', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'peer-veto-'));
    try {
      mkdirSync(path.join(root, 'social', 'feedback'), { recursive: true });
      writeFileSync(path.join(root, 'social', 'feedback', '2026-W51.jsonl'), [
        JSON.stringify({ pr: 41, file: 'social/queue/a-x.json', action: 'approve' }),
        'not json',
        JSON.stringify({ pr: 42, file: 'social/queue/a-x.json', action: 'reject', reason: 'not this one' }),
      ].join('\n'));
      const rows = readRejectRows(root);
      expect(rows).toHaveLength(1);
      const stamped = (pr: number, kind = 'peer-review') => ({ ...item, approval: { v: 4, kind, pr } });
      expect(isPeerReviewStamp(stamped(42))).toBe(true);
      expect(vetoStatus(stamped(42), 'a-x.json', rows)).toEqual({ ok: false, reason: expect.stringContaining('vetoed by the owner') });
      expect(vetoStatus(stamped(41), 'a-x.json', rows)).toBeNull();
      expect(vetoStatus(stamped(42), 'b-x.json', rows)).toBeNull();
      // Only a peer-review stamp is vetoed this way: the owner's own ✅ and a tree-auto stamp are untouched.
      expect(vetoStatus(stamped(42, 'tree-auto'), 'a-x.json', rows)).toBeNull();
      expect(readRejectRows(path.join(root, 'nothing-here'))).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('the veto ledger never fails silently', () => {
  it('warns when social/feedback is missing or a line is torn', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'peer-veto-warn-'));
    try {
      const warned: string[] = [];
      expect(readRejectRows(root, { warn: (m: string) => void warned.push(m) })).toEqual([]);
      expect(warned).toEqual([expect.stringMatching(/^::warning::peer-veto: social\/feedback is missing/)]);
      mkdirSync(path.join(root, 'social', 'feedback'), { recursive: true });
      writeFileSync(path.join(root, 'social', 'feedback', 'w.jsonl'), '{"action":"reject","pr":1,"file":"*"}\n{torn\n');
      warned.length = 0;
      expect(readRejectRows(root, { warn: (m: string) => void warned.push(m) })).toHaveLength(1);
      expect(warned).toEqual([expect.stringMatching(/skipped 1 feedback line/)]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it(`holds a peer-review item for ${PEER_REVIEW_HOLD_MINUTES} minutes after its stamp, and nothing else`, () => {
    const at = '2026-12-17T12:00:00Z';
    const item = { approval: { v: 4, kind: 'peer-review', at, pr: 1 } };
    expect(PEER_REVIEW_HOLD_MINUTES).toBe(60);
    expect(peerReviewHeld(item, new Date(Date.parse(at) + 59 * 60_000))).toBe(true);
    expect(peerReviewHeld(item, new Date(Date.parse(at) + 60 * 60_000))).toBe(false);
    expect(peerReviewHeld({ approval: { ...item.approval, at: 'garbage' } }, new Date())).toBe(true);
    expect(peerReviewHeld({ approval: { ...item.approval, kind: 'tree-auto' } }, new Date(Date.parse(at)))).toBe(false);
  });
});
