import { describe, expect, it, vi } from 'vitest';
import { THEMES } from '../social/formats/themes.mjs';
import { formatPlannerProblems } from './check-format-planner.mjs';

vi.mock('../social/lib/reel-policy.mjs', async (original) => ({ ...(await original<object>()), REEL_PLAN_ACCEPTED: true }));
const NOW = Date.parse('2027-01-30T14:00:00Z');
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const run = (days: number, conclusion = 'success', displayTitle = 'social-format-planner (make)') => ({ displayTitle, status: 'completed', conclusion, createdAt: ago(days), url: 'https://run' });
const draft = (name: string, days: number) => ({ ref: `tree/draft/${name}`, state: 'CLOSED', date: ago(days).slice(0, 10) });
const params = (...kinds: string[]) => ({ media: { allowedKinds: kinds } });
const check = (over: object = {}) => formatPlannerProblems({ runs: [run(0), run(20)], branches: [draft('story-2027-01-31', 1), draft('carousel-fan-days-2027-01-28', 3)], params: params('story', 'carousel'), now: NOW, ...over } as never);

describe('the format planner alarm', () => {
  it('is quiet while it works', () => expect(check()).toEqual([]));
  it('names a failed last run, and neither a rehearsal nor a skipped run', () => {
    expect(check({ runs: [run(0, 'failure'), run(20)] })).toEqual([expect.stringContaining('https://run')]);
    expect(check({ runs: [run(0, 'failure', 'social-format-planner (rehearse)'), run(0, 'skipped'), run(1), run(20)] })).toEqual([]);
    expect(check({ runs: [run(0), run(1, 'failure'), run(20)] })).toEqual([]);
  });
  it('names a kind that stays away, unless it is not allowed or the planner is new', () => {
    expect(check({ branches: [] })).toEqual(['No story was drafted for 4 days.', 'No carousel was drafted for 15 days.']);
    expect(check({ branches: [], params: params('story') })).toHaveLength(1);
    expect(check({ branches: [], runs: [run(0), run(3)] })).toEqual([]);
  });
  it('says so before the themes run out', () => {
    const used = (n: number, days: number) => THEMES.slice(0, n).map(({ id }) => draft(`carousel-${id}-2027-01-28`, days));
    const branches = (n: number, days = 10) => [draft('story-2027-01-31', 1), ...used(n, days)];
    expect(check({ branches: branches(THEMES.length - 6) })).toEqual([]);
    expect(check({ branches: branches(THEMES.length - 5) })).toEqual([expect.stringContaining('themes run out')]);
  });
});
