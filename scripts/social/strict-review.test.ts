// Nobody ticks a claim or a hand-made reel any more (docs/decisions.md 2026-12-21): the peer review clears them, at a
// stricter bar. Every fact backed by the sources, the judge's `specific` at 5, a judge error or missing source = a hold.
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { judgeItem, peerReviewItem } from './judge-drafts.mjs';
import { JUDGE_MODEL, buildJudgeRecord, signJudge } from './lib/judge-rubric.mjs';
import { OWNER_ONLY_REELS } from './lib/owner-only-reels.mjs';
import { STRICT_SPECIFIC_MIN, failedPeerChecks, peerReviewPassed } from './lib/peer-review.mjs';
import { headsUpLine } from './lib/approval-post.mjs';
import { judgeReel } from './lib/reel-judge.mjs';
import { judgedContent, reelApprovalProblem, strictReview } from './lib/reel-item.mjs';
import { reelItem, REEL_BYTES } from './lib/reel-test-item.ts';
import { stampTreeAuto } from './stamp-tree-auto.mjs';

const KEY = 'approval-key';
const JKEY = 'judge-key';
const AT = '2026-12-21T12:00:00.000Z';
const FILE = 'twelve-worlds.json';
const CLAIMS = [{ word: 'first', quotes: ['she said it was the first'] }];
const [[OWN_ID]] = Object.entries(OWNER_ONLY_REELS);
const PASS = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 5, speaksAsTaylor: false, notes: {} };
const FACTS_OK = { supported: true, unsupported: '' };
const SCORES = { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5 };
const OLD = { platform: 'instagram', body: 'an older post about something else', campaign: 'old', postedAt: '2026-12-10T00:00:00Z' };

const pieces: [string, () => Record<string, unknown>][] = [
  ['a claim', () => reelItem({ claims: CLAIMS, scheduledAt: AT })],
  ['a hand-made reel', () => reelItem({ reelId: OWN_ID, scheduledAt: AT })],
];

const judged = (item: Record<string, unknown>, { review = { ...PASS, facts: FACTS_OK }, scores = SCORES }: { review?: unknown; scores?: object } = {}) => {
  const judge: Record<string, unknown> = { ...buildJudgeRecord({ model: JUDGE_MODEL, scores, body: judgedContent(item as never), at: AT }), review };
  return { ...item, critique: { judge: { ...judge, sig: signJudge(judge, FILE, JKEY) } } };
};

function stamp(item: Record<string, unknown>) {
  const writes = new Map<string, string>();
  const r = stampTreeAuto([FILE], {
    pr: 7964, at: AT, key: KEY, judgeKey: JKEY, checkDraftsImpl: () => ({ ok: true, output: '' }), readMediaImpl: () => Buffer.from('p'),
    readFileImpl: () => JSON.stringify(item), writeFileImpl: (p: string, t: string) => void writes.set(path.basename(String(p)), t),
    readPostedImpl: () => [OLD], readQueueImpl: () => [],
  } as never);
  return { r, stamped: writes.get(FILE) ? JSON.parse(writes.get(FILE) as string) : null };
}

describe('the strict bar in the peer review record', () => {
  const judge = (review: unknown, scores = SCORES) => ({ scores, review });
  it('is the facts check, on top of the three the others pass', () => {
    expect(STRICT_SPECIFIC_MIN).toBe(5);
    expect(failedPeerChecks(judge({ ...PASS, facts: FACTS_OK }), { strict: true })).toEqual([]);
    expect(peerReviewPassed(judge({ ...PASS, facts: FACTS_OK }), { strict: true })).toBe(true);
  });
  it.each([
    ['no facts record', PASS, SCORES, /not checked/],
    ['an unsupported fact', { ...PASS, facts: { supported: false, unsupported: 'the 2016 date' } }, SCORES, /unsupported: the 2016 date/],
    ['a facts record that is not an answer', { ...PASS, facts: { supported: 'yes' } }, SCORES, /not checked/],
    ['a specific of 4, enough for an ordinary post', { ...PASS, facts: FACTS_OK }, { ...SCORES, specific: 4 }, /needs 5/],
  ])('holds %s', (_n, review, scores, why) => {
    const [first] = failedPeerChecks(judge(review, scores as never), { strict: true });
    expect(first).toMatchObject({ check: 'facts', why: expect.stringMatching(why) });
    expect(peerReviewPassed(judge(review, scores as never), { strict: true })).toBe(false);
  });
  it('holds a specific of 3 too', () => expect(peerReviewPassed(judge({ ...PASS, facts: FACTS_OK }, { ...SCORES, specific: 3 }), { strict: true })).toBe(false));
  it('is not asked of an ordinary post, which keeps its old bar', () => {
    expect(peerReviewPassed(judge(PASS, { ...SCORES, specific: 4 }))).toBe(true);
  });
  it('is asked of exactly the claim and the hand-made reel', () => {
    expect([reelItem(), reelItem({ claims: CLAIMS }), reelItem({ reelId: OWN_ID }), { platform: 'x', body: 'b', claims: CLAIMS }].map(strictReview)).toEqual([false, true, true, false]);
  });
});

