// Which held queue items / open draft PRs can still post. Tree's "held N/8" backlog used to count every open
// draft, so dead ones (expired, red checks, conflicting, refused by the judge) kept the calendar drafting
// switched off and nothing new was written. Dead drafts stay visible to the photo ledger and the duplicate
// checks; they just do not count as held. Pure: callers pass `now` and, for a PR draft, `pr` on the item.
import { isStaleApproved, isStaleDue } from './queue.mjs';
import { peerReviewPassed } from './peer-review.mjs';
import { ownerOnlyReel } from './owner-only-reels.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, JUDGE_MODEL, bodyHash } from './judge-rubric.mjs';

/** True when only the owner's own tick can clear this item, so the peer review does not decide it. */
const ownerOnly = (data) => data.claims !== undefined || Boolean(ownerOnlyReel(data));

/**
 * A judge record that is final for this body: signed, by the current judge model, bound to the current body, with its
 * peer review. An unsigned, older, stale-bodied or review-less record is about to be judged again, so it is not a verdict
 * (same test as rescue-refused-draft.mjs).
 */
function finalJudge(data) {
  const j = data.critique?.judge;
  const ok = j && typeof j.sig === 'string' && j.sig !== '' && j.model === JUDGE_MODEL && j.bodyHash === bodyHash(data.body) && j.review;
  return ok ? j : null;
}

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
  const j = !data.approval && !ownerOnly(data) ? finalJudge(data) : null;
  if (j && (!peerReviewPassed(j) || JUDGE_DIMENSIONS.some((d) => !(j.scores?.[d] >= JUDGE_MIN_SCORE)))) return 'blocked: the independent judge held it back';
  return null;
}

/**
 * The items that can still post. A PR clears whole, so one dead half (judge, red check, conflict) kills every
 * item of the same PR; an expired item only kills itself.
 */
export function liveItems(items, nowMs) {
  const reasons = items.map((i) => deadReason(i, nowMs));
  const deadPrs = new Set(items.filter((i, k) => reasons[k] && !reasons[k].startsWith('expired') && i.pr?.number).map((i) => i.pr.number));
  // An owner-only item waits for the owner's own tick, which no sibling's judge verdict takes away.
  return items.filter((i, k) => !reasons[k] && !(i.pr?.number && deadPrs.has(i.pr.number) && !ownerOnly(i.data)));
}
