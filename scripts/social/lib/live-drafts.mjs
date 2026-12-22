// Which held queue items / open draft PRs can still post. Tree's "held N/8" backlog used to count every open
// draft, so dead ones (expired, red checks, conflicting, refused by the judge) kept the calendar drafting
// switched off and nothing new was written. Dead drafts stay visible to the photo ledger and check-drafts' reuse
// rules; they just do not count as held. The peer review's duplicate check leaves out the narrower set that
// `cannotPostAsItStands` (below). Pure: callers pass `now` and, for a PR draft, `pr` on the item.
import { isStaleApproved, isStaleDue } from './queue.mjs';
import { peerReviewPassed } from './peer-review.mjs';
import { hasOwnLane, judgedContent, reelDeadline, strictReview } from './reel-item.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, JUDGE_MODEL, bodyHash } from './judge-rubric.mjs';

/**
 * A judge record that is final for this piece: signed, by the current judge model, bound to what the judge scored
 * (`judgedContent`: for a reel, carousel or story that is more than the caption, so comparing the caption alone never
 * matched and a refused reel kept counting as held), with its peer review. An unsigned, older, stale-bodied or review-less record is about to be judged again, so it is not a verdict
 * (same test as rescue-refused-draft.mjs).
 */
function finalJudge(data) {
  const j = data.critique?.judge;
  const ok = j && typeof j.sig === 'string' && j.sig !== '' && j.model === JUDGE_MODEL && j.bodyHash === bodyHash(judgedContent(data)) && j.review;
  return ok ? j : null;
}

const refusedByJudge = (data) => {
  const j = !data.approval ? finalJudge(data) : null;
  return Boolean(j) && (!peerReviewPassed(j, { strict: strictReview(data) }) || JUDGE_DIMENSIONS.some((d) => !(j.scores?.[d] >= JUDGE_MIN_SCORE)));
};

/** Why this one item can never post on its own, or null. Does not look at its siblings. */
export function deadReason(item, nowMs) {
  const data = item?.data;
  if (!data) return null;
  const when = Date.parse(data.scheduledAt);
  // The poster times an approved item from its stamp, an unapproved one from scheduledAt.
  const stamped = Number.isFinite(Date.parse(data.approval?.at));
  const stale = stamped ? isStaleApproved(data, new Date(nowMs)) : Number.isFinite(when) && isStaleDue(data, new Date(nowMs));
  if (stale) return 'expired: past its 48h posting window';
  const pr = item.pr;
  if (pr?.failingChecks?.length) return `failed: ${pr.failingChecks.join(', ')} red on the PR`;
  if (pr?.mergeable === 'CONFLICTING') return 'unmergeable: the PR conflicts with main';
  if (refusedByJudge(data)) return 'blocked: the independent judge held it back';
  return null;
}

/**
 * For the peer review's duplicate check (judge-drafts.mjs `peerContext`): a draft in ANOTHER open PR that cannot post as
 * it stands, so nothing can be "the same post again" as it. Either the judge finally refused it (unapproved, a signed
 * failing record for exactly what it holds now), or its own deadline is over (a reel, carousel or story by
 * `reelDeadline`, anything else by the poster's 48h rule). Getting such a draft out takes a new push, and every push is
 * judged, and checked for duplicates, again; so leaving it out can never let the same post go out twice. Red checks and
 * conflicts are NOT counted here: those can clear without a push.
 */
export function cannotPostAsItStands(data, nowMs) {
  if (!data || typeof data !== 'object') return false;
  if (refusedByJudge(data)) return true;
  if (hasOwnLane(data)) return Number.isFinite(Date.parse(data.scheduledAt)) && nowMs >= reelDeadline(data);
  if (Number.isFinite(Date.parse(data.approval?.at))) return isStaleApproved(data, new Date(nowMs));
  return Number.isFinite(Date.parse(data.scheduledAt)) && isStaleDue(data, new Date(nowMs));
}

/**
 * The items that can still post. A PR clears whole, so one dead half (judge, red check, conflict) kills every
 * item of the same PR; an expired item only kills itself.
 */
export function liveItems(items, nowMs) {
  const reasons = items.map((i) => deadReason(i, nowMs));
  const deadPrs = new Set(items.filter((i, k) => reasons[k] && !reasons[k].startsWith('expired') && i.pr?.number).map((i) => i.pr.number));
  return items.filter((i, k) => !reasons[k] && !(i.pr?.number && deadPrs.has(i.pr.number)));
}
