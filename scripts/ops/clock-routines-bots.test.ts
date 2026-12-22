// A workflow the home clock dispatches starts as github-actions[bot]; claude-code-action refuses such a run
// unless allowed_bots names the bot (the weekly plan died this way on 2026-12-21, run 50866172062).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = path.join(__dirname, '../..');
const table = JSON.parse(readFileSync(path.join(root, 'scripts/ops/clock-table.json'), 'utf8'));
const rows: { workflow: string }[] = Array.isArray(table) ? table : (table.rows ?? table.workflows ?? []);

describe('home-clock routines allow the bot that starts them', () => {
  it('reads the clock table', () => {
    expect(rows.length).toBeGreaterThan(0);
  });
  for (const { workflow } of rows) {
    const file = path.join(root, '.github/workflows', workflow);
    if (!existsSync(file)) continue;
    const jobs = parse(readFileSync(file, 'utf8')).jobs ?? {};
    for (const [name, job] of Object.entries<{ uses?: string; with?: { allowed_bots?: string } }>(jobs)) {
      if (!String(job?.uses ?? '').endsWith('routine-template.yml')) continue;
      it(`${workflow} job ${name} sets allowed_bots: github-actions`, () => {
        expect(job.with?.allowed_bots).toBe('github-actions');
      });
    }
  }
});