describe.each(pieces)('%s is stamped by the peer review alone, and held without a pass', (_name, make) => {
  it('clears with a passing strict review, no owner tick', () => {
    const { r, stamped } = stamp(judged(make()));
    expect(r).toEqual({ ok: true, stamped: [`social/queue/${FILE}`] });
    expect(stamped.approval).toMatchObject({ v: 4, kind: 'peer-review' });
  });
  it('is not pending on the owner any more', () => {
    const { r } = stamp(judged(make()));
    expect(r.pending).toBeUndefined();
    expect(JSON.stringify(r)).not.toMatch(/waiting for the owner|only he may/);
  });
  it.each([
    ['an unsupported fact', { review: { ...PASS, facts: { supported: false, unsupported: 'a wrong date' } } }, /facts failed/],
    ['no facts check on record', { review: PASS }, /facts failed/],
    ['a score of 3', { scores: { ...SCORES, formula: 3 } }, /formula is 3/],
    ['a specific of 4', { scores: { ...SCORES, specific: 4 } }, /needs 5/],
  ])('is held with %s: nothing stamped', (_n, change, why) => {
    const { r, stamped } = stamp(judged(make(), change as never));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(why);
    expect(stamped).toBeNull();
  });
  it('cannot be stamped by the old tree-auto kind', () => {
    expect(reelApprovalProblem(make() as never, { v: 4, by: 'tree:auto', at: AT, kind: 'tree-auto' } as never)).toContain('only a peer review at the strict bar');
    expect(reelApprovalProblem(make() as never, { v: 4, by: 'judge:peer-review', at: AT, kind: 'peer-review' } as never)).toBeNull();
  });
  it('gets the heads-up with the veto only when it passed strictly', () => {
    expect(headsUpLine([judged(make())])).toContain('reply or ❌ to stop it');
    expect(headsUpLine([judged(make(), { review: PASS })])).toBeNull();
  });
});

