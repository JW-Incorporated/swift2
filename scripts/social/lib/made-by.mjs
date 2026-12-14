// A reel, carousel or story that the planner chose by itself says so: `madeBy: "planner"`. A script
// has no opinion of its own work, so it carries no self-critique, and scores for one would be invented.
// What it needs instead is the independent judge's record on exactly this content, everywhere: in the
// draft check, for a stamp, for the merge and for the post (docs/decisions.md 2026-12-13).
import { checkJudge } from './judge-rubric.mjs';
import { hasOwnLane } from './reel-item.mjs';
import { REEL_PLAN_ACCEPTED } from './reel-policy.mjs';

export const PLANNER = 'planner';
export const plannerMade = (item) => hasOwnLane(item) && item.madeBy === PLANNER;

/** The switch each lane of the poster waits for (reel-lane, carousel-lane, story-lane). */
export const LANE_SWITCHES = Object.freeze({ reel: 'SOCIAL_VIDEO_ENABLED', carousel: 'SOCIAL_CAROUSEL_ENABLED', story: 'SOCIAL_STORIES_ENABLED' });

/**
 * May a planner's piece of this kind become a draft? Not before the owner accepts the plan, and not while the poster
 * would leave it lying: he would approve a piece that then runs out of time in the queue.
 */
export const mayOpen = (kind, params, env = process.env) =>
  REEL_PLAN_ACCEPTED && params.media.allowedKinds.includes(kind) && env[LANE_SWITCHES[kind]] === 'true';

/** Null when the item does not carry the field, so the ordinary critique rule applies; else what is wrong with it. */
export function madeByIssues(item) {
  if (item?.madeBy === undefined) return null;
  if (!hasOwnLane(item)) return ['madeBy: only a reel, a carousel or a story may carry it; a photo post always needs its self-critique.'];
  if (item.madeBy !== PLANNER) return [`madeBy: the only legal value is "${PLANNER}".`];
  const { critique } = item;
  if (critique === undefined) return [];
  const sound = critique !== null && typeof critique === 'object' && !Array.isArray(critique) && Object.keys(critique).every((k) => k === 'judge');
  return sound ? [] : ["critique: a planner's piece may hold the judge's record there and nothing else; a script cannot score itself."];
}

/** Does the draft check ask for the judge? On the way to an approval always for a planner's piece, whether or not a key is there. */
export const judgeRequired = (item, { requireJudge, approvePath }) => requireJudge || (approvePath && plannerMade(item));

/** Why a planner's piece has no judge record that counts, or null. Without a `key` the signature is not looked at. */
export const plannerJudgeProblem = (item, { key = '', file = '' } = {}) => (plannerMade(item) ? (checkJudge(item, { required: true, key, file })[0] ?? null) : null);

/**
 * The same where a stamp is written, with the judge's signature checked. Only there the key is at hand; from then on
 * the approval signs his record with the rest.
 */
export const unprovenJudge = (item, { key, file }) =>
  !plannerMade(item) ? null : key ? plannerJudgeProblem(item, { key, file }) : "a piece of the planner needs the independent judge's signature, and SOCIAL_JUDGE_KEY is missing";

/** What the approval signs of it: the field, and the record of the judge it stands on. */
export const madeBySignedFields = (item) => ({ madeBy: item.madeBy, judge: item.critique?.judge ?? null });
