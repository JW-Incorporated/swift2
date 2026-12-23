// The clock that scripts/check-time-bombs.mjs moves: which reads move, which stay, and that a run
// which was asked to move really did.
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SHIFTED_BY, shiftDays, shiftedDate } from './clock-shift.mjs';

const DAY = 86_400_000;
const AT = Date.parse('2026-12-23T12:00:00Z');
/** A `Date` whose clock stands still, so the sums below are exact. */
class Still extends Date {
  static now() {
    return AT;
  }
}
const Moved = shiftedDate(Still, 400 * DAY) as DateConstructor;

describe('shiftedDate', () => {
  it('moves every read that names no time', () => {
    expect(Moved.now()).toBe(AT + 400 * DAY);
    expect(new Moved().getTime()).toBe(AT + 400 * DAY);
    expect(Moved()).toBe(new Date(AT + 400 * DAY).toString());
  });

  it('leaves a time that is given alone', () => {
    expect(new Moved('2026-12-20T18:00:00Z').toISOString()).toBe('2026-12-20T18:00:00.000Z');
    expect(new Moved(5).getTime()).toBe(5);
    expect(new Moved(2026, 11, 20).getDate()).toBe(20);
    expect(Moved.parse('2026-12-20T18:00:00Z')).toBe(Date.parse('2026-12-20T18:00:00Z'));
    expect(Moved.UTC(2026, 11, 20)).toBe(Date.UTC(2026, 11, 20));
  });

  it('is still Date to everything that asks', () => {
    expect(new Moved() instanceof Date).toBe(true);
    expect(Moved.prototype).toBe(Still.prototype);
    class Mine extends Moved {}
    expect(new Mine() instanceof Mine).toBe(true);
    expect(new Mine().getTime()).toBe(AT + 400 * DAY);
  });

  it('says how far it is moved', () => {
    expect((Moved as unknown as Record<symbol, unknown>)[SHIFTED_BY]).toBe(400 * DAY);
  });

  // check-social-silence.test.ts does exactly this. Put back, the old Date.now is the moved clock; were the
  // moved clock read from Date.now itself it would call itself for ever (a stack overflow, on the moved run only).
  it('lets a test put its own Date.now in place and put the old one back', () => {
    class Base extends Date {
      static now() {
        return AT;
      }
    }
    const Mine = shiftedDate(Base, 400 * DAY) as DateConstructor;
    const old = Mine.now;
    Mine.now = () => 7;
    expect(Mine.now()).toBe(7);
    // As with the real Date: `new Date()` does not ask a replaced Date.now.
    expect(new Mine().getTime()).toBe(AT + 400 * DAY);
    Mine.now = old;
    expect(Mine.now()).toBe(AT + 400 * DAY);
    expect(new Mine().getTime()).toBe(AT + 400 * DAY);
  });
});

describe('shiftDays', () => {
  it('reads TEST_CLOCK_SHIFT_DAYS, and is 0 without a number', () => {
    expect(shiftDays({ TEST_CLOCK_SHIFT_DAYS: '400' })).toBe(400);
    expect(shiftDays({})).toBe(0);
    expect(shiftDays({ TEST_CLOCK_SHIFT_DAYS: 'soon' })).toBe(0);
  });
});

/** Days between a clock and the real one. `performance` does not go through `Date`, so it tells the real time. */
const PROBE = '(Date.now() - (performance.timeOrigin + performance.now())) / 86_400_000';
const preload = `--import=${pathToFileURL(fileURLToPath(new URL('./clock-shift.mjs', import.meta.url))).href}`;
const child = (env: Record<string, string>, code = `console.log(${PROBE})`) =>
  Number(execFileSync(process.execPath, ['-e', code], { encoding: 'utf8', env: { ...process.env, TEST_CLOCK_SHIFT_DAYS: '', NODE_OPTIONS: '', ...env } }));

describe('the preload', () => {
  it('moves a node process, and the processes that one starts', () => {
    const env = { NODE_OPTIONS: preload, TEST_CLOCK_SHIFT_DAYS: '400' };
    expect(child(env)).toBeCloseTo(400, 2);
    const grandchild = `console.log(require('node:child_process').execFileSync(process.execPath, ['-e', ${JSON.stringify(`console.log(${PROBE})`)}], { encoding: 'utf8' }))`;
    expect(child(env, grandchild)).toBeCloseTo(400, 2);
  });

  it('does nothing without the variable, and nothing twice', () => {
    expect(child({ NODE_OPTIONS: preload })).toBeCloseTo(0, 2);
    expect(child({ NODE_OPTIONS: `${preload} ${preload}`, TEST_CLOCK_SHIFT_DAYS: '400' })).toBeCloseTo(400, 2);
  });

  // The one test that differs between the two CI runs of the suite: on the moved run it proves the
  // tests themselves ran on the moved clock. A moved run that is silently on the real clock is green
  // and guards nothing.
  it('has moved this very run exactly when TEST_CLOCK_SHIFT_DAYS says so', () => {
    const offBy = (Date.now() - (performance.timeOrigin + performance.now())) / DAY;
    expect(offBy).toBeCloseTo(shiftDays(), 2);
  });
});
