import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { IN_CODE, decidedValues, differences, main } from './approval-policy-check.mjs';

const line = (change = {}) => `# Log\n\napproval-values: ${JSON.stringify({ ...IN_CODE, ...change })}\n\napproval-values: {"old":1}\n`;
const run = (text: string) => {
  const write = vi.fn();
  return { code: main(['--alert-body', 'f'], { read: () => text, write, log: () => {} }), body: write.mock.calls[0][1] as string };
};

describe('approval-policy-check', () => {
  it('the code has the values of the decision log today', () => {
    expect(differences(decidedValues(readFileSync('docs/decisions.md', 'utf8')))).toEqual([]);
  });
  it('is quiet when they are the same, and reads the newest line', () => {
    expect(run(line()).code).toBe(0);
  });
  it.each([
    ['REEL_PLAN_ACCEPTED', !IN_CODE.REEL_PLAN_ACCEPTED],
    ['OWNER_APPROVES_FIRST', 1],
    ['REEL_APPROVERS', ['discord:11111111111111111']],
    ['SOCIAL_APPROVERS', [...IN_CODE.SOCIAL_APPROVERS, 'discord:11111111111111111']],
  ])('alerts when %s differs', (name, value) => {
    const { code, body } = run(line({ [name]: value }));
    expect(code).toBe(1);
    expect(body).toContain(`\`${name}\``);
  });
  it.each([['no line at all', '# Log'], ['a line it cannot read', 'approval-values: {']])('alerts on %s', (_n, text) => {
    expect(run(text)).toMatchObject({ code: 1, body: expect.stringContaining('could not compare') });
  });
  it('the daily watchdog runs it and opens or closes one alert', () => {
    const workflow = readFileSync('.github/workflows/watchdog.yml', 'utf8');
    const step = workflow.split('\n      - name: ').find((s) => s.includes('approval-policy-check.mjs'))!;
    expect(step).toContain("github.event.schedule == '35 14 * * *'");
    expect(step).toContain('upsert-alert.sh open');
    expect(step).toContain('upsert-alert.sh close');
  });
});
