// A failed approval must never loop and never die unseen (PR #7964, 2026-12-22: judged, stamped and un-stamped
// five times in an hour). Three things are pinned here: the judge does not judge again on a stamp revert, the
// approval re-sends are bounded with one line to the channel at the bound, and the approval run waits longer
// for the build than the build takes.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { MAX_APPROVE_ATTEMPTS, decideRetry, failedAttempts, heldLine, isStampRevert, tellHeld } from './approve-retry.mjs';
import { MACHINERY_EMAIL, STAMP_REVERT_SUBJECT_RE, isMachineryCommit } from './judge-target.mjs';

const REPO = 'o/r';
const commit = (subject: string, email = MACHINERY_EMAIL) => ({ commit: { message: `${subject}\n\nbody`, author: { email } } });
const DRAFT = commit('Tree: reel draft for 2026-12-21', 'tree@example.com');
const JUDGE = commit('social: independent judge scores (PR #7964)');
const STAMP = commit('social: tree-auto approval stamp (PR #7964)');
const REVERT = commit('Revert "social: tree-auto approval stamp (PR #7964)"');
const api = (commits: unknown[]) => (p: string) => {
  if (p.startsWith(`repos/${REPO}/pulls/7964/commits`)) return commits;
  throw new Error(`unexpected call ${p}`);
};

describe('counting failed approval attempts', () => {
  it('counts the stamp reverts at the tip, back to the last draft or judge commit', () => {
    expect(failedAttempts([DRAFT, JUDGE])).toBe(0);
    expect(failedAttempts([DRAFT, JUDGE, STAMP, REVERT])).toBe(1);
    expect(failedAttempts([DRAFT, JUDGE, STAMP, REVERT, STAMP, REVERT, STAMP, REVERT])).toBe(3);
    // A new judge record starts the count again: the laps of #7964 before this fix each had one in between.
    expect(failedAttempts([DRAFT, JUDGE, STAMP, REVERT, JUDGE, STAMP, REVERT])).toBe(1);
  });

  it('only a revert by the machinery address counts', () => {
    expect(isStampRevert(REVERT)).toBe(true);
    expect(isStampRevert(commit('Revert "social: tree-auto approval stamp (PR #7964)"', 'tree@example.com'))).toBe(false);
    expect(isStampRevert(commit('Revert "Tree: reel draft"'))).toBe(false);
  });
});

describe('decideRetry', () => {
  it('sends approval again while fewer than the bound failed in a row', () => {
    expect(decideRetry({ repo: REPO, pr: '7964', ghApi: api([DRAFT, JUDGE, STAMP, REVERT]) })).toEqual({ reverted: true, attempts: 1, retry: true });
    expect(decideRetry({ repo: REPO, pr: '7964', ghApi: api([DRAFT, JUDGE, STAMP, REVERT, STAMP, REVERT]) })).toEqual({ reverted: true, attempts: 2, retry: true });
  });

  it('stops at the bound', () => {
    const laps = Array.from({ length: MAX_APPROVE_ATTEMPTS }, () => [STAMP, REVERT]).flat();
    expect(decideRetry({ repo: REPO, pr: '7964', ghApi: api([DRAFT, JUDGE, ...laps]) })).toEqual({ reverted: true, attempts: MAX_APPROVE_ATTEMPTS, retry: false });
    expect(MAX_APPROVE_ATTEMPTS).toBeLessThanOrEqual(3);
  });

  it('sends nothing when the head is not a stamp revert', () => {
    expect(decideRetry({ repo: REPO, pr: '7964', ghApi: api([DRAFT, JUDGE, STAMP]) })).toEqual({ reverted: false, attempts: 0, retry: false });
    expect(decideRetry({ repo: REPO, pr: '7964', ghApi: api([]) })).toEqual({ reverted: false, attempts: 0, retry: false });
  });
});

describe('the held line', () => {
  it('is one message that names the PR and can never be read as a question', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 204 }));
    expect(await tellHeld({ repo: REPO, pr: '7964', attempts: 3, webhook: 'https://discord.test/hook', fetchImpl, log: () => {} })).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(sent.content).toBe(heldLine(REPO, '7964', 3));
    expect(sent.content).toContain('PR #7964');
    expect(sent.content).toContain('failed 3 times in a row');
    expect(sent.content.split('\n').at(-1)).toBe('waiting: PR #7964');
    expect(sent.content).not.toContain('?');
    expect(sent.allowed_mentions).toEqual({ parse: [] });
  });

  it('says so when it could not be sent, so the run goes red instead of holding the draft unseen', async () => {
    const log = vi.fn();
    expect(await tellHeld({ repo: REPO, pr: '7964', attempts: 3, webhook: '', log })).toBe(false);
    expect(await tellHeld({ repo: REPO, pr: '7964', attempts: 3, webhook: 'https://discord.test/hook', fetchImpl: async () => ({ ok: false, status: 500 }), log })).toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
  });
});

const strip = (text: string) => text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const judgeWf = strip(readFileSync(join(ROOT, '.github', 'workflows', 'social-draft-judge.yml'), 'utf8'));
const approveRaw = readFileSync(join(ROOT, '.github', 'workflows', 'social-tree-approve.yml'), 'utf8');

