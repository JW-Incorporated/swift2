// Pins where Tree's drafting prompts get the posting slot hour (issue #7234).
// docs/marketing/social-strategy.md §2 is the one source of truth for the slot
// grammar, and it has changed twice: two beats a day became one on 2026-10-05,
// and the hour moved on 2026-11-30. The runner prompts kept their own copy of
// the old grammar ("A `15:00Z`, B `23:00Z`"), so a run following them literally
// scheduled at a retired hour and could put a second planned item on a UTC day
// that already held a queued or posted one — the 1-per-platform-per-day cap
// then pushed one of the two past midnight (strategy §2's cascade breaker).
// The prompts must read the hour from §2 and keep the one-item-per-day rule.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';

const read = (rel: string) => readFileSync(join(ROOT, ...rel.split('/')), 'utf8');
const PROMPTS = ['tree-daily-draft', 'tree-weekly-plan', 'tree-event-draft', 'tree-hermes-daily'];

describe('Tree prompts read the slot hour from strategy §2', () => {
  it('no live Tree prompt hard-codes a slot hour', () => {
    for (const name of PROMPTS) {
      expect(read(`docs/agents/runner-prompts/${name}.md`), name).not.toMatch(/\b\d{1,2}:\d{2}Z\b/);
    }
  });

  it('the daily draft schedules to §2 and never onto a day already covered', () => {
    const daily = read('docs/agents/runner-prompts/tree-daily-draft.md');
    expect(daily).toMatch(/slot hour named in \*\*strategy §2's Slots table \(`docs\/marketing\/social-strategy\.md` §2\)/);
    expect(daily).toMatch(/never a remembered or hard-coded hour/);
    expect(daily).toMatch(/\*\*Never schedule onto a UTC day that already holds a planned item on that platform\*\*/);
    expect(daily).toMatch(/`social\/posted\/` whose `postedAt` falls on that UTC date/);
  });

  it('the weekly plan plans one beat a day at §2’s hour, skipping covered days', () => {
    const weekly = read('docs/agents/runner-prompts/tree-weekly-plan.md');
    expect(weekly).toMatch(/\*\*One campaign beat a day, at the slot hour strategy §2's Slots table names\*\*/);
    expect(weekly).toMatch(/read `social\/queue\/` AND `social\/posted\/`/);
    expect(weekly).toMatch(/never plan a beat for a UTC day that already holds a queued pair or a planned posted item/);
    expect(weekly).not.toMatch(/Two campaign beats a day/);
  });

  it('the Hermes fallback loop points at the same table', () => {
    expect(read('docs/agents/runner-prompts/tree-hermes-daily.md'))
      .toMatch(/slot hour in strategy §2's Slots table \(`docs\/marketing\/social-strategy\.md` §2\)/);
  });

  // The pointer must not dangle: §2 has to keep a Slots section that names an hour.
  it('strategy §2 still carries a Slots table with the hour', () => {
    const strategy = read('docs/marketing/social-strategy.md');
    const slots = strategy.slice(strategy.indexOf('### Slots'));
    expect(slots.slice(0, 2000)).toMatch(/\|\s*\*\*B\*\*\s*\|\s*`\d{1,2}:\d{2}Z`/);
  });
});
