// Issue #7393: the daily founders-brief issue was retired on 2026-09-30 for
// the permanent pinned status page (docs/ops/status-page.md,
// scripts/marjorie/lib/brief-guard.mjs: "a delivered brief is now the dated
// ping stamp on the status page"). No `founders-brief` issue has been opened
// since, so a prompt step that posts to "the most recent founders-brief
// issue" with `--state all` lands its comment on closed issue #4630 — a
// two-month-old issue nobody reads.
//
// These prompts are prose an LLM run follows, not code, so this pins the one
// literal fact each writing step has to state: the target is the OPEN
// status-page issue. Reads of a historical brief (kevin-*, marjorie-hermes-
// daily) and `--state open` lookups that simply return nothing
// (marjorie-chat) are not this bug and are intentionally unchanged.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = 'docs/agents/runner-prompts';
const read = (p: string) => readFileSync(resolve(p), 'utf8').replace(/\r\n/g, '\n');

// Prompts whose step POSTS a comment to the founders' daily surface.
const WRITERS = [
  'tree-daily-draft.md',
  'tree-weekly-plan.md',
  'plan-recheck.md',
  'plan-recheck-marjorie.md',
];

describe('runner prompts target the status page, not the retired founders brief', () => {
  it.each(WRITERS)('%s looks the target up by the open status-page label', (file) => {
    const text = read(`${DIR}/${file}`);
    expect(text).toContain('gh issue list --label status-page --state open --limit 1');
    expect(text).not.toMatch(/--label founders-brief/);
  });

  it('no prompt resolves a comment target with a state-insensitive founders-brief lookup', () => {
    const offenders = readdirSync(resolve(DIR))
      .filter((f) => f.endsWith('.md'))
      .filter((f) => /--label founders-brief --state all/.test(read(`${DIR}/${f}`)));
    expect(offenders).toEqual([]);
  });
});