describe('social-draft-judge.yml on a stamp revert', () => {
  it('the subject it skips is the one git revert writes for the stamp commit', () => {
    expect(approveRaw).toContain('git commit -m "social: tree-auto approval stamp (PR #$PR)"');
    expect(approveRaw).toContain('git revert --no-edit "$STAMP_SHA"');
    expect(STAMP_REVERT_SUBJECT_RE.test('Revert "social: tree-auto approval stamp (PR #7964)"')).toBe(true);
    expect(isMachineryCommit({ email: MACHINERY_EMAIL, subject: 'Revert "social: tree-auto approval stamp (PR #7964)"' })).toBe(true);
    expect(isMachineryCommit({ email: 'tree@example.com', subject: 'Revert "social: tree-auto approval stamp (PR #7964)"' })).toBe(false);
  });

  const start = judgeWf.indexOf('if [ "$HEAD_AUTHOR" = "41898282+github-actions[bot]@users.noreply.github.com" ] && [[ "$HEAD_SUBJECT" =~ ^Revert');
  const skipIf = judgeWf.slice(start, judgeWf.indexOf('; then', start) + '; then'.length);
  const cases: Array<[string, string, string]> = [
    [MACHINERY_EMAIL, 'Revert "social: tree-auto approval stamp (PR #7964)"', 'skip'],
    ['tree@example.com', 'Revert "social: tree-auto approval stamp (PR #7964)"', 'judge'],
    [MACHINERY_EMAIL, 'Revert "Tree: reel draft for 2026-12-21"', 'judge'],
    [MACHINERY_EMAIL, 'Tree: reel draft for 2026-12-21', 'judge'],
  ];
  for (const [author, subject, want] of cases) {
    it(`says ${want} for "${subject}" by ${author}`, () => {
      expect(start).toBeGreaterThan(-1);
      const r = spawnSync('bash', ['-c', `${skipIf} echo skip; else echo judge; fi`], { env: { PATH: process.env.PATH ?? '', HEAD_AUTHOR: author, HEAD_SUBJECT: subject }, encoding: 'utf8' });
      expect(r.stderr).toBe('');
      expect(r.stdout.trim()).toBe(want);
    });
  }

  it('judges nothing on it: the skip sets count=0 before any PR file is read', () => {
    const block = judgeWf.slice(start, judgeWf.indexOf('\n          fi', start));
    expect(block).toContain('echo "count=0" >> "$GITHUB_OUTPUT"');
    expect(block).toContain('echo "stamp_reverted=true" >> "$GITHUB_OUTPUT"');
    expect(block).toContain('exit 0');
    expect(start).toBeLessThan(judgeWf.indexOf('git worktree add --detach "$RUNNER_TEMP/pr"'));
  });

  it('sends approval again only on retry=true from approve-retry.mjs, which also tells the channel at the bound', () => {
    const step = (name: string) => {
      const i = judgeWf.indexOf(`- name: ${name}`);
      expect(i, name).toBeGreaterThan(-1);
      const next = judgeWf.indexOf('\n      - name:', i + 1);
      return judgeWf.slice(i, next === -1 ? undefined : next);
    };
    const decide = step('Decide whether approval is sent again after a failed attempt');
    expect(decide).toContain("if: steps.pin.outputs.stamp_reverted == 'true'");
    expect(decide).toContain('node scripts/social/approve-retry.mjs --pr "$PR" --repo "$REPO" --notify');
    expect(decide).toContain('SOCIAL_APPROVAL_WEBHOOK_URL: ${{ secrets.DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL }}');
    expect(decide).not.toContain('SOCIAL_POSTER_PAT');
    expect(decide).not.toContain('CLAUDE_CODE_OAUTH_TOKEN');
    const send = step('Send approval again (bounded)');
    expect(send).toContain("if: steps.reapprove.outputs.retry == 'true'");
    expect(send).toContain('gh workflow run social-tree-approve.yml --repo "$REPO" --ref main -f pr="$PR"');
  });
});

describe('social-tree-approve.yml waits longer for the build than the build takes', () => {
  // build-full, the path every draft with a picture takes: 47 green runs on 2026-12-21/22, slowest 12.5 minutes.
  const SLOWEST_MEASURED_BUILD_MIN = 12.5;
  const wait = approveRaw.slice(approveRaw.indexOf('- name: Wait for the required build check'), approveRaw.indexOf('- name: Re-check the PR and base'));
  const polls = Number(/for i in \$\(seq 1 (\d+)\); do/.exec(wait)?.[1]);
  const sleep = Number(/sleep (\d+)/.exec(wait)?.[1]);
  const jobTimeout = Number(/\n {2}approve:[\s\S]*?timeout-minutes: (\d+)/.exec(approveRaw)?.[1]);

  it('gives the build check at least twice the slowest measured build to appear', () => {
    expect((polls * sleep) / 60).toBeGreaterThanOrEqual(2 * SLOWEST_MEASURED_BUILD_MIN);
  });

  it('still ends inside the job timeout, with room for the steps around it', () => {
    expect((polls * sleep) / 60).toBeLessThanOrEqual(jobTimeout - 15);
  });
});
