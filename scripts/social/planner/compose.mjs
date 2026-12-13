// One piece from one candidate: the timeline, its words and its caption, gated. A candidate that
// cannot pass is not repaired here; the next one is taken.
import { reelFindings } from '../studio/check-reel.mjs';
import { REEL_SECONDS } from '../studio/schema.mjs';
import { checkCaption, writeCaption } from './captions.mjs';
import * as clueFile from './formats/clue-file.mjs';
import * as onThisDay from './formats/on-this-day.mjs';
import * as siteCut from './formats/site-cut.mjs';
import * as week from './formats/week.mjs';
import { moodFrames, trackName } from './music.mjs';
import { drawnFindings } from './scenes.mjs';
import { gateScreen, pictureFaults } from './words-gate.mjs';

export const FORMATS = { [onThisDay.KIND]: onThisDay, [week.KIND]: week, [clueFile.KIND]: clueFile, [siteCut.KIND]: siteCut };
/** Moods that suit each format, in no order; the plan picks by what was used last. */
export const MOODS_FOR = {
  'on-this-day': ['late-train', 'lantern', 'music-box', 'porchlight', 'mirrorball', 'neon-drive'],
  week: ['front-row', 'daylight', 'mirrorball', 'neon-drive'],
  clue: ['neon-drive', 'late-train', 'lantern', 'music-box'],
  'site-cut': ['mirrorball', 'daylight', 'front-row', 'porchlight', 'neon-drive', 'late-train'],
};
export const openingOf = (candidate, structure, order) => FORMATS[candidate.kind].OPENINGS?.[structure] ?? FORMATS[candidate.kind].openingFor(candidate, structure, order);

/** The track for a piece: as long as it needs, in whole bars. Null when that is longer than a reel may run. */
export function trackFor(candidate, structure, { mood, key, loop, seed, order }) {
  const perBeat = moodFrames(mood) / 30;
  const need = FORMATS[candidate.kind].beatsNeeded(candidate, perBeat, structure, order);
  const beats = Math.ceil(Math.max(need, REEL_SECONDS.min / perBeat) / 4) * 4;
  return beats * perBeat > REEL_SECONDS.max || beats > 64 ? null : trackName({ mood, key, loop, seed, beats });
}

/** `{ reel, said, facts, caption }` or throws with every reason it may not be made. */
export async function composePiece(candidate, choice, { looksAt, archive }) {
  const track = trackFor(candidate, choice.structure, choice);
  if (!track) throw new Error('it would run too long');
  const { reel, said, facts } = FORMATS[candidate.kind].build(candidate, { ...choice, track }, looksAt);
  const caption = writeCaption({ candidate, feeling: choice.feeling, ask: choice.ask, sign: choice.sign, question: choice.question, facts });
  const found = [
    ...gateScreen(said, facts),
    ...pictureFaults(reel, facts),
    ...Object.entries(reel.scenes).filter(([, s]) => s.scene === 'drawn').flatMap(([name, s]) => drawnFindings(s, name)),
    ...reelFindings(reel, archive),
    ...(await checkCaption(caption, facts, { name: candidate.key })),
  ];
  if (found.length) throw new Error(found.join('; '));
  return { reel, said, facts, caption };
}
