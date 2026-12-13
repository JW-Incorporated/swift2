// The one place that knows what the posting side wants: a finished piece as a reel queue item
// (docs/social/reels.md, "The queue item"). It never writes an approval.
import { addDays } from './plan.mjs';

/** TikTok joins when its sender and key are there (docs/social/reels.md, Switching on). */
export const TARGETS = ['instagram', 'facebook'];
const MAX_ID = 80;
/** First moment a piece may go out, UTC: late morning in New York for a dated one, so "today" is true everywhere in the States. */
const HOUR = { week: 'T17:00:00Z', 'on-this-day': 'T15:00:00Z', clue: 'T20:00:00Z', 'site-cut': 'T20:00:00Z' };
/** "Today" ends at midnight in New York. */
const DAY_ENDS = 'T04:00:00Z';

export const reelIdOf = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, MAX_ID).replace(/-$/, '');

export function queueItem({ candidate, choice, reel, facts, caption }, video) {
  const reelId = reelIdOf(reel.id);
  return {
    mediaKind: 'reel',
    reelId,
    targets: TARGETS,
    timing: candidate.timing,
    scheduledAt: candidate.date + HOUR[candidate.kind],
    ...(candidate.timing === 'dated' ? { expiresAt: addDays(candidate.date, 1) + DAY_ENDS } : {}),
    title: reel.title,
    body: caption.body,
    media: [`/social/library/reels/${reelId}.jpg`],
    video,
    onScreenText: [...reel.text].sort((a, b) => a.at - b.at).map(({ lines }) => lines.join(' ').replaceAll('*', '')),
    sources: facts.stories.map(({ id }) => id),
    campaign: `reel:${candidate.kind}`,
    why: `Made by the reel planner: ${candidate.kind}, told as "${choice.structure}".`,
  };
}
