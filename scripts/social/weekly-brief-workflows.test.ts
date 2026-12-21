// MEDIUM (Codex round 3): two consecutive review rounds found HIGH bugs in
// routine-tree-weekly-plan.yml/tree-mail.yml with nothing but human
// re-reading as the regression gate. These assertions parse the raw YAML
// text (no YAML-parser dependency -- `js-yaml` is only a transitive
// dependency of this repo, never a declared one, matching the existing
// convention in scripts/merch-engine/*-workflow.test.ts of asserting
// against workflow files as plain text) so a future edit that reintroduces
// any of these three specific vulnerability classes fails CI instead of
// waiting for a fourth review round to catch it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WORKFLOWS = ['.github/workflows/routine-tree-weekly-plan.yml', '.github/workflows/tree-mail.yml'];

function readWorkflow(path: string): string {
  return readFileSync(resolve(path), 'utf8');
}

function countOccurrences(text: string, re: RegExp): number {
  return (text.match(re) ?? []).length;
}

/** Every `run:` step's own content -- single-line (`run: cmd`), literal
 * block (`run: |`), and folded block (`run: >`) alike -- keyed off
 * indentation the same way YAML itself does, never a fixed line count.
 * Normalizes CRLF/LF first: tree-mail.yml is CRLF, routine-tree-weekly-
 * plan.yml is LF, and a bare `$` anchor per line silently stops matching
 * on a CRLF file otherwise (a real trap hit while writing this test --
 * `.` never matches `\r`, so `(.*)$` fails on a line ending `...|\r`). */
function extractRunBlocks(text: string): string[] {
  const lines = text.split(/\r\n|\n/);
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    // 6+ spaces: a step's own `run:` key, never the 2-space `jobs.run:` job name.
    const m = lines[i].match(/^( {6,})run:(.*)$/);
    if (!m) continue;
    const indent = m[1].length;
    const inline = m[2].trim();
    if (inline && !inline.startsWith('|') && !inline.startsWith('>')) {
      blocks.push(inline); // single-line `run: some command`
      continue;
    }
    const content: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (line.trim() === '') {
        content.push(line);
        continue;
      }
      const lineIndent = line.match(/^( *)/)?.[1].length ?? 0;
      if (lineIndent <= indent) break;
      content.push(line);
    }
    blocks.push(content.join('\n'));
  }
  return blocks;
}

describe('HIGH-1 (Codex rounds 1-3): every secret-holding checkout is pinned to main', () => {
  it.each(WORKFLOWS)('%s: every actions/checkout step is followed by an explicit ref: main', (path) => {
    const workflow = readWorkflow(path);
    const totalCheckouts = countOccurrences(workflow, /uses:\s*actions\/checkout@v\d+/g);
    const pinnedCheckouts = countOccurrences(workflow, /uses:\s*actions\/checkout@v\d+\s*\n\s*with:\s*\n\s*ref:\s*main\b/g);
    expect(totalCheckouts).toBeGreaterThan(0); // sanity: this file actually has checkouts to check
    expect(pinnedCheckouts).toBe(totalCheckouts);
  });
});

describe('HIGH-1, third finding (Codex round 3): the privileged jobs are also gated by a branch-locked environment', () => {
  it('routine-tree-weekly-plan.yml: send-brief declares environment: social-brief', () => {
    const workflow = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml');
    const sendBriefJob = workflow.split(/^ {2}send-brief:/m)[1];
    expect(sendBriefJob).toBeDefined();
    expect(sendBriefJob).toMatch(/^\s*environment:\s*social-brief\s*$/m);
  });

  it('tree-mail.yml: both tree-pr-mail and founder-task-digest declare environment: tree-mail', () => {
    const workflow = readWorkflow('.github/workflows/tree-mail.yml');
    for (const jobName of ['tree-pr-mail', 'founder-task-digest']) {
      const nextJobBoundary = new RegExp(`^ {2}(?!${jobName}:)[a-zA-Z0-9_-]+:`, 'm');
      const afterJob = workflow.split(new RegExp(`^ {2}${jobName}:`, 'm'))[1];
      expect(afterJob, `job ${jobName} not found`).toBeDefined();
      const jobBlock = afterJob.split(nextJobBoundary)[0];
      expect(jobBlock).toMatch(/^\s*environment:\s*tree-mail\s*$/m);
    }
  });
});

