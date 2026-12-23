// Auto-approval on a passed peer review (docs/decisions.md 2026-12-17): the main-only minting path
// (stamp-tree-auto.mjs, run by social-tree-approve.yml) mints a signed `peer-review` stamp, the poster
// accepts it and nothing forged, and a judge error, a duplicate or a freeze is held.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { judgeItem } from './judge-drafts.mjs';
import { runCli, stampTreeAuto } from './stamp-tree-auto.mjs';
import { JUDGE_MODEL, buildJudgeRecord, checkJudge, signJudge } from './lib/judge-rubric.mjs';
import { verdictHash } from './lib/peer-review.mjs';
import { PEER_REVIEW_BY, PEER_REVIEW_KIND, approvalStatus, signApproval } from './lib/queue.mjs';
import { parsePeerReview } from './lib/peer-review.mjs';

const KEY = 'approval-key';
const JKEY = 'judge-key';
const AT = '2026-12-17T12:00:00.000Z';
const FILE = '2026-12-18-blank-spaces-x.json';
const ITEM = { platform: 'x', body: 'the 1989 blank spaces map is up and we are not okay 🗺️', scheduledAt: '2026-12-18T15:00:00Z', campaign: 'series:blank-spaces:1', media: ['/social/cards/blank-spaces-1.png'] };
const SCORES = { onVoice: 5, specific: 4, formula: 4, notEmbarrassed: 5 };
const PASS = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 5, speaksAsTaylor: false, notes: {} };
const OLD = { platform: 'x', body: 'an older post about something else', campaign: 'old', media: ['/social/cards/old.png'], postedAt: '2026-12-10T00:00:00Z' };
const readMedia = () => Buffer.from('card');

const reviewed = (review: unknown = PASS, item: Record<string, unknown> = ITEM) => {
  const judge = { ...buildJudgeRecord({ model: JUDGE_MODEL, scores: SCORES, body: item.body as string, at: AT }), review };
  return { ...item, critique: { judge: { ...judge, sig: signJudge(judge, FILE, JKEY) } } };
};

function stamp(item: Record<string, unknown>, over: Record<string, unknown> = {}) {
  const writes = new Map<string, string>();
  const checkDraftsImpl = vi.fn(() => ({ ok: true, output: '' }));
  const r = stampTreeAuto([FILE], {
    pr: 77, at: AT, key: KEY, judgeKey: JKEY, checkDraftsImpl, readMediaImpl: readMedia,
    readFileImpl: () => JSON.stringify(item), writeFileImpl: (p: string, t: string) => void writes.set(path.basename(String(p)), t),
    readPostedImpl: () => [OLD], readQueueImpl: () => [], ...over,
  } as never);
  const written = writes.get(FILE);
  return { r, checkDraftsImpl, stamped: written ? JSON.parse(written) : null };
}

describe('a pass is stamped (then merged by social-tree-approve.yml)', () => {
  it('mints a signed peer-review stamp that records the verdict hash of the judge record', () => {
    const item = reviewed();
    const { r, stamped } = stamp(item);
    expect(r).toEqual({ ok: true, stamped: [`social/queue/${FILE}`] });
    expect(stamped.approval).toMatchObject({ v: 4, kind: PEER_REVIEW_KIND, by: PEER_REVIEW_BY, pr: 77, verdict: verdictHash(item.critique.judge) });
  });

  it('the workflow merges after a stamp, and only then', () => {
    const wf = readFileSync('.github/workflows/social-tree-approve.yml', 'utf8');
    const stampAt = wf.indexOf('node scripts/social/stamp-tree-auto.mjs');
    const mergeAt = wf.indexOf('gh pr merge "$PR" --repo "$REPO" --squash --delete-branch --match-head-commit "$STAMP_SHA"');
    expect(stampAt).toBeGreaterThan(0);
    expect(mergeAt).toBeGreaterThan(stampAt);
    expect(wf.slice(wf.lastIndexOf('- name:', mergeAt), mergeAt)).toContain("if: steps.stamp.outputs.pending != 'true'");
  });
});

