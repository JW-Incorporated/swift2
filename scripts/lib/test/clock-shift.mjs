// Moves this process's clock forward by TEST_CLOCK_SHIFT_DAYS days. A test that only passes because
// today is before a date written in its fixture passes now and turns main red later, with no change
// to blame: scripts/social/{carousel,reel}-approval.test.ts did that on 2026-12-22 18:00 UTC (#8031,
// nine red main runs), the day after reel-lane-harness.ts did (#7989). Run with the clock moved, such
// a test fails today, on the pull request that writes it (scripts/check-time-bombs.mjs).
//
// Loaded with `node --import`, so it also reaches the processes a test starts. With the variable
// unset it does nothing. Only the reads with no argument move: `new Date()`, `Date()`, `Date.now()`.
// `new Date('2026-12-20')`, `new Date(ms)` and `Date.UTC(...)` mean what they say. It keeps running.
const DAY_MS = 86_400_000;

/** On a shifted `Date`, the milliseconds it is moved by. Undefined on the real one. */
export const SHIFTED_BY = Symbol.for('swift2.test.clockShiftMs');

/**
 * A `Date` that reads `offsetMs` later than `Real`, and is otherwise `Real` (same prototype, so `instanceof`
 * holds for dates made anywhere, which a subclass would not give).
 *
 * A test may put its own `Date.now` in place and put the old one back (`Date.now = () => t`, `vi.spyOn(Date,
 * 'now')`). Both land on `Real`, so the moved clock is read from the function `Real.now` was at the start, never
 * from `Real.now` itself: put back, that is the moved clock, and it would call itself. As with the real
 * `Date`, a replaced `Date.now` is what `Date.now()` answers and `new Date()` does not ask it.
 */
export function shiftedDate(Real, offsetMs) {
  const realNow = Real.now;
  const now = () => realNow.call(Real) + offsetMs;
  return new Proxy(Real, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [now()], newTarget),
    apply: () => new Real(now()).toString(),
    get: (target, key, receiver) => {
      if (key === SHIFTED_BY) return offsetMs;
      if (key === 'now' && target.now === realNow) return now;
      return Reflect.get(target, key, receiver);
    },
  });
}

/** Days from TEST_CLOCK_SHIFT_DAYS, or 0 when it is unset or not a number. */
export const shiftDays = (env = process.env) => {
  const days = Number(env.TEST_CLOCK_SHIFT_DAYS ?? 0);
  return Number.isFinite(days) ? days : 0;
};

if (shiftDays() !== 0 && globalThis.Date[SHIFTED_BY] === undefined) {
  globalThis.Date = shiftedDate(globalThis.Date, shiftDays() * DAY_MS);
}
