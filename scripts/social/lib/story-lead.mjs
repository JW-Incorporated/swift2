// How early a daily story has to be ready (docs/social/stories.md, "Approval"). The owner approves
// every story himself, an approval after its end is worthless, and the end of an "On this day" is
// 8 in the morning for him. So its message reaches him a whole day before that end.
import { bodyHash } from './judge-rubric.mjs';
import { judgedContent } from './reel-item.mjs';
import { isStoryItem } from './story-item.mjs';

/** From his message to the last moment the story may be sent. */
export const APPROVAL_LEAD_HOURS = 24;
/** The message waits for the judge: two runs, each started by a 14-minute sweep and allowed 20 minutes. */
export const JUDGE_HOURS = 2;

/**
 * Null, or why this story comes too late to be approved. The message goes out when the judge has scored it, so
 * that moment counts, and only before it the present one. A later check (his ✅, the merge) therefore gives the
 * same answer as the first, and never refuses a story that reached him in time.
 */
export function lateStory(item, now) {
  if (!isStoryItem(item)) return null;
  const judge = item.critique?.judge;
  const judgedAt = judge?.bodyHash === bodyHash(judgedContent(item)) ? Date.parse(judge.at) : NaN;
  const hours = APPROVAL_LEAD_HOURS + (Number.isNaN(judgedAt) ? JUDGE_HOURS : 0);
  const latest = Date.parse(item.expiresAt) - hours * 3_600_000;
  if ((Number.isNaN(judgedAt) ? now : judgedAt) <= latest) return null;
  return `it had to be ${Number.isNaN(judgedAt) ? 'drafted' : 'judged'} by ${new Date(latest).toISOString()}, ${hours} hours before its end, so that the owner has a day to approve it`;
}
