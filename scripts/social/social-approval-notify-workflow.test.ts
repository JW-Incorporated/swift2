// Workflow-invariant tests for social-approval-notify.yml — same convention
// as social-poster-workflow.test.ts: these pin safety/recovery controls in
// the YAML text so they can't be silently dropped in an unrelated cleanup.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { filterAlreadyStamped } from './lib/stamp-health.mjs';

const wf = readFileSync(join(ROOT, '.github', 'workflows', 'social-approval-notify.yml'), 'utf8');

describe('social-approval-notify.yml — the already-stamped filter (PR #4139)', () => {
  it('projects `approval` into BOTH manifests — without it the filter sees every draft as unstamped and filters nothing', () => {
    const projections = wf.match(/'\{file: \$file,[^']*\}'/g) ?? [];
    expect(projections).toHaveLength(2);
    for (const p of projections) expect(p).toMatch(/\bapproval\b/);
  });

  // Codex round 1, MEDIUM 1 (PR #4144): `critique` went missing from this
  // exact projection the same way `approval` once did above — the
  // rationale (formatRationaleLine, approval-prompt.mjs) silently never
  // rendered in a real brief because this projection never sent it, even
  // though every test that passed a full draft object straight in (not
  // this projected shape) kept passing. Pinned here the same way.
  it('projects `critique` into BOTH manifests — without it the brief\'s rationale (formatRationaleLine) silently never renders', () => {
    const projections = wf.match(/'\{file: \$file,[^']*\}'/g) ?? [];
    expect(projections).toHaveLength(2);
    for (const p of projections) expect(p).toMatch(/\bcritique\b/);
  });

  // Bots v2 W2: the approval post shows a lone item's written reason, so the
  // projection must carry it (same failure mode as `critique` above).
  it('projects `singlePlatformReason` into BOTH manifests — without it the approval post cannot show why an item is single-platform', () => {
    const projections = wf.match(/'\{file: \$file,[^']*\}'/g) ?? [];
    expect(projections).toHaveLength(2);
    for (const p of projections) expect(p).toMatch(/\bsinglePlatformReason\b/);
  });

  it('hands the PR number and head SHA to the filter in BOTH jobs, so a stamp that no longer covers the branch is re-briefed instead of suppressing the whole prompt (round 4, Codex HIGH)', () => {
    const calls = wf.match(/node scripts\/social\/filter-already-stamped\.mjs [^\n]+/g) ?? [];
    expect(calls).toHaveLength(2);
    for (const c of calls) {
      expect(c).toContain('--pr "$PR"');
      expect(c).toContain('--head "$SHA"');
      expect(c).toContain('--head-ref "$HEAD_REF"'); // without it a Tree-approved draft is asked about again
    }
  });

  it('can be started for one PR, on main only, without touching the others', () => {
    expect(wf).toContain("if: github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main')");
    const filter = /OPEN=\$\(awk -F '\\t' -v pr="\$ONLY_PR" '([^']+)' <<<"\$OPEN"\)/.exec(wf)?.[1];
    const only = (pr: string) => execFileSync('awk', ['-F', '\t', '-v', `pr=${pr}`, String(filter)], { input: '12\tu12\ts\tb\n2\tu2\ts\tb\n', encoding: 'utf8' }).trim();
    expect(only('2')).toBe('2\tu2\ts\tb');
    expect(only('7')).toBe('');
  });

  const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
  it.skipIf(!hasJq)('recognises a real approved news photo in BOTH jobs: `extraSlot` is signed, so it must reach the filter', () => {
    const posted = readFileSync(join(ROOT, 'social', 'posted', 'heartbeat-event-news-carly-simon-gma-tribute-2026-12-11-x.json'), 'utf8');
    const filters = [...wf.matchAll(/'(\{file: \$file,[^']*)' \\\n +\| jq '([^']*)'/g)].map((m) => `${m[1]} | ${m[2]}`);
    expect(filters).toHaveLength(2);
    const asked = (filter: string, headRef = 'tree/draft/news') => {
      const draft = JSON.parse(execFileSync('jq', ['--arg', 'file', 'f.json', filter], { input: posted, encoding: 'utf8' }));
      return filterAlreadyStamped([draft], { head: null, gitState: null, approvers: SOCIAL_APPROVERS, headRef }).length;
    };
    for (const filter of filters) {
      expect(asked(filter)).toBe(0);
      expect(asked(filter.replace('extraSlot, ', ''))).toBe(1);
      expect(asked(filter, '')).toBe(1);
    }
  });
});
