// Red main pages the owner within the hour, and the page goes to a person (not held for a routine).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { handlerClass, isFounderFacing } from '../marjorie/lib/alert-notify.mjs';
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
import { CI_WORKFLOW, TITLE, alertBody, main, redStreak } from './check-main-red.mjs';

const build = (createdAt: string, conclusion: string | null, extra = {}) => ({ status: conclusion ? 'completed' : 'in_progress', conclusion, createdAt, url: `https://example.test/${createdAt}`, displayTitle: `push at ${createdAt}`, ...extra });
// The real record of 2026-12-21: red from 18:13, green at 01:28, red again at 01:59.
const DEC21 = [
  build('2026-12-22T01:59:37Z', 'failure'),
  build('2026-12-22T01:59:15Z', 'success'),
  build('2026-12-22T01:28:59Z', 'success'),
  build('2026-12-21T20:11:21Z', 'failure'),
  build('2026-12-21T18:13:54Z', 'failure'),
  build('2026-12-21T17:40:00Z', 'success'),
];

describe('redStreak', () => {
  it('is null while the newest finished build is green', () => {
    expect(redStreak(DEC21.slice(1))).toBeNull();
    expect(redStreak([])).toBeNull();
  });
  it('names the build that turned main red and counts the streak', () => {
    const during = redStreak(DEC21.slice(3));
    expect(during?.count).toBe(2);
    expect(during?.first.createdAt).toBe('2026-12-21T18:13:54Z');
    expect(during?.newest.createdAt).toBe('2026-12-21T20:11:21Z');
    expect(redStreak(DEC21)?.count).toBe(1);
  });
  it('ignores builds still running and builds a newer push cancelled', () => {
    expect(redStreak([build('2026-12-22T02:30:00Z', null), build('2026-12-22T02:20:00Z', 'cancelled'), ...DEC21])?.first.createdAt).toBe('2026-12-22T01:59:37Z');
    expect(redStreak([build('2026-12-22T02:30:00Z', null), ...DEC21.slice(1)])).toBeNull();
  });
  it('reads the list in any order, and counts a timeout as red', () => {
    expect(redStreak([...DEC21].reverse())?.count).toBe(1);
    expect(redStreak([build('2026-12-22T03:00:00Z', 'timed_out')])?.count).toBe(1);
  });
});

describe('main', () => {
  const go = (runs: object[] | Error, argv = ['--alerts']) => {
    const calls: [string, string, Record<string, string>, string][] = [];
    const args: string[][] = [];
    const run = (a: string[]) => {
      args.push(a);
      if (runs instanceof Error) throw runs;
      return JSON.stringify(runs);
    };
    const code = main({ env: { REPO: 'o/r' }, argv, run, log: () => {}, upsert: (action: string, title: string, file: string, env: Record<string, string>) => (calls.push([action, title, env, readFileSync(file, 'utf8')]), 0) });
    return { code, calls, args };
  };
  it('asks for finished pushes to main of the CI workflow', () => {
    expect(go(DEC21).args[0]).toEqual(['run', 'list', '--repo', 'o/r', '--workflow', CI_WORKFLOW, '--branch', 'main', '--event', 'push', '--limit', '30', '--json', 'databaseId,status,conclusion,createdAt,url,displayTitle']);
  });
  it('opens once, pages the owner, and never re-announces a standing alert', () => {
    const { calls } = go(DEC21.slice(3));
    expect(calls).toHaveLength(1);
    expect(calls[0].slice(0, 2)).toEqual(['open', TITLE]);
    expect(calls[0][2]).toMatchObject({ ALERT_IF_OPEN: 'skip', ALERT_MENTION_FOUNDER: '1' });
    expect(calls[0][3]).toContain('Turned red with: https://example.test/2026-12-21T18:13:54Z');
    expect(calls[0][3]).toContain('Red CI runs in a row: 2');
    // It reads the whole run, and says so: not "the build check failed".
    expect(calls[0][3]).toContain('The newest finished CI run (`ci.yml`) of a push to main failed');
  });
  it('closes on the first green build', () => {
    expect(go(DEC21.slice(1)).calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLE}`]);
  });
  it('changes nothing when the list cannot be read, and nothing without --alerts', () => {
    expect(go(new Error('HTTP 502'))).toMatchObject({ code: 0, calls: [] });
    expect(go(DEC21, [])).toMatchObject({ code: 1, calls: [] });
  });
  it('writes a short body for one red build', () => {
    expect(alertBody(redStreak(DEC21)!)).not.toContain('in a row');
  });
});

describe('the page reaches a person within the hour', () => {
  it('is founder-facing: no routine holds the Discord line for 24 hours', () => {
    expect(isFounderFacing(TITLE)).toBe(true);
  });
  it('is loud by a rule, not by being unknown: its own router row, class escalate', () => {
    expect(matchAlertTitle(TITLE)).toBe('main-red');
    expect(handlerClass(TITLE)).toBe('escalate');
  });
  it('runs in watchdog.yml on every trigger, the hourly clock run included', () => {
    const text = readFileSync(path.join(__dirname, '../../.github/workflows/watchdog.yml'), 'utf8');
    const at = text.indexOf('- name: Main is red');
    expect(at).toBeGreaterThan(-1);
    const step = text.slice(at, text.indexOf('\n      - name: ', at + 10));
    expect(step).toContain('run: node scripts/watchdog/check-main-red.mjs --alerts');
    expect(step).toMatch(/\n {8}if: \(!cancelled\(\)\)\n/);
    expect(step).toContain('DISCORD_MARJORIE_WEBHOOK_URL');
  });
});
