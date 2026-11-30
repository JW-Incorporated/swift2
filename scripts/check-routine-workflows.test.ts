import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  cronsInHeader,
  checkRoutineWorkflows,
  dispatchTokenInputs,
  extractAllowedTools,
  extractPromptFile,
  extractCron,
  extractHeaderComment,
  extractName,
  extractPermission,
  listRoutineWorkflowFiles,
  runsPerWeek,
  taskJustification,
} from './check-routine-workflows.mjs';

describe('listRoutineWorkflowFiles', () => {
  it('picks routine-*.yml files and excludes the template', () => {
    expect(
      listRoutineWorkflowFiles([
        'routine-template.yml',
        'routine-karen-nightly.yml',
        'ci.yml',
        'routine-vault-run.yml',
      ]),
    ).toEqual(['routine-karen-nightly.yml', 'routine-vault-run.yml']);
  });
});

describe('extractors', () => {
  const sample = `# header line 1
# mentions cron 17 11 * * 0 for context
name: routine-example

on:
  schedule:
    - cron: "17 11 * * 0"
  workflow_dispatch:

jobs:
  run:
    uses: ./.github/workflows/routine-template.yml
    with:
      allowed_tools: "Bash,Read,Task"
`;

  it('extractName finds the top-level name', () => {
    expect(extractName(sample)).toBe('routine-example');
  });

  it('extractCron finds the schedule cron string', () => {
    expect(extractCron(sample)).toBe('17 11 * * 0');
  });

  it('extractAllowedTools splits the comma list', () => {
    expect(extractAllowedTools(sample)).toEqual(['Bash', 'Read', 'Task']);
  });

  it('extractAllowedTools returns [] when the input is absent', () => {
    expect(extractAllowedTools('name: x\n')).toEqual([]);
  });

  it('extractPermission reads only the top-level permissions block', () => {
    expect(extractPermission('permissions:\n  issues: write # tracker\njobs:\n  x:\n    permissions:\n      issues: read\n', 'issues')).toBe('write');
    expect(extractPermission('name: x\n', 'issues')).toBe('none');
  });

  it('extractHeaderComment stops at the first non-comment line', () => {
    expect(extractHeaderComment(sample)).toBe(
      '# header line 1\n# mentions cron 17 11 * * 0 for context',
    );
  });

  it('cronsInHeader pulls every cron-shaped substring out of the header', () => {
    const header = extractHeaderComment(sample);
    expect(cronsInHeader(header)).toEqual(['17 11 * * 0']);
  });
});

describe('taskJustification', () => {
  it('finds a justifying comment near a Task mention', () => {
    const text = '# Task is in allowed_tools deliberately — invariant #4 allows it.\n';
    expect(taskJustification(text)).not.toBeNull();
  });

  it('returns null when Task appears with no justification language', () => {
    expect(taskJustification('allowed_tools: "Bash,Task"\n')).toBeNull();
  });
});

describe('runsPerWeek', () => {
  it('daily single-fire cadence is 7/week', () => {
    expect(runsPerWeek('7 16 * * *')).toBe(7);
  });
  it('weekly (single dow) cadence is 1/week', () => {
    expect(runsPerWeek('17 11 * * 0')).toBe(1);
  });
  it('multi-dow cadence multiplies by the day count', () => {
    expect(runsPerWeek('20 18 * * 2,5')).toBe(2);
  });
  it('multi-hour-per-day cadence multiplies runs/day', () => {
    expect(runsPerWeek('23 1,13 * * *')).toBe(14);
  });
  it('returns null for cadences this checker does not model (step/range/dom)', () => {
    expect(runsPerWeek('*/15 * * * *')).toBeNull();
    expect(runsPerWeek('0 9 15 * *')).toBeNull();
  });
  it('returns null for malformed input', () => {
    expect(runsPerWeek('not a cron')).toBeNull();
    expect(runsPerWeek('')).toBeNull();
  });
});

