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

// The three conditions the bar hangs on, as the workflow must spell them. Pinned here and evaluated below.
const DISPATCH_IF = "steps.push.outputs.pushed == 'true' && (steps.judge.outputs.all_pass == 'true' || steps.judge2.outputs.all_pass == 'true' || steps.judge3.outputs.all_pass == 'true')";
const ROUND2_IF = "steps.pin.outputs.count != '0' && ((steps.judge2.outcome == 'success' && steps.judge2.outputs.all_pass == 'false') || (steps.judge2.outcome == 'skipped' && steps.judge.outputs.all_pass == 'false'))";
const REFUSED_IF = "steps.pin.outputs.count != '0' && steps.sign.outputs.signed == 'true' && ((steps.judge3.outcome == 'success' && steps.judge3.outputs.all_pass == 'false') || (steps.judge3.outcome == 'skipped' && steps.judge2.outcome == 'success' && steps.judge2.outputs.all_pass == 'false') || (steps.judge3.outcome == 'skipped' && steps.judge2.outcome == 'skipped' && steps.judge.outputs.all_pass == 'false'))";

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

  it('judges, rewrites, judges, rewrites once more and judges a last time — in that order, each on the pinned PR files', () => {
    const order = ['--pass 1', 'name: Rewrite the captions the judge refused (round 1)', '--pass 2', 'name: Rewrite the captions the judge still refuses (round 2)', '--pass 3', 'name: Sign the judge records'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(wf.match(/node scripts\/social\/rewrite-drafts\.mjs/g)).toHaveLength(2);
    expect(wf.match(/judge-drafts\.mjs --pass \d/g)).toEqual(['judge-drafts.mjs --pass 1', 'judge-drafts.mjs --pass 2', 'judge-drafts.mjs --pass 3']);
    // Each rewrite is handed the reasons of the passes before it; pass 2 writes its own for round 2.
    expect(wf).toContain('--reasons-out "$RUNNER_TEMP/judge-reasons.json"');
    expect(wf).toContain('--reasons-out "$RUNNER_TEMP/judge-reasons-2.json"');
    // The last pass writes its reasons too: the held-back line of a draft that pass 3 refused had none to go by.
    expect(wf).toContain('--reasons-out "$RUNNER_TEMP/judge-reasons-3.json"');
    expect(wf).toContain('for f in judge-reasons-0.json judge-reasons.json; do');
    expect(wf).toContain('for f in judge-reasons-0.json judge-reasons.json judge-reasons-2.json; do');
    // Pass 2 and pass 3 re-score only what a rewrite changed: what this run scored or kept before is kept.
    expect(wf).toContain(`jq -s 'add' "$RUNNER_TEMP/judged.json" "$RUNNER_TEMP/kept.json" > "$RUNNER_TEMP/scored-1.json"`);
    expect(wf).toContain('--already "$RUNNER_TEMP/scored-1.json" --carry "$RUNNER_TEMP/judge-summary.md"');
    expect(wf).toContain('SCORED=("$RUNNER_TEMP/judged.json" "$RUNNER_TEMP/kept.json")');
    expect(wf).toContain('--already "$RUNNER_TEMP/scored-2.json" --carry "$CARRY"');
  });

  // docs/decisions.md 2026-12-23: a draft that is already held is mended without its held words being judged again.
  it('picks up an already held draft on our own judge commit, reads the reasons back, and judges only what changes', () => {
    expect(wf).toContain('RESCUE_ENABLED: ${{ vars.SOCIAL_RESCUE_ENABLED }}');
    expect(at('rescue-state.mjs needs "${STALE_FILES[@]}"')).toBeLessThan(at('git worktree add --detach "$RUNNER_TEMP/pr"'));
    // A strict piece without its facts check is judged first; the rescue is the else of that.
    expect(at("grep -q '^needs-facts=true$'")).toBeLessThan(at("elif grep -q '^needs-rescue=true$'"));
    expect(at("elif grep -q '^needs-rescue=true$'")).toBeLessThan(at('echo "rescue=true" >> "$GITHUB_OUTPUT"'));
    const reasons = wf.slice(at("name: Read the judge's reasons back"), at('name: Judge the captions'));
    expect(reasons).toContain("if: steps.pin.outputs.rescue == 'true' && steps.pin.outputs.count != '0'");
    expect(reasons).toContain('continue-on-error: true');
    expect(reasons).toContain('rescue-state.mjs reasons --pr "$PR" --repo "$REPO" --out "$RUNNER_TEMP/judge-reasons-0.json"');
    expect(reasons).not.toMatch(/CLAUDE_CODE_OAUTH_TOKEN|SOCIAL_JUDGE_KEY|SOCIAL_POSTER_PAT/);
    // Only a rescue run keeps records it did not write itself, and only signed ones: pass 1 lists what it kept, and
    // the later passes go by that list and by what the run judged, never by "every file" again.
    expect(wf).toContain(`if [ "$RESCUE" = 'true' ]; then KEEP=(--already "$RUNNER_TEMP/all-files.json" --signed-only); fi`);
    expect(wf).toContain('--judged-out "$RUNNER_TEMP/judged.json" --kept-out "$RUNNER_TEMP/kept.json"');
    expect(wf.match(/all-files\.json" --signed-only/g)).toHaveLength(1);
    expect(wf.match(/--already "\$RUNNER_TEMP\/all-files\.json"/g)).toHaveLength(1);
    // Two steps know that the run mends a held draft: pass 1 (what to keep) and the sign step (a missing key fails).
    expect(wf.match(/RESCUE: \$\{\{ steps\.pin\.outputs\.rescue \}\}/g)).toHaveLength(2);
    // The comment a later run reads the reasons back from names its run, as the last thing in it.
    const say = wf.slice(at('name: Comment the scores on the PR'), at('name: Dispatch social-tree-approve once every score and the peer review clear'));
    expect(say).toContain('echo "<!-- social-draft-judge run $GITHUB_RUN_ID -->" >> "$RUNNER_TEMP/judge-comment.md"');
    expect(say.indexOf('social-draft-judge run $GITHUB_RUN_ID')).toBeGreaterThan(say.indexOf('for f in judge-summary.md'));
    expect(say.indexOf('social-draft-judge run $GITHUB_RUN_ID')).toBeLessThan(say.indexOf('gh pr comment'));
    // A rescue run that changed nothing is the last run for that commit, and its line says so; the reasons of the run go with it.
    const tell = wf.slice(wf.indexOf('name: Tell the approval channel what the peer review held back'), wf.indexOf('name: Drop the refused pairs'));
    expect(tell).toContain("if: steps.verdict.outputs.refused == 'true'\n");
    expect(tell).toContain("LAST: ${{ steps.pin.outputs.rescue == 'true' && steps.push.outputs.pushed != 'true' }}");
    expect(tell).toContain('if [ "$LAST" = "true" ]; then MORE+=(--last); fi');
    expect(tell).toContain('for f in judge-reasons-0.json judge-reasons.json judge-reasons-2.json judge-reasons-3.json; do');
    expect(tell).toContain('withheld-notice.mjs --repo "$REPO" --pr "$PR" "${MORE[@]}" --held "${FILES[@]}"');
    // It holds the channel's webhook and no signing key, and never dispatches anything.
    expect(tell).not.toMatch(/SOCIAL_JUDGE_KEY|gh workflow run|CLAUDE_CODE_OAUTH_TOKEN/);
    // The rescue job is told the same thing, so a planner's reel that no rewrite came for is replaced and never left
    // held until its deadline (rescue-refused-draft.mjs reelPlan).
    expect(wf).toContain("      last: ${{ steps.pin.outputs.rescue == 'true' && steps.push.outputs.pushed != 'true' }}");
    const rescueJob = wf.slice(wf.indexOf('\n  rescue:\n'), wf.indexOf('\n  calibrate:\n'));
    expect(rescueJob).toContain('LAST: ${{ needs.judge.outputs.last }}');
    expect(rescueJob).toContain('if [ "$LAST" = "true" ]; then MORE+=(--last); fi');
    expect(rescueJob).toContain('--summary "$SUMMARY_DIR/judge-summary-3.md" "${MORE[@]}" --apply');
  });

  it('runs the rewrite only on a refusal, and only when a rewrite was actually produced', () => {
    expect(wf).toContain("if: steps.pin.outputs.count != '0' && steps.judge.outputs.all_pass == 'false'");
    expect(wf).toContain("if: steps.rewrite.outputs.rewrote != '' && steps.rewrite.outputs.rewrote != '0'");
  });

  it('keeps the bar: approval is dispatched only when a judge pass reports every score clear', () => {
    expect(wf).toContain(`if: ${DISPATCH_IF}`);
    // No rewrite output can authorise a dispatch on its own.
    expect(wf).not.toMatch(/Dispatch social-tree-approve[\s\S]{0,200}steps\.rewrite/);
    expect(DISPATCH_IF).not.toContain('rewrite');
    expect(DISPATCH_IF).not.toContain('rescue');
  });

  it('runs round 2 only on what the last pass still refuses, and pass 3 only when round 2 produced a rewrite', () => {
    expect(wf).toContain(`if: ${ROUND2_IF}`);
    expect(wf).toContain("if: steps.rewrite2.outputs.rewrote != '' && steps.rewrite2.outputs.rewrote != '0'");
    expect(wf).toContain(`if: ${REFUSED_IF}`);
  });

  // The conditions themselves, evaluated: what a run does for every way the three passes can end.
  const walk = (ends: { p1: boolean; rewrote1?: boolean; p2?: boolean; rewrote2?: boolean; p3?: boolean }) => {
    const step = (ran: boolean, pass?: boolean) => ({ outcome: ran ? 'success' : 'skipped', outputs: { all_pass: ran ? String(pass) : '' } });
    const judge = step(true, ends.p1);
    const ranRewrite = !ends.p1;
    const judge2 = step(ranRewrite && ends.rewrote1 === true, ends.p2);
    const steps: Record<string, unknown> = { pin: { outputs: { count: '1' } }, sign: { outputs: { signed: 'true' } }, push: { outputs: { pushed: 'true' } }, judge, judge2 };
    const truth = (expr: string) => Boolean(new Function('steps', `return ${expr.replace(/==/g, '===').replace(/!=(?!=)/g, '!==')};`)(steps));
    const round2 = truth(ROUND2_IF);
    steps.judge3 = step(round2 && ends.rewrote2 === true, ends.p3);
    return { round2, pass3: (steps.judge3 as { outcome: string }).outcome === 'success', dispatch: truth(DISPATCH_IF), refused: truth(REFUSED_IF) };
  };
  it('a clean first pass goes to approval with no rewrite at all', () => {
    expect(walk({ p1: true })).toEqual({ round2: false, pass3: false, dispatch: true, refused: false });
  });
  it('a draft that passes after one rewrite goes to approval and is not rewritten again', () => {
    expect(walk({ p1: false, rewrote1: true, p2: true })).toEqual({ round2: false, pass3: false, dispatch: true, refused: false });
  });
  it('a draft that passes after the second rewrite goes to approval', () => {
    expect(walk({ p1: false, rewrote1: true, p2: false, rewrote2: true, p3: true })).toEqual({ round2: true, pass3: true, dispatch: true, refused: false });
    // Round 1 was thrown away by the code gates, round 2 worked: pass 2 never ran, pass 3 decides.
    expect(walk({ p1: false, rewrote1: false, rewrote2: true, p3: true })).toEqual({ round2: true, pass3: true, dispatch: true, refused: false });
  });
  it('still held after every attempt allowed: no approval is dispatched and the refusal is recorded (the loud path)', () => {
    expect(walk({ p1: false, rewrote1: true, p2: false, rewrote2: true, p3: false })).toEqual({ round2: true, pass3: true, dispatch: false, refused: true });
    expect(walk({ p1: false, rewrote1: true, p2: false, rewrote2: false })).toEqual({ round2: true, pass3: false, dispatch: false, refused: true });
    expect(walk({ p1: false, rewrote1: false, rewrote2: false })).toEqual({ round2: true, pass3: false, dispatch: false, refused: true });
  });
  it('no way the passes end both dispatches approval and records a refusal, and a dispatch always has a passing pass', () => {
    const bools = [true, false];
    for (const p1 of bools) for (const rewrote1 of bools) for (const p2 of bools) for (const rewrote2 of bools) for (const p3 of bools) {
      const r = walk({ p1, rewrote1, p2, rewrote2, p3 });
      expect(r.dispatch && r.refused).toBe(false);
      const lastPass = r.pass3 ? p3 : !p1 && rewrote1 ? p2 : p1;
      expect(r.dispatch, JSON.stringify({ p1, rewrote1, p2, rewrote2, p3 })).toBe(lastPass);
      expect(r.refused).toBe(!lastPass);
    }
  });

  it('sends no heads-up itself (the approval run does, before its merge) and asks the owner for nothing: no piece waits for his tick (docs/decisions.md 2026-12-21)', () => {
    expect(wf).not.toContain('Send the owner the heads-up');
    expect(wf).not.toContain('Send the owner the message');
    expect(wf).not.toContain('--owner-waits');
    expect(wf).not.toContain('social-approval-notify.yml');
  });

  it('comments every judge pass and every rewrite on the PR as one comment', () => {
    expect(wf).toContain('for f in judge-summary.md rewrite-summary.md judge-summary-2.md rewrite-summary-2.md judge-summary-3.md; do');
    expect(wf).toContain('--body-file "$RUNNER_TEMP/judge-comment.md"');
  });

  it('keeps the signing key out of every LLM step and signs whatever record the file ends up with', () => {
    const block = (name: string) => {
      const start = at(name);
      const next = wf.indexOf('\n      - name:', start + 1);
      return wf.slice(start, next === -1 ? undefined : next);
    };
    for (const step of ['name: Judge the captions', 'name: Rewrite the captions the judge refused (round 1)', 'name: Judge the rewritten captions', 'name: Rewrite the captions the judge still refuses (round 2)', 'name: Judge the captions rewritten in round 2']) {
      expect(block(step)).not.toContain('SOCIAL_JUDGE_KEY');
      expect(block(step)).not.toContain('SOCIAL_APPROVAL_KEY');
      expect(block(step)).toContain('CLAUDE_CODE_OAUTH_TOKEN');
    }
    const sign = block('name: Sign the judge records');
    expect(sign).toContain('SOCIAL_JUDGE_KEY: ${{ secrets.SOCIAL_JUDGE_KEY }}');
    expect(sign).not.toContain('CLAUDE_CODE_OAUTH_TOKEN');
    expect(sign).toContain('--sign "$RUNNER_TEMP/judged2.json"');
    expect(sign).toContain('--sign "$RUNNER_TEMP/judged3.json"');
    // A record this run kept and did not write (an already held draft) is never signed: only the --judged-out lists are.
    expect(sign).not.toContain('all-files.json');
    expect(sign).not.toContain('--sign "$RUNNER_TEMP/kept.json"');
    // But its signature is proved here, where the key is, before anything is signed: a kept record that is not this
    // workflow's fails the step, and the push, the approval dispatch and the rescue all come after it.
    expect(sign).toContain('node scripts/social/judge-drafts.mjs --verify-kept "$RUNNER_TEMP/kept.json" "${PROVE[@]}"');
    // In a run that mends a held draft a missing key fails the step (--rescue); it never only warns.
    expect(sign).toContain('RESCUE: ${{ steps.pin.outputs.rescue }}');
    expect(sign).toContain("if [ \"$RESCUE\" = 'true' ]; then PROVE+=(--rescue); fi");
    expect(sign.indexOf('--verify-kept')).toBeLessThan(sign.indexOf('--sign "$RUNNER_TEMP/judged.json"'));
    expect(sign).toContain('set -euo pipefail');
    expect(sign).not.toContain('continue-on-error');
    expect(at('--verify-kept')).toBeLessThan(at('name: Commit the judge records to the PR branch'));
    // The key is in the sign step and nowhere else in the judge job.
    expect(wf.match(/SOCIAL_JUDGE_KEY: \$\{\{ secrets\.SOCIAL_JUDGE_KEY \}\}/g)).toHaveLength(1);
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
      'scripts/social/rescue-state.mjs',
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
    // The same switch as the rescue job: "false" stops the pick-up of held drafts and nothing else.
    expect(sweep).toContain('RESCUE_ENABLED: ${{ vars.SOCIAL_RESCUE_ENABLED }}');
  });
});
