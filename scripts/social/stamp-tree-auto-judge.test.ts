// The judge half of the tree-auto issuer (split from stamp-tree-auto.test.ts): with
// SOCIAL_JUDGE_KEY the stamper requires a signed, current, passing critique.judge on
// every file; a draft the judge has not scored yet is a clean PENDING no-op (exit 0,
// `pending=true`), never a stamp, and any record that is present and bad is a refusal.
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PENDING_JUDGE_REASON, runCli, stampTreeAuto } from './stamp-tree-auto.mjs';
import { JUDGE_MODEL, buildJudgeRecord, signJudge } from './lib/judge-rubric.mjs';

const KEY = 'test-key';
const AT = '2026-10-09T12:00:00.000Z';
const ITEM = { platform: 'x', body: 'hello', scheduledAt: '2026-10-10T00:00:00Z', campaign: 'c1' };
// A peer review that passes all three checks (lib/peer-review.mjs): every passing record carries one now.
const REVIEW = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 5, speaksAsTaylor: false, notes: {} };
const POSTED = [{ platform: 'x', body: 'an older, different post', campaign: 'old', postedAt: '2026-10-01T00:00:00Z' }];

function harness(item: Record<string, unknown> = ITEM, gate = { ok: true, output: '' }) {
  const writes = new Map<string, string>();
  const readFileImpl = vi.fn(() => JSON.stringify(item));
  const writeFileImpl = vi.fn((p: string, text: string) => void writes.set(String(p), text));
  const checkDraftsImpl = vi.fn(() => gate);
  return { writes, readFileImpl, writeFileImpl, checkDraftsImpl, readMediaImpl: () => null, readPostedImpl: () => POSTED, readQueueImpl: () => [] };
}

