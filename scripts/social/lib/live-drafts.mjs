// Which held queue items / open draft PRs can still post. Tree's "held N/8" backlog used to count every open
// draft, so dead ones (expired, red checks, conflicting, refused by the judge) kept the calendar drafting
// switched off and nothing new was written. Dead drafts stay visible to the photo ledger and the duplicate
// checks; they just do not count as held. Pure: callers pass `now` and, for a PR draft, `pr` on the item.
import { isStaleDue } from './queue.mjs';
import { peerReviewPassed } from './peer-review.mjs';
import { ownerOnlyReel } from './owner-only-reels.mjs';

/** True when only the owner's own tick can clear this item, so the peer review does not decide it. */
const ownerOnly = (data) => data.claims !== undefined || Boolean(ownerOnlyReel(data));

/** Why this one item can never post on its own, or null. Does not look at its siblings. */
export function deadReason(item, nowMs) {
  const data = item?.data;
  if (!data) return null;
  const when = Date.parse(data.scheduledAt);
  if (Number.isFinite(when) && isStaleDue(data, new Date(nowMs))) return 'expired: past its 48h posting window';
  const pr = item.pr;
  if (pr?.failingChecks?.length) return `failed: ${pr.failingChecks.join(', ')} red on the PR`;
  if (pr?.mergeable === 'CONFLICTING') return 'unmergeable: the PR conflicts with main';
  if (!data.approval && data.critique?.judge && !ownerOnly(data) && !peerReviewPassed(data.critique.judge)) return 'blocked: the independent judge held it back';
  return null;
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