describe('checkRoutineWorkflows — the whole gate as a pure function', () => {
  const good = (name: string, cron: string, tools = 'Bash,Read') => `# ${name}, cron ${cron}\nname: ${name}\non:\n  schedule:\n    - cron: "${cron}"\npermissions:\n  issues: write\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      allowed_tools: "${tools}"\n`;

  it('passes a well-formed fleet and reports a cadence sum', () => {
    const files = {
      '.github/workflows/routine-a.yml': good('routine-a', '0 12 * * *'),
      '.github/workflows/routine-b.yml': good('routine-b', '0 9 * * 0'),
    };
    const { problems, report } = checkRoutineWorkflows(files);
    expect(problems).toEqual([]);
    expect(report.some((l: string) => l.includes('Fleet total: 8'))).toBe(true);
  });

  it('flags a Task grant with no justification', () => {
    const files = {
      '.github/workflows/routine-a.yml': good('routine-a', '0 12 * * *', 'Bash,Task'),
    };
    const { problems } = checkRoutineWorkflows(files);
    expect(problems.some((p: string) => p.includes('Task'))).toBe(true);
  });

  it('flags a caller that grants less than the template requires', () => {
    const { problems } = checkRoutineWorkflows({
      '.github/workflows/routine-a.yml': good('routine-a', '0 12 * * *').replace('issues: write', 'issues: read'),
    });
    expect(problems).toContain(
      '.github/workflows/routine-a.yml: caller grants `issues: read`, but routine-template.yml requires `issues: write`.',
    );
  });

  it('allows a Task grant with a justifying comment', () => {
    const text =
      '# Task is in allowed_tools deliberately -- invariant #4 justifies it here.\nname: routine-a\non:\n  schedule:\n    - cron: "0 12 * * *"\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      allowed_tools: "Bash,Task"\n';
    const { problems } = checkRoutineWorkflows({
      '.github/workflows/routine-a.yml': text,
    });
    expect(problems.some((p: string) => p.includes('Task'))).toBe(false);
  });

  it('flags a header comment cron that disagrees with the real schedule', () => {
    const text =
      '# routine-a, cron 0 11 * * * (stale note)\nname: routine-a\non:\n  schedule:\n    - cron: "0 12 * * *"\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      allowed_tools: "Bash"\n';
    const { problems } = checkRoutineWorkflows({
      '.github/workflows/routine-a.yml': text,
    });
    expect(problems.some((p: string) => p.includes('header comment quotes cron'))).toBe(true);
  });

  it('flags a file missing a name or schedule', () => {
    const text = 'on:\n  workflow_dispatch:\njobs:\n  run:\n    uses: ./x.yml\n';
    const { problems } = checkRoutineWorkflows({
      '.github/workflows/routine-a.yml': text,
    });
    expect(problems.some((p: string) => p.includes('no top-level `name:`'))).toBe(true);
    expect(problems.some((p: string) => p.includes('no `on.schedule.cron`'))).toBe(true);
  });

  it('accepts a workflow_dispatch-only routine whose header says dispatch-only', () => {
    const text = '# routine-chat — dispatch-only: fired once per message by bot-chat-poll.yml\nname: routine-chat\non:\n  workflow_dispatch:\n    inputs:\n      message_id:\n        type: string\npermissions:\n  issues: write\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      allowed_tools: "Bash"\n';
    const { problems, report } = checkRoutineWorkflows({ '.github/workflows/routine-chat.yml': text });
    expect(problems).toEqual([]);
    expect(report.some((l: string) => l.includes('dispatch-only → 0'))).toBe(true);
    expect(report.some((l: string) => l.includes('not modeled'))).toBe(false);
  });

  it('still flags a schedule-less routine that does not declare itself dispatch-only', () => {
    const text = '# routine-chat, fired by hand\nname: routine-chat\non:\n  workflow_dispatch:\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n';
    const { problems } = checkRoutineWorkflows({ '.github/workflows/routine-chat.yml': text });
    expect(problems.some((p: string) => p.includes('no `on.schedule.cron`'))).toBe(true);
  });
});

describe('allowed_tools entries must be space-free (the template passes them unquoted to claude_args)', () => {
  const withTools = (tools: string) =>
    `# routine-a, cron 0 12 * * *\nname: routine-a\non:\n  schedule:\n    - cron: "0 12 * * *"\npermissions:\n  issues: write\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      allowed_tools: "${tools}"\n`;

  it('flags a scoped rule with a space, naming the file and the entry', () => {
    const { problems } = checkRoutineWorkflows({ '.github/workflows/routine-a.yml': withTools('Bash(gh issue comment:*),Read') });
    expect(problems.some((p: string) => p.includes('routine-a.yml') && p.includes('Bash(gh issue comment:*)') && p.includes('contains a space'))).toBe(true);
  });

  it('passes the space-free scoped form and bare tool names', () => {
    expect(checkRoutineWorkflows({ '.github/workflows/routine-a.yml': withTools('Bash(gh:*),Bash(node:*),Read,Write') }).problems).toEqual([]);
    expect(checkRoutineWorkflows({ '.github/workflows/routine-a.yml': withTools('Bash,Read') }).problems).toEqual([]);
  });
});