describe('the poster accepts a peer-review stamp and nothing forged', () => {
  const minted = () => stamp(reviewed()).stamped;

  it('accepts the real stamp and reports its kind', () => {
    expect(approvalStatus(minted(), { approvers: [], key: KEY, readMedia })).toEqual({ ok: true, kind: PEER_REVIEW_KIND });
  });

  it('rejects a stamp signed with another key, a swapped judge record and a review that did not pass', () => {
    const item = minted();
    const unsigned = { ...item.approval };
    delete unsigned.sig;
    expect(approvalStatus({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, 'attacker') } }, { approvers: [], key: KEY, readMedia }).reason).toMatch(/signature invalid/);
    // Another judge record under the same stamp: the signed verdict no longer matches.
    const swapped = { ...item, critique: reviewed({ ...PASS, engaging: 5 }).critique };
    expect(approvalStatus(swapped, { approvers: [], key: KEY, readMedia }).reason).toMatch(/not the one the peer-review approval signed/);
    // A forger who re-points `verdict` at a failing record cannot re-sign it.
    const failing = reviewed({ ...PASS, engaging: 2 });
    const repointed = { ...item, critique: failing.critique, approval: { ...item.approval, verdict: verdictHash(failing.critique.judge) } };
    expect(approvalStatus(repointed, { approvers: [], key: KEY, readMedia }).ok).toBe(false);
    // The kind and its fixed identity are signed together: a peer-review kind under another `by` is malformed.
    expect(approvalStatus({ ...item, approval: { ...item.approval, by: 'tree:auto' } }, { approvers: [], key: KEY, readMedia }).reason).toBe('malformed approval record');
  });

  it('names a duplicate in public without any campaign name, and keeps every model reason short', () => {
    const dup = { ...OLD, campaign: 'secret-plan-name', media: ITEM.media, postedAt: '2026-12-16T00:00:00Z' };
    const { r } = stamp(reviewed(), { readPostedImpl: () => [dup] });
    expect(r.reason).not.toContain('secret-plan-name');
    const long = 'x'.repeat(400);
    const parsed = parsePeerReview({ sameAsPast: false, engaging: 2, swiftieVoice: 4, speaksAsTaylor: false, engaging_reason: long, sameAsPast_reason: long, swiftieVoice_reason: long });
    for (const note of Object.values(parsed?.notes ?? {})) expect(String(note).length).toBeLessThanOrEqual(120);
  });
});

describe('held, never passed', () => {
  it('a duplicate is held: the stamp-time check refuses what the judge run could not have seen', () => {
    const dup = { ...OLD, campaign: 'other', media: ITEM.media, postedAt: '2026-12-16T00:00:00Z' };
    const { r, checkDraftsImpl } = stamp(reviewed(), { readPostedImpl: () => [dup] });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/is a duplicate: same file as posted x post of 2026-12-16/);
    expect(checkDraftsImpl).not.toHaveBeenCalled();
  });

  it('a duplicate found by the judge run is held too, and the model is never asked', async () => {
    const claude = vi.fn(async () => ({ status: 'ok', data: { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5, onVoice_reason: '', specific_reason: '', formula_reason: '', notEmbarrassed_reason: '' } }));
    const peer = { posted: [{ ...OLD, media: ITEM.media }], queued: [], name: 'x' };
    const { item } = await judgeItem({ ...ITEM, critique: { v: 1 } }, { claude, now: () => new Date(AT), peer, siteItemLookup: () => '' } as never);
    expect(claude).toHaveBeenCalledTimes(1); // the four scores only
    expect(checkJudge(item, { required: true, requireReview: true })).toContain('peer review: duplicate failed — same file as posted x post of 2026-12-10.');
    expect(stamp(reviewed((item.critique as { judge: { review: unknown } }).judge.review)).r.ok).toBe(false);
  });

  it('a judge error or timeout in the peer review is held: no record is written, and the stamper refuses one without a review', async () => {
    let call = 0;
    const claude = async () => (call++ === 0
      ? { status: 'ok', data: { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5, onVoice_reason: '', specific_reason: '', formula_reason: '', notEmbarrassed_reason: '' } }
      : { status: 'timeout', reason: 'took too long' });
    const { item, outcome } = await judgeItem({ ...ITEM, critique: { v: 1 } }, { claude, now: () => new Date(AT), peer: { posted: [OLD], queued: [], name: 'x' }, siteItemLookup: () => '' } as never);
    expect(outcome).toEqual({ status: 'timeout', reason: 'peer review: took too long' });
    expect((item.critique as Record<string, unknown>).judge).toBeUndefined();
    const { r } = stamp(reviewed(null));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/peer review: duplicate failed — no peer review on record/);
  });

  it('freeze refuses: SOCIAL_FREEZE stops the stamper itself, before anything is read', () => {
    const readFileImpl = vi.fn(() => JSON.stringify(reviewed()));
    for (const freeze of ['true', '1', 'yes']) expect(stamp(reviewed(), { freeze, readFileImpl }).r.reason).toMatch(/SOCIAL_FREEZE is set/);
    expect(readFileImpl).not.toHaveBeenCalled();
    for (const freeze of ['', 'false', '0']) expect(stamp(reviewed(), { freeze }).r.ok).toBe(true);
    const errors: string[] = [];
    const code = runCli(['--pr', '77', FILE], { env: { SOCIAL_APPROVAL_KEY: KEY, SOCIAL_JUDGE_KEY: JKEY, SOCIAL_FREEZE: 'true' }, error: (m: string) => void errors.push(m), log: () => {}, warn: () => {} } as never);
    expect(code).toBe(1);
    expect(errors[0]).toMatch(/SOCIAL_FREEZE is set/);
    const wf = readFileSync('.github/workflows/social-tree-approve.yml', 'utf8');
    const step = wf.slice(wf.indexOf('id: stamp'), wf.indexOf('node scripts/social/stamp-tree-auto.mjs'));
    expect(step).toContain('SOCIAL_FREEZE: ${{ vars.SOCIAL_FREEZE }}');
  });
});

