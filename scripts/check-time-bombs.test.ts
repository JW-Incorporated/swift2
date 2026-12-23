// scripts/check-time-bombs.mjs: its arguments, the environment it builds, and its refusal to call a
// run on the real clock a pass. What the moved clock itself does: lib/test/clock-shift.test.ts.
import { describe, expect, it } from 'vitest';
import { DEFAULT_DAYS, PRELOAD, failureText, measuredShiftDays, movedEnv, parseArgs } from './check-time-bombs.mjs';

/** This process's environment with no clock moved, whichever run of the suite this is. */
const plain = { ...process.env, NODE_OPTIONS: '', TEST_CLOCK_SHIFT_DAYS: '' };

describe('parseArgs', () => {
  it('moves the clock more than a year by default and hands the rest to vitest', () => {
    expect(DEFAULT_DAYS).toBeGreaterThan(366);
    expect(parseArgs([])).toEqual({ days: DEFAULT_DAYS, vitest: [] });
    expect(parseArgs(['--', 'scripts/social', '--shard=1/2'])).toEqual({ days: DEFAULT_DAYS, vitest: ['scripts/social', '--shard=1/2'] });
    expect(parseArgs(['--days', '90', '--', 'a.test.ts'])).toEqual({ days: 90, vitest: ['a.test.ts'] });
  });

  it('refuses what it does not know, so a mistyped argument never runs the wrong thing', () => {
    expect(() => parseArgs(['scripts/social'])).toThrow('vitest arguments go after --');
    expect(() => parseArgs(['--days', 'soon'])).toThrow('--days takes a number');
    expect(() => parseArgs(['--days', '0'])).toThrow('--days takes a number');
    expect(() => parseArgs(['--days'])).toThrow('--days takes a number');
  });
});

describe('movedEnv', () => {
  it('names the days and preloads the clock, beside what NODE_OPTIONS already held', () => {
    const env = movedEnv({ NODE_OPTIONS: '--max-old-space-size=4096', OTHER: 'kept' }, 400);
    expect(env.TEST_CLOCK_SHIFT_DAYS).toBe('400');
    expect(env.OTHER).toBe('kept');
    expect(env.NODE_OPTIONS).toMatch(/^--max-old-space-size=4096 --import=file:\/\/\/.+\/scripts\/lib\/test\/clock-shift\.mjs$/);
    expect(movedEnv({}, 400).NODE_OPTIONS).toMatch(/^--import=file:/);
  });

  it('writes the preload as a URL, so a folder with a space in its name is one argument', () => {
    const { NODE_OPTIONS } = movedEnv({}, 400, PRELOAD.replace('scripts', 'my scripts'));
    expect(NODE_OPTIONS).toContain('my%20scripts');
    expect(NODE_OPTIONS).not.toContain(' ');
  });
});

describe('measuredShiftDays', () => {
  it('finds a node process started with the moved environment that many days ahead', () => {
    expect(measuredShiftDays(movedEnv(plain, 400))).toBeCloseTo(400, 2);
    expect(measuredShiftDays(movedEnv(plain, 90))).toBeCloseTo(90, 2);
  });

  it('finds no move where there is none: the case the check refuses to run on', () => {
    expect(measuredShiftDays(plain)).toBeCloseTo(0, 2);
    // NODE_OPTIONS lost on the way (a wrapper that cleans the environment): the days alone move nothing.
    expect(measuredShiftDays({ ...plain, TEST_CLOCK_SHIFT_DAYS: '400' })).toBeCloseTo(0, 2);
  });

  it('is null when the process does not answer', () => {
    expect(measuredShiftDays(plain, (() => ({ status: 1, stdout: '' })) as never)).toBeNull();
    expect(measuredShiftDays(plain, (() => ({ status: 0, stdout: 'not a number' })) as never)).toBeNull();
  });
});

describe('failureText', () => {
  it('says what a failure means and how to run the one test again', () => {
    const text = failureText(400, ['--shard=1/2']).join('\n');
    expect(text).toContain('400 days ahead (vitest --shard=1/2)');
    expect(text).toContain('green only because of today\'s date');
    expect(text).toContain('node scripts/check-time-bombs.mjs -- <test file>');
    expect(failureText(90, []).join('\n')).toContain('node scripts/check-time-bombs.mjs --days 90 -- <test file>');
  });
});
