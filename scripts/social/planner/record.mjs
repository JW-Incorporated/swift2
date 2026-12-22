// The one place that knows what the posting side wants: a finished piece as a reel queue item
// (docs/social/reels.md, "The queue item"). It never writes an approval.
import { FORMAT_NAMES } from './mix.mjs';
import { addDays } from './due.mjs';
import { filmBeats } from './film-beats.mjs';
import { madeWith, reelIdOf } from './memory.mjs';
import { plannedTargets } from '../lib/tiktok-rollout.mjs';
import { withYouTube } from '../lib/youtube-rollout.mjs';

/** Every piece goes here. TikTok joins by date (lib/tiktok-rollout.mjs), YouTube by its switch (lib/youtube-rollout.mjs). */
export const TARGETS = ['instagram', 'facebook'];
/** First moment a piece may go out, UTC: late morning in New York for a dated one, so "today" is true everywhere in the States. */
const HOUR = { week: 'T17:00:00Z', 'on-this-day': 'T15:00:00Z', clue: 'T20:00:00Z', 'site-cut': 'T20:00:00Z' };
/** "Today" ends at midnight in New York. */
const DAY_ENDS = 'T04:00:00Z';

/** Days a round-up may still go out. As "news" the posting side would drop it after two, before anybody approved it. */
const WEEK_LASTS = 4;
const endOf = ({ kind, date }) => addDays(date, kind === 'week' ? WEEK_LASTS : 1) + DAY_ENDS;

/** What our own pictures print: a card's label and headline, a print's credit, the two dates of a count. A photo that fills the screen prints nothing. */
const printed = ({ scene, label, credit, start, end, lines = [] } = {}) => (scene === 'drawn' ? [label, credit, start, end, lines.join(' ')].filter(Boolean).map((words) => [words.replace(/\s+/g, ' ')]) : []);
/** Every line in the video, in order, for the judge and for who approves it: the words laid over it and those in the pictures. */
const wordsShown = ({ text, shots, scenes }) => [...text, ...shots.flatMap(({ at, scene }) => printed(scenes[scene]).map((lines) => ({ at, lines })))]
  .sort((a, b) => a.at - b.at).map(({ lines }) => lines.join(' ').replaceAll('*', ''));

export function queueItem({ candidate, choice, reel, facts, caption, opening }, video, env = process.env) {
  const reelId = reelIdOf(reel.id);
  const scheduledAt = candidate.date + HOUR[candidate.kind];
  return {
    mediaKind: 'reel',
    reelId,
    // Without it the piece is measured but teaches the weekly mix nothing (docs/social/results.md).
    format: FORMAT_NAMES[candidate.kind],
    targets: plannedTargets(withYouTube(TARGETS, env), scheduledAt),
    timing: candidate.timing,
    scheduledAt,
    ...(candidate.timing === 'dated' ? { expiresAt: endOf(candidate) } : {}),
    title: reel.title,
    body: caption.body,
    media: [`/social/library/reels/${reelId}.jpg`],
    video,
    onScreenText: wordsShown(reel),
    // Shot by shot what the viewer sees, for the caption writer (captions/brief.mjs). The judge does not read it.
    film: filmBeats(reel, facts.stories),
    // What is on screen and nothing else. `facts.shown` is a film that shows no story at all (a run through the Clue Web).
    sources: facts.shown ?? [...(facts.clue ? [facts.clue.id] : []), ...facts.stories.map(({ id }) => id)],
    campaign: `reel:${candidate.kind}`,
    why: `Made by the reel planner: ${candidate.kind}, told as "${choice.structure}${choice.order ? `: ${choice.order}` : ''}".`,
    // What memory.mjs reads back, so the next pieces sound, look and begin another way.
    madeWith: madeWith({ candidate, choice, reel, opening }),
  };
}