describe('the held-back notice and the other open drafts', () => {
  it('posts one "held back: <check>" line per failed post, a pair once, nothing for a pass', async () => {
    const { heldBackLines, tellHeldBack } = await import('./withheld-notice.mjs');
    const failed = reviewed({ ...PASS, engaging: 2 });
    const lines = heldBackLines('JW-Incorporated/swift2', 77, [
      { name: 'a-x', item: failed },
      { name: 'a-ig', item: { ...failed, platform: 'instagram' } },
      { name: 'b-x', item: reviewed(PASS, { ...ITEM, campaign: 'other' }) },
    ]);
    expect(lines).toEqual([expect.stringMatching(/^`a-x` in PR #77, held back: engaging, 2\/5, needs 4\. It gets new words and is judged again\. <https:\/\/github\.com\/JW-Incorporated\/swift2\/pull\/77>\nwaiting: PR #77$/)]);
    const fetchImpl = vi.fn(async () => ({ ok: true }));
    expect(await tellHeldBack({ repo: 'JW-Incorporated/swift2', pr: 77, drafts: [{ name: 'a-x', item: failed }], webhook: 'https://example.invalid/hook', fetchImpl, log: () => {} } as never)).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  // docs/decisions.md 2026-12-23: the line also says what the same-day rescue does next, and the last word on a
  // draft that stays held is never silence.
  it('says what happens next: new words, or that the rewrites are spent, or that nothing can rewrite it', async () => {
    const { heldBackLines } = await import('./withheld-notice.mjs');
    const line = (item: Record<string, unknown>) => heldBackLines('JW-Incorporated/swift2', 77, [{ name: 'a-x', item }])[0]?.split('\n')[0];
    const held = reviewed({ ...PASS, engaging: 2 });
    const spent = { ...held, critique: { ...held.critique, rewrite: { round: 2 } } };
    expect(line(spent)).toBe('`a-x` in PR #77, held back: engaging, 2/5, needs 4. Still held after 2 tries at new words, so it is not rewritten again. <https://github.com/JW-Incorporated/swift2/pull/77>');
    const repeat = reviewed({ ...PASS, duplicateHit: 'same source as a queued post', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null });
    expect(line(repeat)).toMatch(/held back: duplicate, .*\. New words do not make a repeat another post, so it is not rewritten\. <https/);
    // A photo post the scores alone refused had no line at all.
    const low = buildJudgeRecord({ model: JUDGE_MODEL, scores: { ...SCORES, formula: 3 }, body: ITEM.body, at: AT });
    const scored = (over: Record<string, unknown> = {}) => ({ ...ITEM, ...over, critique: { ...(over.critique as object), judge: { ...low, review: PASS, sig: signJudge({ ...low, review: PASS }, FILE, JKEY) } } });
    expect(line(scored())).toBe('`a-x` in PR #77, held back: scores, formula 3, needs 4. It gets new words and is judged again. <https://github.com/JW-Incorporated/swift2/pull/77>');
    expect(line(scored({ critique: { rewrite: { round: 2 } } }))).toContain('held back: scores, formula 3, needs 4. Still held after 2 tries at new words, so it is not rewritten again.');
    // The run that picked a held draft up again and changed nothing says that this is where it ends.
    const lastLine = (item: Record<string, unknown>, reasons?: Record<string, string>) => heldBackLines('JW-Incorporated/swift2', 77, [{ name: 'a-x', item, reasons }], { last: true })[0].split('\n')[0];
    expect(lastLine(held)).toBe('`a-x` in PR #77, held back: engaging, 2/5, needs 4. No rewrite of it could be made this time, so it stays held as it is. <https://github.com/JW-Incorporated/swift2/pull/77>');
    expect(lastLine(spent)).toContain('Still held after 2 tries at new words, so it is not rewritten again.');
    // An unsigned record is no verdict: the check is named, and nothing is promised.
    const unsigned = { ...held, critique: { judge: { ...held.critique.judge, sig: '' } } };
    expect(line(unsigned)).toBe('`a-x` in PR #77, held back: engaging, 2/5, needs 4. <https://github.com/JW-Incorporated/swift2/pull/77>');
    expect(heldBackLines('JW-Incorporated/swift2', 77, [{ name: 'a-x', item: reviewed() }])).toEqual([]);
  });

  it('lists the drafts of every other open Tree draft PR, never its own', async () => {
    const { otherDrafts } = await import('./judge-target.mjs');
    const enc = (o: unknown) => ({ content: Buffer.from(JSON.stringify(o)).toString('base64') });
    const ghApi = (p: string) => {
      if (p.startsWith('repos/r/n/pulls?state=open')) return [{ number: 1, head: { ref: 'tree/draft/a', sha: 'a'.repeat(40) } }, { number: 2, head: { ref: 'tree/draft/b', sha: 'b'.repeat(40) } }, { number: 3, head: { ref: 'feature/x', sha: 'c'.repeat(40) } }];
      if (p.startsWith('repos/r/n/pulls/2/files')) return [{ filename: 'social/queue/b-x.json', status: 'added' }, { filename: 'README.md', status: 'added' }];
      if (p.startsWith('repos/r/n/contents/social/queue/b-x.json')) return enc({ body: 'b' });
      throw new Error(`unexpected ${p}`);
    };
    expect(otherDrafts({ repo: 'r/n', pr: '1', ghApi })).toEqual([{ name: 'b-x', item: { body: 'b' } }]);
  });
});

describe('what the judge run compares against', () => {
  it('reads main\'s posted history and queue, adds the other PRs\' drafts and its own other files, and refuses with no history', async () => {
    const { peerContext } = await import('./judge-drafts.mjs');
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const root = mkdtempSync(path.join(tmpdir(), 'peer-context-'));
    try {
      for (const d of ['posted', 'queue']) mkdirSync(path.join(root, 'social', d), { recursive: true });
      expect(() => peerContext({ root })).toThrow(/social\/posted is empty or unreadable/);
      writeFileSync(path.join(root, 'social', 'posted', 'old.json'), JSON.stringify(OLD));
      writeFileSync(path.join(root, 'social', 'queue', 'main-item.json'), JSON.stringify(ITEM));
      writeFileSync(path.join(root, 'social', 'queue', 'mine-x.json'), JSON.stringify({ stale: true }));
      mkdirSync(path.join(root, 'pr'));
      const mine = path.join(root, 'pr', 'mine-x.json'); // the PR's own copy replaces main's file of that name
      writeFileSync(mine, JSON.stringify({ ...ITEM, body: 'mine' }));
      const ctx = peerContext({ root, others: [{ name: 'other', item: { body: 'o' } }], files: [mine] });
      expect(ctx.posted).toEqual([OLD]);
      expect(ctx.queued).toEqual([{ name: 'main-item', item: ITEM }, { name: 'other', item: { body: 'o' } }, { name: 'mine-x', item: { ...ITEM, body: 'mine' } }]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
