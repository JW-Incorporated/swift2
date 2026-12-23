// The repository's workflows pass check-workflow-security.mjs, and each rule catches the hole it is for.
// Every "catches" case is a cut-down copy of something that existed here or is the textbook form of the mistake.
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ALLOW_UNPINNED, FORK_GATED_ELSEWHERE, SAME_REPO_TEST, actionFindings, mayRunOnPrTarget, repoFindings, workflowFindings } from './check-workflow-security.mjs';

const findings = (file: string, yaml: string): string[] => workflowFindings(file, parse(yaml));
const rules = (file: string, yaml: string) => findings(file, yaml).map((f) => f.split(':')[0]);

describe('this repository', () => {
  it('has no finding, and no allowlist entry that names nothing', () => {
    expect(repoFindings()).toEqual([]);
  });

  it('every exception says why', () => {
    for (const why of [...Object.values(ALLOW_UNPINNED), ...Object.values(FORK_GATED_ELSEWHERE)]) expect(String(why).length).toBeGreaterThan(40);
  });
});

describe('permissions', () => {
  it('a workflow with no permissions block, or write-all, is a finding', () => {
    expect(rules('x.yml', 'on: schedule\njobs:\n  a:\n    steps:\n      - run: echo hi\n')).toEqual(['permissions']);
    expect(rules('x.yml', 'on: schedule\npermissions: write-all\njobs: {}\n')).toEqual(['permissions']);
    expect(rules('x.yml', 'on: schedule\npermissions: {}\njobs: {}\n')).toEqual([]);
  });
});

describe('pin', () => {
  const wf = (uses: string) => `on: schedule\npermissions: {}\njobs:\n  a:\n    steps:\n      - uses: ${uses}\n`;
  it('a third-party action on a tag is a finding; a commit, a local action and GitHub\'s own are not', () => {
    expect(rules('x.yml', wf('peter-evans/create-pull-request@v8'))).toEqual(['pin']);
    expect(rules('x.yml', wf('dorny/paths-filter@main'))).toEqual(['pin']);
    expect(rules('x.yml', wf('dorny/paths-filter@ceb8a2b'))).toEqual(['pin']); // a short SHA can be a branch name
    expect(rules('x.yml', wf('dorny/paths-filter@ceb8a2b8f2d89434be7ff52d3de7ec3738c5cc9d # v4.0.3'))).toEqual([]);
    expect(rules('x.yml', wf('actions/checkout@v7'))).toEqual([]);
    expect(rules('x.yml', wf('github/codeql-action/init@v4'))).toEqual([]);
    expect(rules('x.yml', wf('./.github/actions/setup-repo'))).toEqual([]);
  });

  it('covers a reusable workflow called from another repository, and a composite action\'s steps', () => {
    expect(rules('x.yml', 'on: schedule\npermissions: {}\njobs:\n  a:\n    uses: someone/else/.github/workflows/w.yml@v1\n')).toEqual(['pin']);
    expect(actionFindings('.github/actions/x', parse('runs:\n  using: composite\n  steps:\n    - uses: someone/thing@v2\n'))).toHaveLength(1);
  });
});

describe('injection', () => {
  const wf = (expr: string) => `on: pull_request\npermissions: {}\njobs:\n  a:\n    steps:\n      - run: echo "\${{ ${expr} }}"\n`;
  it('attacker-written text pasted into a run script is a finding', () => {
    for (const expr of [
      'github.event.pull_request.title',
      'github.event.pull_request.body',
      'github.event.pull_request.head.ref',
      'github.head_ref',
      'github.event.issue.title',
      'github.event.comment.body',
      'github.event.head_commit.message',
      'github.event.workflow_run.head_branch',
    ]) {
      expect(rules('x.yml', wf(expr)), expr).toEqual(['injection']);
    }
  });

  it('a number, a SHA, a secret or a step output is not', () => {
    for (const expr of ['github.event.pull_request.number', 'github.event.pull_request.head.sha', 'secrets.X != \'\'', 'steps.a.outputs.b', 'github.repository']) {
      expect(rules('x.yml', wf(expr)), expr).toEqual([]);
    }
  });

  it('the same text through env is fine', () => {
    expect(rules('x.yml', 'on: pull_request\npermissions: {}\njobs:\n  a:\n    steps:\n      - env:\n          T: ${{ github.event.pull_request.title }}\n        run: echo "$T"\n')).toEqual([]);
  });
});