describe('the judge asks for the facts of such a piece, and only of such a piece', () => {
  const checks = { framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: 'ok' };
  const evidence = (sourceText = 'STORY red-era-opens:\nTitle: red\n\nSTORY tloas-cover:\nTitle: cover') => async () => ({ sheets: [Buffer.from('a'), Buffer.from('b')], sourceText, bytes: REEL_BYTES });
  const answer = (change = {}) => vi.fn(async () => ({ status: 'ok', data: { ...SCORES, onVoice_reason: '', ...checks, everyFactSupported: true, unsupported_facts: '', ...change } }));
  const ask = (item: Record<string, unknown>, claude: ReturnType<typeof answer>, sourceText?: string) => judgeReel(item as never, { claude, evidence: evidence(sourceText) } as never);

  it('adds the strict question to the prompt and schema, and returns what it found', async () => {
    const claude = answer();
    const result = await ask(reelItem({ claims: CLAIMS }), claude);
    const call = (claude.mock.calls as unknown[][])[0][0] as { system: string; schema: { required: string[] } };
    expect(call.system).toContain('everyFactSupported');
    expect(call.schema.required).toContain('everyFactSupported');
    expect(result).toMatchObject({ status: 'ok', facts: { supported: true, unsupported: '' } });
  });
  it('keeps the piece\'s own words out of <reference> for a strict piece, and the layout of an ordinary one unchanged', async () => {
    const user = (claude: ReturnType<typeof answer>) => ((claude.mock.calls as unknown[][])[0][0] as { user: string; system: string });
    const strictClaude = answer();
    await ask(reelItem({ claims: CLAIMS }), strictClaude);
    const strict = user(strictClaude);
    const ref = strict.user.slice(strict.user.indexOf('<reference>'), strict.user.indexOf('</reference>'));
    const piece = strict.user.slice(strict.user.indexOf('<piece>'), strict.user.indexOf('</piece>'));
    expect(piece).toContain('twelve worlds');
    expect(ref).not.toContain('twelve worlds');
    expect(ref).not.toContain('ON-SCREEN TEXT');
    expect(ref).toContain('STORY red-era-opens');
    expect(strict.user.indexOf('</piece>')).toBeLessThan(strict.user.indexOf('<reference>'));
    expect(strict.system).toMatch(/never evidence/);
    const plainClaude = answer();
    await ask(reelItem(), plainClaude);
    const plain = user(plainClaude).user;
    expect(plain).not.toContain('<piece>');
    expect(plain.slice(plain.indexOf('<reference>'))).toContain('ON-SCREEN TEXT:\ntwelve eras\ntwelve worlds');
  });
  it('does the same for a hand-made reel, whose chapters stay in <reference>', async () => {
    const claude = answer();
    await ask(reelItem({ reelId: OWN_ID }), claude, 'STORY red-era-opens:\nTitle: red\n\nSTORY tloas-cover:\nTitle: cover\n\nCHAPTER rel-x of the site timeline');
    const { user } = (claude.mock.calls as unknown[][])[0][0] as { user: string };
    expect(user.slice(user.indexOf('<reference>'))).toContain('CHAPTER rel-x');
    expect(user.slice(user.indexOf('<reference>'))).not.toContain('ON-SCREEN TEXT');
  });
  it('does not ask an ordinary reel', async () => {
    const claude = answer();
    const result = await ask(reelItem(), claude);
    expect((claude.mock.calls as unknown[][])[0][0]).not.toMatchObject({ system: expect.stringContaining('everyFactSupported') });
    expect(result.facts).toBeUndefined();
  });
  it('reads a "true" that still names an unsupported fact as false', async () => {
    const result = await ask(reelItem({ claims: CLAIMS }), answer({ everyFactSupported: true, unsupported_facts: 'the 3 years' }));
    expect(result.facts).toEqual({ supported: false, unsupported: 'the 3 years' });
  });
  it('reads an unsupported fact as false', async () => {
    expect((await ask(reelItem({ reelId: OWN_ID }), answer({ everyFactSupported: false, unsupported_facts: 'a date' }))).facts?.supported).toBe(false);
  });
  it('gives no score on a missing answer and is not asked without source text', async () => {
    expect(await ask(reelItem({ claims: CLAIMS }), answer({ everyFactSupported: undefined }))).toMatchObject({ status: 'invalid' });
    const claude = answer();
    expect(await ask(reelItem({ claims: CLAIMS, sources: ['red-era-opens'] }), claude, '  ')).toMatchObject({ status: 'invalid', reason: expect.stringContaining('no source text') });
    expect(claude).not.toHaveBeenCalled();
  });
  it('lands in the signed review record, also when a duplicate already held it back', async () => {
    const item = reelItem({ claims: CLAIMS, critique: { v: 1 } });
    const peer = { posted: [OLD], queued: [], name: 'twelve-worlds' };
    const review = await peerReviewItem(item, { peer, facts: { supported: false, unsupported: 'x' }, claude: vi.fn(async () => ({ status: 'ok', data: { sameAsPast: false, sameAsPast_reason: '', engaging: 4, engaging_reason: '', swiftieVoice: 5, swiftieVoice_reason: '', speaksAsTaylor: false } })) as never } as never);
    expect(review).toMatchObject({ status: 'ok', record: { facts: { supported: false, unsupported: 'x' } } });
    const done = await judgeItem(item as never, { claude: vi.fn() as never, reelJudge: async () => ({ status: 'ok', scores: SCORES, reasons: {}, facts: FACTS_OK }), peer: { ...peer, posted: [{ ...OLD, sources: ['red-era-opens'], postedAt: '2026-12-20T00:00:00Z' }] } } as never);
    expect(done.outcome.status).toBe('ok');
    expect((done.item as { critique: { judge: { review: { duplicateHit: string; facts: unknown } } } }).critique.judge.review).toMatchObject({ duplicateHit: expect.any(String), facts: FACTS_OK });
  });
});
