import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const template = readFileSync('.github/workflows/routine-template.yml', 'utf8').replace(/\r\n/g, '\n');
const brief = readFileSync('.github/workflows/routine-marjorie-brief.yml', 'utf8').replace(/\r\n/g, '\n');
const numericAdapter = "max_budget_usd: ${{ fromJSON(format('{0}', github.event_name == 'workflow_dispatch' && inputs.max_budget_usd || 0)) }}";

describe('optional routine budget control', () => {
  it('defaults the typed reusable input to zero and appends only a positive numeric cap', () => {
    expect(template).toMatch(/max_budget_usd:\n[\s\S]*?type: number\n\s+default: 0/);
    expect(template).toContain("${{ inputs.max_budget_usd > 0 && format(' --max-budget-usd {0}', inputs.max_budget_usd) || '' }}");
    expect(template.match(/--max-budget-usd/g)).toHaveLength(1);
  });

  it('exposes the cap only to manual briefs while schedule and clock keep zero', () => {
    expect(brief).toMatch(/workflow_dispatch:\n\s+inputs:\n\s+max_budget_usd:[\s\S]*?type: number\n\s+default: 0/);
    expect(brief.match(/^ {4}inputs:$/gm)).toHaveLength(1);
    expect(brief).toContain(numericAdapter);
    expect(brief).toContain('- cron: "0 12 * * *"');
  });
});

describe('optional routine disallowed_tools', () => {
  it('defaults empty and appends --disallowedTools only when set', () => {
    expect(template).toMatch(/disallowed_tools:\n[\s\S]*?type: string\n\s+default: ""/);
    expect(template).toContain("${{ inputs.disallowed_tools != '' && format(' --disallowedTools ''{0}''', inputs.disallowed_tools) || '' }}");
    expect(template.match(/--disallowedTools ''/g)).toHaveLength(1);
  });

  it.each(['fable-strategy-update', 'laura-a11y-walk', 'nils-walk'])('routine-%s removes the file-write tools', (name) => {
    const caller = readFileSync(`.github/workflows/routine-${name}.yml`, 'utf8').replace(/\r\n/g, '\n');
    expect(caller).toContain('disallowed_tools: "Write Edit NotebookEdit Task"');
  });
});

it('allows a bounded real intake triage without changing its schedule', () => {
  const triage = readFileSync('.github/workflows/routine-marjorie-triage.yml', 'utf8').replace(/\r\n/g, '\n');
  expect(triage).toMatch(/workflow_dispatch:\n\s+inputs:\n\s+max_budget_usd:[\s\S]*?type: number\n\s+default: 0/);
  expect(triage).toContain(numericAdapter);
  expect(triage).toContain('- cron: "27 16 * * *"');
});

it('keeps the triage turn cap above the sweep that already overran it', () => {
  // Run 52002603867 (2026-12-26, issue #8139) ended error_max_turns at 41/40 turns
  // with an empty untriaged queue: the reconciliation and override passes walk the
  // whole, monotonically growing `marjorie-filed` history. Anything at or below 41
  // reintroduces that failure, so the cap carries a floor rather than a fixed value.
  const triage = readFileSync('.github/workflows/routine-marjorie-triage.yml', 'utf8').replace(/\r\n/g, '\n');
  const maxTurns = Number(triage.match(/^\s+max_turns: (\d+)$/m)?.[1]);
  expect(maxTurns).toBeGreaterThanOrEqual(60);
});