describe('trigger', () => {
  it('a new workflow on an outsider-fireable trigger is a finding until it is listed', () => {
    for (const trigger of ['pull_request_target', 'workflow_run', 'issue_comment', 'issues']) {
      expect(rules('brand-new.yml', `on:\n  ${trigger}:\n    types: [x]\npermissions: {}\njobs: {}\n`), trigger).toEqual(['trigger']);
    }
    expect(rules('unowned-sweep.yml', 'on:\n  issues:\n    types: [opened]\npermissions: {}\njobs: {}\n')).toEqual([]);
    expect(rules('brand-new.yml', 'on:\n  pull_request:\n  schedule:\n    - cron: "1 1 * * *"\npermissions: {}\njobs: {}\n')).toEqual([]);
  });
});

describe('head-checkout', () => {
  const prt = (step: string) => `on:\n  pull_request_target:\npermissions: {}\njobs:\n  a:\n    if: ${SAME_REPO_TEST}\n    steps:\n${step}`;
  it('checking out or fetching the PR head under pull_request_target is a finding', () => {
    expect(rules('auto-merge-content.yml', prt('      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n'))).toEqual(['head-checkout']);
    expect(rules('auto-merge-content.yml', prt('      - uses: ./.github/actions/setup-repo\n        with:\n          ref: refs/pull/${{ github.event.number }}/merge\n'))).toEqual(['head-checkout']);
    expect(rules('auto-merge-content.yml', prt('      - run: gh pr checkout "$PR"\n'))).toEqual(['head-checkout']);
    expect(rules('auto-merge-content.yml', prt('      - run: git fetch origin "refs/pull/$PR/head"\n'))).toEqual(['head-checkout']);
  });

  it('the base ref is fine, and so is a plain pull_request workflow checking out its own head', () => {
    expect(rules('auto-merge-content.yml', prt('      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.base.ref }}\n'))).toEqual([]);
    expect(rules('x.yml', 'on: pull_request\npermissions: {}\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}\n')).toEqual([]);
  });
});

describe('fork-gate', () => {
  // social-approval-notify.yml's notify-new job as it was before 2026-12-23: a secret, a write token, any fork.
  const notify = (jobIf: string) => `on:\n  pull_request_target:\n  schedule:\n    - cron: "7 18 * * *"\npermissions:\n  pull-requests: write\njobs:\n  notify-new:\n    if: ${jobIf}\n    steps:\n      - env:\n          HOOK: \${{ secrets.DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL }}\n        run: node x.mjs\n`;

  it('catches the job that sent a fork\'s draft to the approval channel', () => {
    expect(rules('social-approval-notify.yml', notify("github.event_name == 'pull_request_target'"))).toEqual(['fork-gate']);
    expect(rules('social-approval-notify.yml', notify(`github.event_name == 'pull_request_target' && ${SAME_REPO_TEST}`))).toEqual([]);
  });

  it('a write token alone is enough, and so is a job with no if at all', () => {
    const wf = 'on:\n  pull_request_target:\npermissions:\n  contents: read\njobs:\n  a:\n    permissions:\n      pull-requests: write\n    steps:\n      - run: gh pr edit\n';
    expect(rules('auto-merge-content.yml', wf)).toEqual(['fork-gate']);
  });

  it('a read-only job with no secret needs no gate, GITHUB_TOKEN is not a secret here, and a job for other events is skipped', () => {
    expect(rules('auto-merge-content.yml', 'on:\n  pull_request_target:\npermissions:\n  contents: read\njobs:\n  a:\n    steps:\n      - env:\n          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n        run: gh api x\n')).toEqual([]);
    expect(rules('social-approval-notify.yml', notify("github.event_name == 'schedule' || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main')"))).toEqual([]);
  });

  it('knows which `if:` can still let a pull_request_target run through', () => {
    expect(mayRunOnPrTarget(undefined)).toBe(true);
    expect(mayRunOnPrTarget("needs.resolve.outputs.ok == 'true'")).toBe(true);
    expect(mayRunOnPrTarget("github.event_name != 'schedule'")).toBe(true);
    expect(mayRunOnPrTarget("github.event_name == 'schedule' || github.event_name == 'pull_request_target'")).toBe(true);
    expect(mayRunOnPrTarget("github.event_name == 'workflow_dispatch' && inputs.x != ''")).toBe(false);
  });
});