describe('HIGH (output-injection, Codex round 2): no run: block ever interpolates ${{ }} directly', () => {
  it.each(WORKFLOWS)('%s: zero run: blocks contain ${{ -- every dynamic value goes through env:', (path) => {
    const workflow = readWorkflow(path);
    const runBlocks = extractRunBlocks(workflow);
    expect(runBlocks.length).toBeGreaterThan(0); // sanity: this file actually has run: steps to check
    const offenders = runBlocks.filter((block) => block.includes('${{'));
    expect(offenders).toEqual([]);
  });

  it('the $GITHUB_OUTPUT heredoc delimiter is generated fresh per run, never a hardcoded literal', () => {
    const workflow = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml');
    // The specific line that broke this: `echo 'body<<PR_BODY_EOF'` (a
    // fixed string an attacker-controlled PR body can contain verbatim).
    // A random per-run suffix is what makes the delimiter unguessable.
    expect(workflow).toMatch(/BODY_DELIM=.*openssl rand -hex/);
    expect(workflow).not.toMatch(/<<PR_BODY_EOF['"\s]/); // the old fixed literal must never come back verbatim
  });
});

describe('LOW (Codex round 3): the permalink line always resolves to the LAST occurrence, not the first', () => {
  it('routine-tree-weekly-plan.yml uses tail -1, never head -1, for the Discord brief: line', () => {
    const workflow = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml');
    expect(workflow).toMatch(/Discord brief:[\s\S]*?\|\s*tail -1/);
    expect(workflow).not.toMatch(/Discord brief:[\s\S]*?\|\s*head -1/);
  });

  // The tree-mail.yml counterpart to this test (a "takes the last regex
  // match" guard on the "Build payload from the plan PR" step) was removed
  // along with that step (Marjorie Overhaul C3, docs/specs/marjorie-overhaul/
  // c3-email-retired.md): the weekly-plan email is deleted outright, not
  // re-routed, so there is no more permalink-substitution logic in this file
  // to regress.
});

describe('#4169: SOCIAL_FREEZE reaches every weekly-brief.mjs step', () => {
  it('routine-tree-weekly-plan.yml passes vars.SOCIAL_FREEZE to both brief steps', () => {
    const workflow = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml');
    expect(countOccurrences(workflow, /SOCIAL_FREEZE: \$\{\{ vars\.SOCIAL_FREEZE \}\}/g)).toBe(
      countOccurrences(workflow, /node scripts\/social\/weekly-brief\.mjs/g),
    );
  });
});

describe('the block on reels, swipe posts and stories', () => {
  it('the brief gets the switches and a token, and the final records of the ledger first', () => {
    const job = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml').split(/^ {2}send-brief:/m)[1];
    const send = job.split('- name: Send the weekly brief to #longlive-tree')[1].split('- name:')[0];
    for (const name of ['VIDEO', 'CAROUSEL', 'STORIES']) expect(send).toContain(`SOCIAL_${name}_ENABLED: \${{ vars.SOCIAL_${name}_ENABLED }}`);
    expect(send).toContain('GH_TOKEN:');
    expect(job.indexOf('FETCH_HEAD social/posted social/failed')).toBeGreaterThan(-1);
    expect(job.indexOf('FETCH_HEAD social/posted social/failed')).toBeLessThan(job.indexOf('- name: Send the weekly brief'));
  });
});

describe('#6328: the event-status sensor runs where it can actually run', () => {
  // The bug: step 0.6 of the prompt told the agent to run event-status.mjs
  // itself, which it never could — the sensor imports @swift2/core and .ts
  // source (so it needs node_modules + tsx) and the agent job
  // (routine-template.yml) never installs, so it died with
  // ERR_MODULE_NOT_FOUND and the planner was blind to a live event. The
  // sensor now runs in a `prepare` job via prepare-draft-inputs.mjs (whose
  // runEventStatusCli owns the tsx invocation), handed over as an artifact.
  const workflow = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml');

  it('has a prepare job that installs the workspace before pre-computing the inputs', () => {
    expect(workflow).toMatch(/^ {2}prepare:$/m);
    const prepare = workflow.split(/^ {2}prepare:$/m)[1].split(/^ {2}run:\n/m)[0];
    const installAt = prepare.indexOf('npm ci --silent');
    const precomputeAt = prepare.indexOf('node scripts/social/prepare-draft-inputs.mjs');
    expect(installAt).toBeGreaterThan(-1);
    expect(precomputeAt).toBeGreaterThan(installAt);
  });

  it('hands the pre-compute to the agent as a pre-run artifact', () => {
    expect(workflow).toMatch(/^ {2}run:\n {4}needs: prepare$/m);
    expect(workflow).toMatch(/pre_run_artifact: tree-weekly-plan-inputs/);
    expect(workflow).toMatch(/name: tree-weekly-plan-inputs\n\s+path: \.scratch\/tree-inputs\.json/);
  });

  it('degrades a failed pre-compute to an error stub instead of failing the run', () => {
    expect(workflow).toMatch(/prepare-draft-inputs\.mjs --out \.scratch\/tree-inputs\.json \|\| true/);
    expect(workflow).toMatch(/"error":"prepare-draft-inputs\.mjs failed/);
  });

  it('the prompt reads the artifact and never re-runs the sensor itself', () => {
    const prompt = readWorkflow('docs/agents/runner-prompts/tree-weekly-plan.md');
    expect(prompt).toMatch(/Read `events\.status` in `\.scratch\/tree-inputs\.json`/);
    expect(prompt).not.toMatch(/Run `node scripts\/social\/event-status\.mjs`/);
  });
});

describe('#7792: send-brief finds the plan PR even after auto-merge landed it', () => {
  // The bug: the agent job arms auto-merge on the plan PR, so the PR is
  // routinely merged before send-brief even starts (7789 merged at 07:31Z,
  // send-brief started 07:32Z). `--state open` found nothing and the step
  // exited 1, so no brief went out. The head-branch and 1h freshness checks
  // are the real guards here, so widening the state is safe.
  const findStep = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml')
    .split('- name: Find the plan PR this run just opened or amended')[1]
    .split(/^ {6}- (?:name|uses):/m)[0];

  it('the fallback lookup searches --state all, never --state open', () => {
    expect(findStep).toMatch(/gh pr list[^\n]*--state all/);
    expect(findStep).not.toMatch(/gh pr list[^\n]*--state open/);
  });

  it('still refuses a head branch outside tree/plan/', () => {
    expect(findStep).toMatch(/tree\/plan\/\*\) ;;/);
    expect(findStep).toMatch(/is not tree\/plan\/\* -- refusing/);
  });

  it('still refuses a PR last updated over 1h ago', () => {
    expect(findStep).toMatch(/AGE_SECONDS=\$\(\(NOW_EPOCH - UPDATED_EPOCH\)\)/);
    expect(findStep).toMatch(/\[ "\$AGE_SECONDS" -gt 3600 \]/);
  });
});

describe('#7977: the agent job accepts a bot-started dispatch', () => {
  // The bug: run 50866172062 died in 1.7s with "Workflow initiated by
  // non-human actor: github-actions (type: Bot). Add bot to allowed_bots
  // list." The `run` job called routine-template.yml with no `allowed_bots`,
  // so every bot dispatch of this workflow -- social-event-status.yml and
  // social-approval-poll.mjs (mode=replan) and the home clock (mode=plan),
  // all on a GITHUB_TOKEN -- was refused before the session started, and
  // nothing else writes social/calendar.md.
  const runJob = readWorkflow('.github/workflows/routine-tree-weekly-plan.yml')
    .split(/^ {2}run:$/m)[1]
    .split(/^ {2}[a-z-]+:$/m)[0];

  it('passes allowed_bots: github-actions to routine-template.yml', () => {
    expect(runJob).toContain('uses: ./.github/workflows/routine-template.yml');
    expect(runJob).toContain('allowed_bots: github-actions');
  });
});
