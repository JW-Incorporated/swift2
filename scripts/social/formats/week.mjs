// The week of everything that chooses itself (docs/social/format-planner.md). One table, at most so many
// from Monday to Sunday, UTC. Photos are not in it: Tree drafts those himself.
import { weekOf } from '../planner/plan.mjs';

export const WEEK = Object.freeze({ reel: 4, carousel: 1, story: 5 });
/** Thursday: between two weekends, and a day with no round-up. */
export const CAROUSEL_WEEKDAY = 4;
/** A PR is opened so many days before its piece goes out. An older draft is closed by the daily clean-up. */
export const DAYS_AHEAD = [1, 2];

/** `params` is social/strategy-params.json, which the sender obeys; the lower number counts. */
export function roomFor(kind, date, history, params) {
  const most = Math.min(WEEK[kind], params?.[{ carousel: 'carousels', story: 'stories' }[kind]]?.maxPerPlatformPerWeek ?? Infinity);
  return most - history.pieces.filter((p) => p.kind === kind && p.counts && weekOf(p.date) === weekOf(date)).length;
}
