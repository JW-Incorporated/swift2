import { describe, expect, it } from 'vitest';
import {
  LOOKBACK,
  MISSED_AFTER_HOURS,
  WORKFLOW,
  evaluate,
} from './routine-vault-run-check.mjs';

type RunExtra = { done?: boolean; work?: boolean; url?: string };

const run = (startedAt: string, conclusion: string | undefined, extra: RunExtra = {}) => ({
  startedAt,
  conclusion,
  done: Boolean(conclusion),
  url: `https://github.com/JW-Incorporated/swift2/actions/runs/${startedAt}`,
  ...extra,
});

const NOW = '2026-09-12T18:00:00Z';

describe('evaluate', () => {
  it('reports no-data (an alarm, not a silent pass) when the only run is a no-op backup cron', () => {
    const result = evaluate({ runs: [run('2026-09-10T00:00:00Z', 'success', { done: false, work: false })], now: NOW });
    expect(result.status).toBe('no-data');
  });

  it('reports no-data on a genuinely empty run list', () => {
    const result = evaluate({ runs: [], now: NOW });
    expect(result.status).toBe('no-data');
  });

  // NOW is 2h into the 12 September day, so the day being judged is the 11th.
  it('alarms when no run worked on a day', () => {
    const result = evaluate({ runs: [run('2026-09-10T16:07:00Z', 'success')], now: NOW });
    expect(result.status).toBe('missed-schedule');
    expect(result.reason).toContain('2026-09-11 16:07');
  });

  it('alarms on a green run that did not finish its day, and names it', () => {
    const result = evaluate({
      runs: [run('2026-09-11T16:10:00Z', 'success', { done: false }), run('2026-09-10T16:07:00Z', 'success')],
      now: NOW,
    });
    expect(result.status).toBe('missed-schedule');
    expect(result.reason).toContain('2026-09-11T16:10:00Z');
  });

  it('keeps the red-run alarm for a day that was done, without calling it missed', () => {
    const result = evaluate({ runs: [run('2026-09-11T16:10:00Z', 'failure')], now: NOW });
    expect(result.status).toBe('failing');
    expect(result.reason).toContain('day finished');
  });

  it('does not alarm because one start could not read the history, when the other did the day', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T03:00:00Z', 'success'),
        run('2026-09-11T16:10:00Z', 'failure', { done: false, work: false }),
      ],
      now: NOW,
    });
    expect(result.status).toBe('healthy');
  });

  it('gives the day 22 hours, and waits for a run still going', () => {
    const yesterday = run('2026-09-10T17:00:00Z', 'success');
    expect(evaluate({ runs: [yesterday], now: '2026-09-12T14:06:00Z' }).status).toBe('healthy');
    expect(evaluate({ runs: [yesterday], now: '2026-09-12T14:08:00Z' }).status).toBe('missed-schedule');
    expect(evaluate({ runs: [run('2026-09-12T13:50:00Z', ''), yesterday], now: '2026-09-12T14:35:00Z' }).status).toBe('pending');
  });

  it('reports healthy once the two newest runs succeeded, whatever is older in the window', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'success'),
        run('2026-09-11T16:07:00Z', 'success'),
        run('2026-09-10T16:07:00Z', 'failure'),
        run('2026-09-09T16:07:00Z', 'success'),
        run('2026-09-08T16:07:00Z', 'success'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('healthy');
  });

  it('is not yet healthy for fail-then-success (newest success, one before failed)', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'success'),
        run('2026-09-11T16:07:00Z', 'failure'),
        run('2026-09-10T16:07:00Z', 'success'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('failing');
    expect(result.reason).toContain('1 of the last 3');
    expect(result.reason).toContain('The last success was 2026-09-12T16:07:00Z');
  });

  it('is unhealthy for success-then-fail (newest run failed)', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'failure'),
        run('2026-09-11T16:07:00Z', 'success'),
        run('2026-09-10T16:07:00Z', 'success'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('failing');
  });

  it('a single success after a failure (short history) is not yet healthy', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'success'),
        run('2026-09-11T16:07:00Z', 'failure'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('failing');
  });

  it('a single successful run is healthy', () => {
    const result = evaluate({ runs: [run('2026-09-11T16:07:00Z', 'success')], now: NOW });
    expect(result.status).toBe('healthy');
  });

  it('reports healthy with a clean run history', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'success'),
        run('2026-09-11T16:07:00Z', 'success'),
        run('2026-09-10T16:07:00Z', 'success'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('healthy');
  });

  it('reports failing when any of the last LOOKBACK daily runs failed', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T16:07:00Z', 'success'),
        run('2026-09-11T16:07:00Z', 'failure'),
        run('2026-09-10T16:07:00Z', 'failure'),
        run('2026-09-09T16:07:00Z', 'failure'),
        run('2026-09-08T16:07:00Z', 'failure'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('failing');
    expect(result.failures?.length).toBe(4);
    expect(result.reason).toContain('4 of the last 5 daily run(s)');
  });

  it('ignores failures older than LOOKBACK', () => {
    const runs = [];
    // 6 successes at the front (within lookback), one old failure beyond it.
    for (let i = 0; i < 6; i++) {
      runs.push(run(`2026-09-${String(12 - i).padStart(2, '0')}T16:07:00Z`, 'success'));
    }
    runs.push(run('2026-09-01T16:07:00Z', 'failure'));
    const result = evaluate({ runs, now: NOW });
    expect(result.status).toBe('healthy');
  });

  it('reports pending, not healthy, when the newest daily run has no conclusion yet', () => {
    const result = evaluate({
      runs: [run('2026-09-11T16:07:00Z', undefined)],
      now: NOW,
    });
    expect(result.status).toBe('pending');
  });

  it('reports pending (not falsely healthy) for a mix of pending and succeeded runs', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T17:00:00Z', undefined),
        run('2026-09-11T16:07:00Z', 'success'),
        run('2026-09-10T16:07:00Z', 'success'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('pending');
  });

  it('a pending run does not mask a real failure among the concluded ones', () => {
    const result = evaluate({
      runs: [
        run('2026-09-12T17:00:00Z', undefined),
        run('2026-09-11T16:07:00Z', 'failure'),
      ],
      now: NOW,
    });
    expect(result.status).toBe('failing');
  });
});

describe('module constants', () => {
  it('are the documented values', () => {
    expect(WORKFLOW).toBe('routine-vault-run.yml');
    expect(LOOKBACK).toBe(5);
    expect(MISSED_AFTER_HOURS).toBe(22);
  });
});
