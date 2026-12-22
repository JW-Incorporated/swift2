// Workflow-wiring tests for social-draft-judge.yml. The decisions live in
// judge-drafts.mjs / rewrite-drafts.mjs and are unit-tested there; this file
// pins that the YAML keeps calling them in the right order, with the right
// secrets scope, and that the two properties the pipeline depends on survive
// a later edit (#6890):
//   - the job refuses to judge on top of its own or the approval stamp's
//     commit, which is what moved the PR head out from under an in-flight
//     social-tree-approve run and darkened the account from 2026-11-10;
//   - the bar is unchanged: approval is dispatched only when a judge pass
//     reports every score at or above 4.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { judgeRunTitle } from './judge-target.mjs';

const raw = readFileSync(join(ROOT, '.github', 'workflows', 'social-draft-judge.yml'), 'utf8');
// Comments (the header prose) are stripped so assertions pin executable text only.
const wf = raw.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
const at = (needle: string) => {
  const i = wf.indexOf(needle);
  expect(i, needle).toBeGreaterThan(-1);
  return i;
};

describe('social-draft-judge.yml', () => {
  it('judges again on our own judge commit only for a strict piece without facts, never on a stamp (docs/decisions.md 2026-12-21)', () => {
    expect(wf).toContain('judge-target.mjs needs-facts --repo "$REPO"');
    expect(wf).toContain('^social:\\ (independent\\ judge\\ scores|judge\\ rewrite)\\ ');
    expect(at('judge-target.mjs needs-facts')).toBeLessThan(at('git worktree add --detach "$RUNNER_TEMP/pr"'));
  });

  it("skips the run when the PR head is this machinery's own commit (judge, rewrite or approval stamp)", () => {
    expect(wf).toContain('HEAD_AUTHOR=$(git log -1 --format=%ae "$HEAD_SHA")');
    expect(wf).toContain('HEAD_SUBJECT=$(git log -1 --format=%s "$HEAD_SHA")');
    expect(wf).toContain('41898282+github-actions[bot]@users.noreply.github.com');
    expect(wf).toMatch(/independent\\ judge\\ scores\|judge\\ rewrite\|tree-auto\\ approval\\ stamp/);
    // The skip is expressed as count=0, which every later step is already gated on.
    expect(at('echo "count=0" >> "$GITHUB_OUTPUT"')).toBeLessThan(at('git worktree add --detach "$RUNNER_TEMP/pr"'));
    // Every commit subject the skip matches is one this repo actually writes.
    const approve = readFileSync(join(ROOT, '.github', 'workflows', 'social-tree-approve.yml'), 'utf8');
    expect(approve).toContain('git commit -m "social: tree-auto approval stamp (PR #$PR)"');
    expect(wf).toContain('git commit -m "social: independent judge scores (PR #$PR)"');
    expect(wf).toContain('git commit -m "social: judge rewrite and scores (PR #$PR)"');
    const poll = readFileSync(join(ROOT, 'scripts', 'social', 'social-approval-poll.mjs'), 'utf8');
    expect(poll).toContain("execGit(['config', 'user.email', 'github-actions[bot]@users.noreply.github.com']);");
    expect(poll).toContain('`social-approval: stamp ${allStamped.join(\', \')} (discord ✅ by founder, PR #${pr})`');
  });

  // The skip condition itself, run in bash: the poll's ✅ stamp is skipped (PR #7853), a draft is still judged.
  const skipIf = wf.slice(at('if { [ "$HEAD_AUTHOR"'), wf.indexOf('; then', at('if { [ "$HEAD_AUTHOR"')) + '; then'.length);
  const BOT = 'github-actions[bot]@users.noreply.github.com';
  const ACTIONS = `41898282+${BOT}`;
  const cases: Array<[string, string, string]> = [
    [BOT, 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #7853)', 'skip'],
    [ACTIONS, 'social: independent judge scores (PR #7853)', 'skip'],
    [ACTIONS, 'social: tree-auto approval stamp (PR #7853)', 'skip'],
    [BOT, 'social: reel draft for 2026-12-17 (a)', 'judge'],
    [BOT, 'social-approval: edit social/queue/a.json (discord ✏️ by founder, PR #7853)', 'judge'],
    [ACTIONS, 'social-approval: stamp social/queue/a.json (discord ✅ by founder, PR #7853)', 'judge'],
    [BOT, 'social: independent judge scores (PR #7853)', 'judge'],
  ];
  for (const [author, subject, want] of cases) {
    it(`the workflow's skip rule says ${want} for "${subject}" by ${author}`, () => {
      const r = spawnSync('bash', ['-c', `${skipIf} echo skip; else echo judge; fi`], { env: { PATH: process.env.PATH ?? '', HEAD_AUTHOR: author, HEAD_SUBJECT: subject }, encoding: 'utf8' });
      expect(r.stderr).toBe('');
      expect(r.stdout.trim()).toBe(want);
    });
  }

  it('judges, then rewrites once, then judges again — in that order, each on the pinned PR files', () => {
    const pass1 = at('--pass 1');
    const rewrite = at('rewrite-drafts.mjs');
    const pass2 = at('--pass 2');
    expect(pass1).toBeLessThan(rewrite);
    expect(rewrite).toBeLessThan(pass2);
    expect(wf).toContain('--reasons-out "$RUNNER_TEMP/judge-reasons.json"');
    expect(wf).toContain('--reasons "$RUNNER_TEMP/judge-reasons.json"');
    // Pass 2 re-scores only what the rewrite changed.
    expect(wf).toContain('--already "$RUNNER_TEMP/judged.json"');
  });

  it('runs the rewrite only on a refusal, and only when a rewrite was actually produced', () => {
    expect(wf).toContain("if: steps.pin.outputs.count != '0' && steps.judge.outputs.all_pass == 'false'");
    expect(wf).toContain("if: steps.rewrite.outputs.rewrote != '' && steps.rewrite.outputs.rewrote != '0'");
  });

  it('keeps the bar: approval is dispatched only when a judge pass reports every score clear', () => {
    expect(wf).toContain("if: steps.push.outputs.pushed == 'true' && (steps.judge.outputs.all_pass == 'true' || steps.judge2.outputs.all_pass == 'true')");
    // No rewrite output can authorise a dispatch on its own.
    expect(wf).not.toMatch(/Dispatch social-tree-approve[\s\S]{0,200}steps\.rewrite/);
  });

  it('sends no heads-up itself (the approval run does, before its merge) and asks the owner for nothing: no piece waits for his tick (docs/decisions.md 2026-12-21)', () => {
    expect(wf).not.toContain('Send the owner the heads-up');
    expect(wf).not.toContain('Send the owner the message');
    expect(wf).not.toContain('--owner-waits');
    expect(wf).not.toContain('social-approval-notify.yml');
  });

  it('comments both judge passes and the rewrite on the PR as one comment', () => {
    expect(wf).toContain('for f in judge-summary.md rewrite-summary.md judge-summary-2.md; do');
    expect(wf).toContain('--body-file "$RUNNER_TEMP/judge-comment.md"');
  });

  it('keeps the signing key out of every LLM step and signs whatever record the file ends up with', () => {
    const block = (name: string) => {
      const start = at(name);
      const next = wf.indexOf('\n      - name:', start + 1);
      return wf.slice(start, next === -1 ? undefined : next);
    };
    for (const step of ['name: Judge the captions', 'name: Rewrite the captions the judge refused (once)', 'name: Judge the rewritten captions']) {
      expect(block(step)).not.toContain('SOCIAL_JUDGE_KEY');
      expect(block(step)).not.toContain('SOCIAL_APPROVAL_KEY');
      expect(block(step)).toContain('CLAUDE_CODE_OAUTH_TOKEN');
    }
    const sign = block('name: Sign the judge records');
    expect(sign).toContain('SOCIAL_JUDGE_KEY: ${{ secrets.SOCIAL_JUDGE_KEY }}');
    expect(sign).not.toContain('CLAUDE_CODE_OAUTH_TOKEN');
    expect(sign).toContain('--sign "$RUNNER_TEMP/judged2.json"');
  });

  it('runs only the resolve/judge/rewrite/rescue/calibration scripts — never a posting or stamping path', () => {
    const scripts = [...new Set((wf.match(/scripts\/social\/[A-Za-z0-9-]+\.mjs/g) ?? []))];
    expect(scripts.sort()).toEqual([
      'scripts/social/approve-retry.mjs',
      'scripts/social/calibrate-judge.mjs',
      'scripts/social/drop-refused-pairs.mjs',
      'scripts/social/judge-drafts.mjs',
      'scripts/social/judge-target.mjs',
      'scripts/social/rescue-refused-draft.mjs',
      'scripts/social/rewrite-drafts.mjs',
      'scripts/social/rolling-view.mjs',
      'scripts/social/withheld-notice.mjs',
    ]);
    expect(wf).not.toContain('"approval"');
  });
});

// #7355: two entry points (pull_request_target, and workflow_dispatch with `pr`), one `resolve` gate.
describe('social-draft-judge.yml entry points', () => {
  const job = (name: string) => {
    const start = at(`\n  ${name}:\n`);
    const next = wf.slice(start + 1).search(/\n {2}[a-z_]+:\n/);
    return next === -1 ? wf.slice(start) : wf.slice(start, start + 1 + next);
  };
  it('judge runs only on resolve ok, keyed by the resolved PR', () => {
    const judge = job('judge');
    expect(judge).toContain('needs: resolve');
    expect(judge).toContain("if: needs.resolve.outputs.ok == 'true'");
    expect(judge).toContain('group: social-draft-judge-${{ needs.resolve.outputs.pr }}');
    expect(judge).toContain('PR: ${{ needs.resolve.outputs.pr }}');
    expect(judge).toContain('HEAD_REF: ${{ needs.resolve.outputs.head_ref }}');
    expect(judge).toContain('pr: ${{ needs.resolve.outputs.pr }}');
  });
  it('judge fails, after the machinery skip, when the fetched head is not the head resolve checked', () => {
    const judge = job('judge');
    expect(judge).toContain('RESOLVED_SHA: ${{ needs.resolve.outputs.head_sha }}');
    const pin = at('if [ "$HEAD_SHA" != "$RESOLVED_SHA" ]; then');
    expect(at('echo "count=0" >> "$GITHUB_OUTPUT"')).toBeLessThan(pin);
    expect(pin).toBeLessThan(at('git worktree add --detach "$RUNNER_TEMP/pr"'));
    expect(wf.slice(pin, wf.indexOf('fi', pin))).toMatch(/::error::[\s\S]*exit 1/);
  });
  it('no event-payload PR fields remain in judge or rescue', () => {
    for (const name of ['judge', 'rescue']) {
      expect(job(name)).not.toContain('github.event.pull_request');
      expect(job(name)).not.toContain('github.head_ref');
    }
    expect(job('rescue')).toContain('needs: judge');
    expect(job('rescue')).toContain('PR: ${{ needs.judge.outputs.pr }}');
  });
  it('resolve holds no environment and no secrets, runs on main, and passes the PR through env', () => {
    const resolve = job('resolve');
    expect(resolve).not.toContain('environment:');
    expect(resolve).not.toContain('secrets.');
    expect(resolve).toContain("if: github.ref == 'refs/heads/main' && (github.event_name == 'pull_request_target' || inputs.pr != '')");
    expect(resolve).toContain('PR: ${{ github.event.pull_request.number || inputs.pr }}');
    expect(resolve).toContain('TRIGGERING_ACTOR: ${{ github.triggering_actor }}');
    expect(resolve).toContain('EVENT_NAME: ${{ github.event_name }}');
    const runLines = resolve.split('\n').filter((l) => /^\s+run:/.test(l));
    expect(runLines).toEqual(['        run: node scripts/social/judge-target.mjs resolve --pr "$PR" --repo "$REPO"']);
  });
  it('names a dispatched judge run exactly as judge-target.mjs expects (judgeRunTitle)', () => {
    expect(wf).toContain(`run-name: \${{ inputs.pr != '' && format('${judgeRunTitle('{0}')}', inputs.pr) || inputs.calibrate_models != '' && 'social-draft-judge calibration' || github.event.pull_request.title || 'social-draft-judge' }}`);
  });
  it('a dispatch is either a calibration or a judge run, never both', () => {
    expect(job('calibrate')).toContain("if: github.event_name == 'workflow_dispatch' && inputs.calibrate_models != '' && inputs.pr == ''");
  });
  it('the sweep workflow has no trigger other than workflow_dispatch and calls only the sweep', () => {
    const sweep = readFileSync(join(ROOT, '.github', 'workflows', 'social-judge-sweep.yml'), 'utf8');
    const on = sweep.slice(sweep.indexOf('\non:\n'), sweep.indexOf('\npermissions:'));
    expect(on.split('\n').filter((l) => /^ {2}\S/.test(l))).toEqual(['  workflow_dispatch: {}']);
    expect(sweep).toMatch(/^concurrency:\n {2}group: social-judge-sweep\n {2}cancel-in-progress: false$/m);
    expect(sweep).toContain('node scripts/social/judge-target.mjs sweep --repo "$GITHUB_REPOSITORY" --dispatch');
    expect(sweep).not.toContain('secrets.');
  });
});
