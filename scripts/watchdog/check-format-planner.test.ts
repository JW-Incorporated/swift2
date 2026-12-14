import { describe, expect, it } from 'vitest';
import { formatPlannerProblems } from './check-format-planner.mjs';

const NOW = Date.parse('2027-01-30T14:00:00Z');
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const run = (days: number, conclusion = 'success', mode = 'make') => ({ displayTitle: `social-format-planner (${mode})`, status: 'completed', conclusion, createdAt: ago(days), url: `https://run/${mode}/${days}` });
const state = (days: number, name = 'story-on.carousel-on.themes-5') => ({ name: `formats-state.${name}`, date: ago(days).slice(0, 10) });
const draft = (name: string, days: number) => ({ ref: `tree/draft/${name}`, state: 'CLOSED', date: ago(days).slice(0, 10) });
const daily = Array.from({ length: 14 }, (_, i) => i);
const check = (over: object = {}) => formatPlannerProblems({ runs: daily.map((d) => run(d)), states: daily.map((d) => state(d)), branches: [draft('story-2027-01-31', 1), draft('carousel-fan-days-2027-01-28', 3)], now: NOW, ...over } as never);

describe('the format planner alarm', () => {
  it('is quiet while it works', () => expect(check()).toEqual([]));
  it('names a failed last run of either job, but no rehearsal and no skipped run', () => {
    expect(check({ runs: [run(0, 'failure'), run(1)] })).toEqual([expect.stringContaining('https://run/make/0')]);
    expect(check({ runs: [run(0), run(0.1, 'failure', 'reels'), run(1)] })).toEqual([expect.stringContaining('https://run/reels/0.1')]);
    expect(check({ runs: [run(0, 'failure', 'rehearse'), run(0, 'skipped'), run(1)] })).toEqual([]);
  });
  it('hears a fault that comes back daily within two days, although a later run of the day was green', () => {
    const runs = [run(0), run(0.2, 'failure'), run(1), run(1.2, 'failure'), run(2)];
    expect(check({ runs })).toEqual([expect.stringContaining('more than once')]);
    expect(check({ runs: [run(0), run(0.2, 'failure'), run(1), run(2)] })).toEqual([]);
    expect(check({ runs: [run(0, 'failure', 'second'), run(0.1), run(1)] })).toEqual([expect.stringContaining('https://run/second/0')]);
  });
  it('tells for two days that a story was lost because a run came too late', () => {
    const missed = (day: number) => ({ states: daily.map((d) => state(d, `story-on.carousel-on${d === day ? '.missed' : ''}.themes-5`)) });
    expect(check(missed(1))).toEqual([expect.stringContaining('was lost')]);
    expect(check(missed(3))).toEqual([]);
  });
  it('a kind owes something from the day it was switched on', () => {
    const on = (days: number) => ({ branches: [], states: daily.map((d) => state(d, d <= days ? 'story-on.carousel-on.themes-5' : 'story-off.carousel-off.themes-5')) });
    expect(check(on(13))).toEqual(['No story was drafted for 5 days.', 'No carousel was drafted for 9 days.']);
    expect(check(on(7))).toEqual(['No story was drafted for 5 days.']);
    expect(check(on(4))).toEqual([]);
    // The whole planner was off in between: those days left no state.
    expect(check({ branches: [], states: [state(0), state(1), state(8), state(9), state(13)] })).toEqual([]);
    expect(check({ branches: [], states: daily.map((d) => state(d, 'story-off.carousel-off.themes-5')) })).toEqual([]);
  });
  it('a run in which everything was skipped is no sign of life', () => {
    expect(check({ branches: [], runs: daily.map((d) => run(d)), states: [] })).toEqual([expect.stringContaining('no run did anything')]);
    expect(check({ runs: [run(3, 'skipped')], states: [] })).toEqual(['Nothing has started it for 3 days.']);
  });
  it('counts only themes that could be used today', () => {
    const themes = (n: number, kind = 'on') => ({ states: daily.map((d) => state(d, `story-on.carousel-${kind}.themes-${d ? 9 : n}`)) });
    expect(check(themes(2))).toEqual([]);
    expect(check(themes(1))).toEqual([expect.stringContaining('themes run out: 1 ')]);
    expect(check(themes(0, 'off'))).toEqual([]);
  });
});