describe('stampTreeAuto — judge enforcement in the parent (SOCIAL_JUDGE_KEY)', () => {
  const JKEY = 'judge-key';
  const FILE = '2026-10-10-a-x.json';
  const scores = { onVoice: 4, specific: 5, formula: 4, notEmbarrassed: 5 };
  const signed = (over: Record<string, unknown> = {}, body = ITEM.body) => {
    const judge: Record<string, unknown> = { ...buildJudgeRecord({ model: JUDGE_MODEL, scores, body, at: AT }), review: REVIEW, ...over };
    return { ...ITEM, critique: { judge: { ...judge, sig: signJudge(judge, FILE, JKEY) } } };
  };
  const run = (item: Record<string, unknown>, judgeKey = JKEY) => {
    const h = harness(item);
    return { h, r: stampTreeAuto([FILE], { pr: 12, at: AT, key: KEY, judgeKey, ...h }) };
  };

  it('passes a validly signed, current, all-scores>=4 record and tells the child JUDGE_VERIFIED', () => {
    const { h, r } = run(signed());
    expect(r.ok).toBe(true);
    expect(h.checkDraftsImpl).toHaveBeenCalledWith([`social/queue/${FILE}`], { root: expect.any(String), judgeVerified: true });
  });

  const unsigned = { ...ITEM, critique: { judge: buildJudgeRecord({ model: JUDGE_MODEL, scores, body: ITEM.body, at: AT }) } };
  const forged = signed();
  (forged.critique.judge as Record<string, unknown>).sig = signJudge(forged.critique.judge, FILE, 'attacker-key');
  const low = signed({ scores: { ...scores, formula: 3 } });
  const broken: [string, Record<string, unknown>, RegExp][] = [
    ['unsigned', unsigned, /sig is missing or does not verify/],
    ['forged', forged, /sig is missing or does not verify/],
    ['tampered', { ...signed(), body: 'edited after judging' }, /bodyHash does not match/],
    ['low score', low, /formula is 3/],
  ];

  it('refuses an unsigned record, a forged one, a tampered body and a low score — never pending, nothing written', () => {
    for (const [, item, pattern] of broken) {
      const { h, r } = run(item);
      expect(r.ok).toBe(false);
      expect(r.pending).toBeUndefined();
      expect(r.reason).toMatch(/^refused — /);
      expect(r.reason).toMatch(pattern);
      expect(r.reason).toContain(`social/queue/${FILE}`);
      expect(h.checkDraftsImpl).not.toHaveBeenCalled();
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  it('a draft the judge has not scored yet is PENDING, not refused: nothing checked, nothing written', () => {
    for (const item of [{ ...ITEM }, { ...ITEM, critique: { v: 1 } }, { ...ITEM, critique: { judge: null } }]) {
      const { h, r } = run(item);
      expect(r).toEqual({ ok: false, pending: true, reason: expect.stringContaining(PENDING_JUDGE_REASON), stamped: [] });
      expect(r.reason).toContain(`social/queue/${FILE}`);
      expect(r.reason).not.toMatch(/refused/);
      expect(h.checkDraftsImpl).not.toHaveBeenCalled();
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  // Two files, read by name: the pair rule means a real approval is always given both halves.
  const pair = (byFile: Record<string, Record<string, unknown>>) => {
    const h = harness();
    h.readFileImpl.mockImplementation(((p: string) => JSON.stringify(byFile[path.basename(String(p))])) as never);
    return { h, r: stampTreeAuto(Object.keys(byFile), { pr: 12, at: AT, key: KEY, judgeKey: JKEY, ...h }) };
  };

  it('pending needs every present record to be good: one half unscored + the other passing waits, + the other failing is a refusal', () => {
    const waiting = pair({ [FILE]: signed(), 'b-ig.json': { ...ITEM } });
    expect(waiting.r.pending).toBe(true);
    expect(waiting.r.reason).toContain('social/queue/b-ig.json');
    expect(waiting.r.reason).not.toContain(`social/queue/${FILE}`);
    expect(waiting.h.writeFileImpl).not.toHaveBeenCalled();
    for (const [, item, pattern] of broken) {
      const { h, r } = pair({ [FILE]: item, 'b-ig.json': { ...ITEM } });
      expect(r.ok).toBe(false);
      expect(r.pending).toBeUndefined();
      expect(r.reason).toMatch(pattern);
      expect(r.reason).toMatch(/b-ig\.json: judge: critique\.judge is missing/);
      expect(h.checkDraftsImpl).not.toHaveBeenCalled();
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  it('the earlier refusals still come first: an unscored draft scheduled > 48h out, or already stamped, is refused, not pending', () => {
    for (const [item, pattern] of [
      [{ ...ITEM, scheduledAt: '2026-10-11T12:00:01Z' }, /more than 48h/],
      [{ ...ITEM, approval: { v: 3 } }, /already carries an approval/],
    ] as [Record<string, unknown>, RegExp][]) {
      const { r } = run(item);
      expect(r.pending).toBeUndefined();
      expect(r.reason).toMatch(pattern);
    }
  });

  it('with no key it keeps rollout behavior: no judge requirement, never pending, and the child is NOT told the judge was verified', () => {
    const { h, r } = run({ ...ITEM }, '');
    expect(r).toEqual({ ok: true, stamped: [`social/queue/${FILE}`] });
    expect(h.checkDraftsImpl).toHaveBeenCalledWith([`social/queue/${FILE}`], { root: expect.any(String) });
    expect(h.writeFileImpl).toHaveBeenCalledTimes(1);
  });
});

describe('runCli — exit codes and the pending signal the workflow reads', () => {
  const JKEY = 'judge-key';
  const cli = (item: Record<string, unknown>, env: Record<string, string>) => {
    const h = harness(item);
    const appended: [string, string][] = [];
    const out = { log: [] as string[], warn: [] as string[], error: [] as string[] };
    const code = runCli(['--pr', '12', '--message', 'run 1', 'social/queue/a-x.json'], {
      env: { SOCIAL_APPROVAL_KEY: KEY, GITHUB_OUTPUT: '/tmp/out', GITHUB_STEP_SUMMARY: '/tmp/summary', ...env },
      stampImpl: (files: string[], opts: Record<string, unknown>) => stampTreeAuto(files, { ...opts, ...h } as never),
      appendImpl: (file: string, text: string) => void appended.push([file, text]),
      log: (m: string) => void out.log.push(m),
      warn: (m: string) => void out.warn.push(m),
      error: (m: string) => void out.error.push(m),
    });
    return { code, h, appended, out };
  };
  const judged = (scores: Record<string, number>) => {
    const judge = { ...buildJudgeRecord({ model: JUDGE_MODEL, scores, body: ITEM.body, at: AT }), review: REVIEW };
    return { ...ITEM, critique: { judge: { ...judge, sig: signJudge(judge, 'a-x.json', JKEY) } } };
  };
  const good = { onVoice: 4, specific: 5, formula: 4, notEmbarrassed: 5 };

  it('judge enforced + not scored yet: exit 0, a notice, a summary line, pending=true, and nothing stamped', () => {
    const { code, h, appended, out } = cli({ ...ITEM }, { SOCIAL_JUDGE_KEY: JKEY });
    expect(code).toBe(0);
    expect(h.writeFileImpl).not.toHaveBeenCalled();
    expect(out.error).toEqual([]);
    expect(out.log).toEqual([expect.stringMatching(/^::notice::stamp-tree-auto: waiting for the judge; the judge dispatches approval when the draft clears/)]);
    expect(appended).toEqual([
      ['/tmp/summary', expect.stringContaining('waiting for the judge; the judge dispatches approval when the draft clears')],
      ['/tmp/out', 'pending=true\n'],
    ]);
  });

  it('judge enforced + a failing or unsigned record: exit 1, an ::error::, no pending output, nothing stamped', () => {
    const unsignedRecord = { ...ITEM, critique: { judge: buildJudgeRecord({ model: JUDGE_MODEL, scores: good, body: ITEM.body, at: AT }) } };
    for (const item of [judged({ ...good, formula: 3 }), unsignedRecord]) {
      const { code, h, appended, out } = cli(item, { SOCIAL_JUDGE_KEY: JKEY });
      expect(code).toBe(1);
      expect(appended).toEqual([]);
      expect(out.error).toEqual([expect.stringMatching(/^::error::stamp-tree-auto: refused — the independent judge requirement failed/)]);
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  it('judge enforced + a valid passing record: exit 0, stamped, no pending output', () => {
    const { code, h, appended, out } = cli(judged(good), { SOCIAL_JUDGE_KEY: JKEY });
    expect(code).toBe(0);
    expect(appended).toEqual([]);
    expect(h.writeFileImpl).toHaveBeenCalledTimes(1);
    expect(out.log).toEqual(['stamp-tree-auto: stamped social/queue/a-x.json']);
  });

  it('no SOCIAL_JUDGE_KEY (rollout): an unscored draft is stamped as before, with the loud warning and no pending output', () => {
    const { code, h, appended, out } = cli({ ...ITEM }, {});
    expect(code).toBe(0);
    expect(appended).toEqual([]);
    expect(out.warn).toEqual(['::warning::judge not enforced: SOCIAL_JUDGE_KEY missing']);
    expect(h.writeFileImpl).toHaveBeenCalledTimes(1);
  });

  it('a refusal that has nothing to do with the judge still exits 1', () => {
    const { code, appended, out } = cli({ ...ITEM }, { SOCIAL_APPROVAL_KEY: '', SOCIAL_JUDGE_KEY: JKEY });
    expect(code).toBe(1);
    expect(appended).toEqual([]);
    expect(out.error[0]).toMatch(/no SOCIAL_APPROVAL_KEY/);
  });
});
