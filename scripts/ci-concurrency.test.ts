// `main` CI must run on every merged commit. A shared `main` concurrency group
// silently drops queued runs when merges cluster (GitHub keeps one pending run
// per group), so `main` pushes are grouped per commit; PRs stay per-ref and
// cancel superseded runs. See the comment above `concurrency:` in ci.yml.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from './lib/generated-content.mjs';

const ci = parse(readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8'));

describe('ci.yml concurrency', () => {
  it('groups main pushes per commit so none is ever replaced while queued', () => {
    expect(ci.concurrency.group).toContain('github.sha');
    expect(ci.concurrency.group).not.toBe('ci-${{ github.ref }}');
  });

  it('only cancels in-progress runs for pull requests', () => {
    expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
  });
});

describe('ci.yml build-content lane', () => {
  it('lints supabase/ so lint-failing vault PRs cannot merge via the content path', () => {
    const steps: { run?: string }[] = ci.jobs['build-content'].steps;
    expect(steps.some((s) => s.run === 'npx eslint supabase')).toBe(true);
  });
});

describe('ci.yml dependency-downgrade guard', () => {
  it('judges a push against the main it replaced and a pull request against live main', () => {
    const steps: { name?: string; run?: string; env?: Record<string, string> }[] = ci.jobs['build-full'].steps;
    const guard = steps.find((s) => s.run?.includes('check:no-downgrade'));
    expect(guard?.env?.DOWNGRADE_BASE).toBe("${{ github.event_name == 'push' && github.event.before || 'main' }}");
    expect(guard?.run).toContain('git fetch --no-tags --depth=1 origin "$DOWNGRADE_BASE"');
  });
});