describe("the Tree ask-response routine can run the repo's test runner (#6901)", () => {
  it('allowlists npm and npx in a space-free scoped form', () => {
    const text = readFileSync('.github/workflows/routine-tree-ask-response.yml', 'utf8');
    const tools = extractAllowedTools(text);
    // The routine must be able to verify a change before it opens a PR: without these
    // rules `npm test` / `npx vitest` are denied and a format regression in a parsed
    // file (social/lessons.md) reaches main unseen.
    expect(tools).toContain('Bash(npm:*)');
    expect(tools).toContain('Bash(npx:*)');
    expect(tools.some((t: string) => t.includes(' '))).toBe(false);
  });
});

describe('a prompt that dispatches a workflow needs a dispatch-capable token (#7226)', () => {
  const caller = (extra = '') =>
    `# routine-a, cron 0 12 * * *\nname: routine-a\non:\n  schedule:\n    - cron: "0 12 * * *"\npermissions:\n  issues: write\njobs:\n  run:\n    uses: ./.github/workflows/routine-template.yml\n    with:\n      prompt_file: docs/agents/runner-prompts/a.md\n      allowed_tools: "Bash,Read"\n${extra}`;
  const files = (extra = '') => ({ '.github/workflows/routine-a.yml': caller(extra) });
  const dispatching = { 'docs/agents/runner-prompts/a.md': 'Start the desk: `node scripts/ops/dispatch-workflow.mjs routine-austin-build.yml`.\n' };
  const pair = '      checkout_token_secret: SOCIAL_POSTER_PAT\n      expose_dispatch_token: true\n';

  it('extractPromptFile reads the input', () => {
    expect(extractPromptFile(caller())).toBe('docs/agents/runner-prompts/a.md');
    expect(extractPromptFile('name: x\n')).toBeNull();
  });

  it('dispatchTokenInputs reports each half of the pair', () => {
    expect(dispatchTokenInputs(caller())).toEqual({ exposed: false, pat: false });
    expect(dispatchTokenInputs(caller(pair))).toEqual({ exposed: true, pat: true });
  });

  it('flags a dispatching prompt whose caller exposes no token at all', () => {
    const { problems } = checkRoutineWorkflows(files(), dispatching);
    expect(problems.some((p: string) => p.includes('expose_dispatch_token: true') && p.includes('checkout_token_secret: SOCIAL_POSTER_PAT'))).toBe(true);
  });

  it('flags the half-applied fix: the flag without the PAT is a silent no-op', () => {
    const { problems } = checkRoutineWorkflows(files('      expose_dispatch_token: true\n'), dispatching);
    expect(problems.some((p: string) => p.includes('checkout_token_secret: SOCIAL_POSTER_PAT'))).toBe(true);
    expect(problems.some((p: string) => p.includes('`expose_dispatch_token: true`'))).toBe(false);
  });

  it('flags a bare `gh workflow run` in the prompt too', () => {
    const { problems } = checkRoutineWorkflows(files(), {
      'docs/agents/runner-prompts/a.md': 'Run `gh workflow run routine-austin-build.yml --ref main`.\n',
    });
    expect(problems.some((p: string) => p.includes('start another workflow'))).toBe(true);
  });

  it('passes the full pair, and ignores a prompt that never dispatches', () => {
    expect(checkRoutineWorkflows(files(pair), dispatching).problems).toEqual([]);
    expect(checkRoutineWorkflows(files(), { 'docs/agents/runner-prompts/a.md': 'Write the brief.\n' }).problems).toEqual([]);
  });

  it('skips invariant 5 when no prompt text was supplied', () => {
    expect(checkRoutineWorkflows(files()).problems).toEqual([]);
  });

  it('the weekly review and the daily brief carry the pair (the two #7226 regressions)', () => {
    for (const f of ['.github/workflows/routine-marjorie-weekly-review.yml', '.github/workflows/routine-marjorie-brief.yml']) {
      expect(dispatchTokenInputs(readFileSync(f, 'utf8'))).toEqual({ exposed: true, pat: true });
    }
  });
});
