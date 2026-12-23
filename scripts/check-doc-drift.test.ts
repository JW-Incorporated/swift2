import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  automationIndex,
  backupCopies,
  checkDocDrift,
  deadPaths,
  deadScripts,
  instructionFiles,
  knownScripts,
  livePrompts,
  missingPrompts,
  pathRefs,
  retiredTerms,
} from './check-doc-drift.mjs';
import {
  AUTOMATION_UNDESCRIBED,
  RETIRED_TERMS,
  RUNTIME_PATHS,
  TOP_DIRS,
} from './lib/doc-drift-rules.mjs';

const root = mkdtempSync(join(tmpdir(), 'doc-drift-test-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function put(rel: string, text = '') {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

put('scripts/real.mjs');
put('docs/social/pipeline.md');
put(
  'docs/agents/runner-prompts/live.md',
  'Then read `vault-lanes/1-lane.md` and run `node scripts/gone.mjs --dry`.',
);
put('docs/agents/runner-prompts/vault-lanes/1-lane.md', 'A lane.');
put('docs/agents/runner-prompts/vault-lanes/2-lane.md', 'A lane only the folder name reaches.');
put('docs/agents/runner-prompts/retired.md', 'Nobody runs this: `scripts/long-gone.mjs`.');
put(
  '.github/workflows/routine-a.yml',
  [
    'on: workflow_dispatch',
    'jobs:',
    '  run:',
    '    with:',
    '      prompt_file: docs/agents/runner-prompts/live.md',
    '',
  ].join('\n'),
);
put(
  '.github/workflows/routine-b.yml',
  [
    '# was docs/agents/runner-prompts/deleted-long-ago.md',
    '      prompt_file: "docs/agents/runner-prompts/missing.md"',
    '',
  ].join('\n'),
);
put(
  '.github/workflows/routine-template.yml',
  [
    '    inputs:',
    '      prompt_file:',
    '        description: "the prompt"',
    '      x: ${{ inputs.prompt_file }}',
    '',
  ].join('\n'),
);

describe('pathRefs', () => {
  it('reads repo paths out of backticks, also inside a command', () => {
    const text =
      'See `scripts/a.mjs`, run `node scripts/b.mjs --flag x`, and `docs/c.md:40-48` / `apps/web/`.';
    expect(pathRefs(text).map((r) => r.path)).toEqual([
      'scripts/a.mjs',
      'scripts/b.mjs',
      'docs/c.md',
      'apps/web',
    ]);
  });

  it('leaves out patterns, placeholders, other folders and bare names', () => {
    const text =
      '`scripts/*.mjs` `social/queue/<id>.json` `lib/{a,b}.ts` `node_modules/x/y` `guard.sh` `~/.longlive/x` scripts/unticked.mjs';
    expect(pathRefs(text)).toEqual([]);
  });

  it('reads only the first cell of a table row when asked', () => {
    const text = [
      '| `scripts/a.mjs` | replaces `scripts/old.mjs` |',
      'prose with `scripts/prose.mjs`',
    ].join('\n');
    expect(pathRefs(text, { firstCellOnly: true })).toEqual([{ line: 1, path: 'scripts/a.mjs' }]);
  });
});

describe('deadPaths', () => {
  it('names a path that is gone and passes one that exists', () => {
    const found = deadPaths('CLAUDE.md', 'Run `scripts/real.mjs`.\nThen `scripts/gone.mjs`.', root);
    expect(found).toEqual([
      { check: 'path', file: 'CLAUDE.md', line: 2, detail: '`scripts/gone.mjs` does not exist' },
    ]);
  });

  it('takes a path relative to the folder of the doc that names it', () => {
    expect(deadPaths('docs/AUTOMATION.md', 'See `social/pipeline.md`.', root)).toEqual([]);
    expect(deadPaths('CLAUDE.md', 'See `social/pipeline.md`.', root)).toHaveLength(1);
  });

  it('skips generated files, env files and the paths listed as made at run time', () => {
    const text =
      '`apps/web/lib/x.generated.ts` `apps/web/.env.local` `social/withdrawn-handled.json` `social/learning/log/2027-W01.json`';
    expect(deadPaths('CLAUDE.md', text, root)).toEqual([]);
  });

  it('checks MAP.md by the first cell of a row only', () => {
    const text =
      '| `scripts/real.mjs` | replaces `scripts/gone.mjs` |\n| `scripts/gone.mjs` | a row for nothing |';
    expect(deadPaths('MAP.md', text, root).map((f) => f.line)).toEqual([2]);
  });
});

describe('retiredTerms', () => {
  // Each line is text that was on main on 2026-12-23, in a file agents are told to read.
  const stale: Record<string, string> = {
    codex: '- **Code health** — tests, typecheck, Codex review, small PRs, the',
    'wyatt-decides':
      'a direct link, and "needs Wyatt / in-session dev pass" if it is actionable code review.',
    'owner-tick':
      "  question touches any guardrail there (the owner's ✅ before posting, rights/credit/",
    'owner-tick-fallback':
      "(no founder ✅ required; the owner's ✅ prompt may still appear during the transition as a fallback), and you",
    'person-presses-post': 'Facebook GROUP comments are unchanged: a human presses Post.',
    'claude-ai-routines':
      '1. **Scheduled agents:** disable every routine at <https://claude.ai/code/routines>',
  };

  it('has a stale line for every rule, and each rule catches its own', () => {
    expect(Object.keys(stale).sort()).toEqual(RETIRED_TERMS.map((r) => r.id).sort());
    for (const rule of RETIRED_TERMS) {
      const found = retiredTerms('docs/cto-role.md', stale[rule.id], [rule]);
      expect(found, rule.id).toHaveLength(1);
      expect(found[0].detail).toContain(rule.record);
    }
  });

  it('leaves the lines that state a retirement alone', () => {
    const fine = [
      'Codex is not used (owner, 2026-12-12).',
      'say "ask Wyatt" or "Wyatt decides," that means Joey now.',
      'Wyatt remains an owner but no longer takes actions; do not ask Wyatt.',
      '("reply or ❌ to stop it"); the owner\'s ✅ is never required and still works as',
      "no piece waits for the owner's ✅, and his reply or ❌ on the heads-up stops one",
      'Facebook GROUP comments are posted by Quen, not by a person who presses Post.',
      'The claude.ai/code/routines fleet has had 0 enabled triggers since 2026-09-06.',
      '(narrowed 2026-09-12, Tree Overhaul T1, Codex review PR #4140)',
    ].join('\n');
    expect(retiredTerms('CLAUDE.md', fine)).toEqual([]);
  });

  it('skips a rule in the files it names', () => {
    const line = 'When you are delegated implementation work (`/codex:rescue`), follow the';
    expect(retiredTerms('AGENTS.md', line)).toEqual([]);
    expect(retiredTerms('CLAUDE.md', line)).toHaveLength(1);
  });

  it('gives every rule a record, a meaning, and every run-time path a reason', () => {
    for (const rule of RETIRED_TERMS) expect(rule.record && rule.means, rule.id).toBeTruthy();
    for (const p of RUNTIME_PATHS) expect(p.why, p.path).toBeTruthy();
  });
});

describe('prompt files', () => {
  it('follows a workflow to its prompt, and that prompt to the lane file and lane folder it names', () => {
    expect(livePrompts(root)).toEqual([
      'docs/agents/runner-prompts/live.md',
      'docs/agents/runner-prompts/vault-lanes/1-lane.md',
      'docs/agents/runner-prompts/vault-lanes/2-lane.md',
    ]);
    expect(instructionFiles(root)).not.toContain('docs/agents/runner-prompts/retired.md');
  });

  it('names a prompt_file that does not exist, and not an input declaration or a comment', () => {
    expect(missingPrompts(root)).toEqual([
      {
        check: 'prompt',
        file: '.github/workflows/routine-b.yml',
        line: 0,
        detail: 'prompt_file `docs/agents/runner-prompts/missing.md` does not exist',
      },
    ]);
  });

  it('checks a live prompt for dead paths and leaves a retired prompt unread', () => {
    const found = checkDocDrift(root);
    expect(found.filter((f) => f.check === 'path').map((f) => `${f.file}: ${f.detail}`)).toEqual([
      'docs/agents/runner-prompts/live.md: `scripts/gone.mjs` does not exist',
    ]);
  });
});

describe('automationIndex', () => {
  const text =
    'Rows: `plan-recheck-marjorie.yml`, [`watchdog.yml`](../x), and the `tidewatch` collector.';

  it('asks for a row when a workflow is neither described nor in the baseline', () => {
    const found = automationIndex(['watchdog', 'brand-new'], text, []);
    expect(found.map((f) => f.detail)).toEqual([
      'workflow `brand-new.yml` has no row: add one in the PR that adds the workflow',
    ]);
  });

  it('does not take a longer name for a shorter one', () => {
    expect(automationIndex(['plan-recheck'], text, [])).toHaveLength(1);
    expect(
      automationIndex(['plan-recheck', 'plan-recheck-marjorie'], text, ['plan-recheck']),
    ).toEqual([]);
  });

  it('makes the baseline shrink: a described or deleted name must leave it', () => {
    const found = automationIndex(['watchdog'], text, ['watchdog', 'deleted-workflow']);
    expect(found.map((f) => f.detail)).toEqual([
      '`watchdog` is described in docs/AUTOMATION.md now: remove it from AUTOMATION_UNDESCRIBED',
      'AUTOMATION_UNDESCRIBED names `deleted-workflow`, which is not a workflow: remove it',
    ]);
  });

  it('holds the baseline at its 2026-12-23 size or below', () => {
    expect(AUTOMATION_UNDESCRIBED.length).toBeLessThanOrEqual(64);
    expect(new Set(AUTOMATION_UNDESCRIBED).size).toBe(AUTOMATION_UNDESCRIBED.length);
  });
});

describe('deadScripts', () => {
  it('names an npm script no package.json has, across the root and the workspaces', () => {
    put('package.json', '{"scripts":{"lint":"eslint .","check:x":"node x"}}');
    put('apps/web/package.json', '{"scripts":{"dev":"next dev"}}');
    put('packages/core/package.json', '{}');
    const known = knownScripts(root);
    const text =
      'Run `npm run lint`, `npm run check:x.` then `npm run dev --workspace @swift2/web`.\nNever `npm run check:gone` or `npm run <name>`.';
    expect(deadScripts('CLAUDE.md', text, known)).toEqual([
      {
        check: 'script',
        file: 'CLAUDE.md',
        line: 2,
        detail: '`npm run check:gone` is not a script in any package.json',
      },
    ]);
  });
});

describe('backupCopies', () => {
  it('names a .bak copy at the root and under .claude', () => {
    put('CLAUDE.md.bak-20260823');
    put('.claude/agents/scout.md.bak');
    put('.claude/agents/scout.md');
    expect(
      backupCopies(root)
        .map((f) => f.file)
        .sort(),
    ).toEqual(['.claude/agents/scout.md.bak', 'CLAUDE.md.bak-20260823']);
  });
});

describe('this repo', () => {
  it('has every top-level folder the path check knows', () => {
    const repo = fileURLToPath(new URL('..', import.meta.url));
    expect(TOP_DIRS.filter((d) => !existsSync(join(repo, d)))).toEqual([]);
  });

  it('reads the files every session is told to read, and the live prompts', () => {
    const files = instructionFiles();
    for (const f of [
      'CLAUDE.md',
      'MAP.md',
      'docs/cto-role.md',
      'docs/agents/runner-prompts/tree-daily-draft.md',
    ]) {
      expect(files).toContain(f);
    }
  });

  it('has no drift', () => {
    expect(checkDocDrift().map((f) => `${f.check} ${f.file}:${f.line} ${f.detail}`)).toEqual([]);
  });
});
