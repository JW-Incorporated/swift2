// How early a daily story has to be ready (docs/social/stories.md, "Approval"). Nobody approves a story by hand
// any more: the peer review clears it (docs/decisions.md 2026-12-17 and 2026-12-21). What still has to fit in before
// its end is the judge, the owner's hour to veto, the merge and the poster's next run. Until 2026-12-21 this file
// kept a whole day for the owner's tick, so a story the judge scored on its own day was thrown away.
import { bodyHash } from './judge-rubric.mjs';
import { PEER_REVIEW_HOLD_MINUTES } from './peer-veto.mjs';
import { judgedContent } from './reel-item.mjs';
import { isStoryItem } from './story-item.mjs';

/**
 * After the veto hour: the approval run waits up to 30 minutes for the build (social-tree-approve.yml), and the poster
 * comes by every 30 minutes, 40 at the longest (docs/social/stories.md). Two of its rounds, so one may be missed.
 */
export const MERGE_AND_SEND_MINUTES = 110;
/** From the judge's score to the last moment the story may be sent, in whole hours: the veto window of lib/peer-veto.mjs, then merge and sending. */
export const SEND_LEAD_HOURS = Math.ceil((PEER_REVIEW_HOLD_MINUTES + MERGE_AND_SEND_MINUTES) / 60);
/** The message waits for the judge: two runs, each started by a 14-minute sweep and allowed 20 minutes. */
export const JUDGE_HOURS = 2;

/**
 * Null, or why this story comes too late to be sent. The clock for the veto starts when the judge has scored it, so
 * that moment counts, and only before it the present one. A later check (the merge) therefore gives the same answer
 * as the first, and never refuses a story that was scored in time.
 */
export function lateStory(item, now) {
  if (!isStoryItem(item)) return null;
  const judge = item.critique?.judge;
  const judgedAt = judge?.bodyHash === bodyHash(judgedContent(item)) ? Date.parse(judge.at) : NaN;
  const hours = SEND_LEAD_HOURS + (Number.isNaN(judgedAt) ? JUDGE_HOURS : 0);
  const latest = Date.parse(item.expiresAt) - hours * 3_600_000;
  if ((Number.isNaN(judgedAt) ? now : judgedAt) <= latest) return null;
  return `it had to be ${Number.isNaN(judgedAt) ? 'drafted' : 'judged'} by ${new Date(latest).toISOString()}, ${hours} hours before its end, so that the hour for a veto and the poster's run still fit in`;
}
