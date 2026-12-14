// Everything that can be said about a timeline without filming it. A planner
// runs this on its own draft; the renderer runs it before opening a browser.
import { auditText } from './audit.mjs';
import { exceptionFor, excusedArchive } from './by-hand.mjs';
import { SAFE } from './camera.mjs';
import { TRACKS, beatSeconds } from './music/tracks.mjs';
import { timelineFindings } from './schema.mjs';
import { storyFindings } from './stories.mjs';

/**
 * Findings for a timeline against the archive (archive.mjs loadArchive()); `[]` when it may be filmed. `byHand`
 * is for render-reel.mjs --by-hand alone: the planner never passes it, so it can never make such a reel.
 */
export function reelFindings(reel, archive, { byHand = false } = {}) {
  const found = timelineFindings(reel);
  if (found.length) return found;
  const exception = byHand ? exceptionFor(reel.id) : null;
  return [
    ...storyFindings(reel, exception ? excusedArchive(reel.id, archive) : archive, { byHand }),
    ...auditText(reel, {
      perBeat: beatSeconds(TRACKS[reel.track]),
      safe: SAFE,
      lifted: exception?.lifted,
    }),
  ];
}
