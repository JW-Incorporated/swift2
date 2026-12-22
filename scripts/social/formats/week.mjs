// The week of everything that chooses itself (docs/social/format-planner.md). One table, at most so many
// from Monday to Sunday, UTC. Photos are not in it: Tree drafts those himself.
import { STALE_DRAFT_HOURS } from '../lib/draft-prs.mjs';
import { JUDGE_HOURS, SEND_LEAD_HOURS } from '../lib/story-lead.mjs';
import { weekOf } from '../planner/plan.mjs';

/**
 * `pick` is the share of "This or that" among the stories. `reel` is the poster's own ceiling (REEL_HARD_WEEKLY_MAX,
 * a test holds them together): the number that counts is `reels.maxPerPlatformPerWeek` of strategy-params, and a second,
 * lower one here kept the planner at 4 whatever that file said (docs/decisions.md 2026-12-21).
 */
export const WEEK = Object.freeze({ reel: 7, carousel: 1, story: 5, pick: 2 });
/** Wednesday and Sunday. Every other day without an anniversary stays empty: a question a day is wallpaper. */
export const PICK_WEEKDAYS = Object.freeze([3, 0]);
/** Thursday, and Friday when there was no draft for Thursday. */
export const CAROUSEL_WEEKDAYS = Object.freeze([4, 5]);
/** Days ahead that a run looks at; `opensInTime` decides. */
export const DAYS_AHEAD = 2;

const HOUR_MS = 3_600_000;
export const weekday = (date) => new Date(date).getUTCDay();

/**
 * May a draft be opened now, when it can be sent until `until`? Not so early that the clean-up closes it before
 * that (retire-stale-drafts.mjs: after more than STALE_DRAFT_HOURS whole hours), and not so late that the judge, the
 * hour for a veto and the poster's run no longer fit in (lib/story-lead.mjs).
 */
export function opensInTime(until, now) {
  return (Date.parse(until) - now) / HOUR_MS <= STALE_DRAFT_HOURS + 1 && !tooLate(until, now);
}
export const tooLate = (until, now) => (Date.parse(until) - now) / HOUR_MS < SEND_LEAD_HOURS + JUDGE_HOURS;

const inWeek = (history, date, test) => history.pieces.filter((p) => p.counts && weekOf(p.date) === weekOf(date) && test(p)).length;

/** Places left. `params` is social/strategy-params.json, which the sender obeys; the lower number counts. */
export function roomFor(kind, date, history, params) {
  const most = Math.min(WEEK[kind], params?.[{ reel: 'reels', carousel: 'carousels', story: 'stories' }[kind]]?.maxPerPlatformPerWeek ?? Infinity);
  return most - inWeek(history, date, (p) => p.kind === kind);
}
export const roomForPick = (date, history) => WEEK.pick - inWeek(history, date, (p) => Boolean(p.pair));
