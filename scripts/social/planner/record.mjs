// The one place that knows what the posting side wants: a finished piece as a reel queue item
// (docs/social/reels.md, "The queue item"). It never writes an approval.
import { FORMAT_NAMES } from './mix.mjs';
import { addDays } from './due.mjs';
import { madeWith, reelIdOf } from './memory.mjs';

/** TikTok joins when its sender and key are there (docs/social/reels.md, Switching on). */
export const TARGETS = ['instagram', 'facebook'];
/** First moment a piece may go out, UTC: late morning in New York for a dated one, so "today" is true everywhere in the States. */
const HOUR = { week: 'T17:00:00Z', 'on-this-day': 'T15:00:00Z', clue: 'T20:00:00Z', 'site-cut': 'T20:00:00Z' };
/** "Today" ends at midnight in New York. */
const DAY_ENDS = 'T04:00:00Z';

/** Days a round-up may still go out. As "news" the posting side would drop it after two, before anybody approved it. */
const WEEK_LASTS = 4;
const endOf = ({ kind, date }) => addDays(date, kind === 'week' ? WEEK_LASTS : 1) + DAY_ENDS;

/** Every line in the video, in order: the words laid over it, and those a round-up's cards carry in the picture. */
const wordsShown = ({ text, shots, scenes }) => [...text, ...shots.flatMap(({ at, scene }) => (scenes[scene]?.kind === 'card' ? [{ at, lines: [scenes[scene].label] }, { at, lines: scenes[scene].lines }] : []))]
  .sort((a, b) => a.at - b.at).map(({ lines }) => lines.join(' ').replaceAll('*', ''));

export function queueItem({ candidate, choice, reel, facts, caption, opening }, video) {
  const reelId = reelIdOf(reel.id);
  return {
    mediaKind: 'reel',
    reelId,
    // Without it the piece is measured but teaches the weekly mix nothing (docs/social/results.md).
    format: FORMAT_NAMES[candidate.kind],
    targets: TARGETS,
    timing: candidate.timing,
    scheduledAt: candidate.date + HOUR[candidate.kind],
    ...(candidate.timing === 'dated' ? { expiresAt: endOf(candidate) } : {}),
    title: reel.title,
    body: caption.body,
    media: [`/social/library/reels/${reelId}.jpg`],
    video,
    onScreenText: wordsShown(reel),
    sources: [...(facts.clue ? [facts.clue.id] : []), ...facts.stories.map(({ id }) => id)],
    campaign: `reel:${candidate.kind}`,
    why: `Made by the reel planner: ${candidate.kind}, told as "${choice.structure}${choice.order ? `: ${choice.order}` : ''}".`,
    // What memory.mjs reads back, so the next pieces sound, look and begin another way.
    madeWith: madeWith({ candidate, choice, reel, opening }),
  };
}
