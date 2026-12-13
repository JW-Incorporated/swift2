// Everything that can be said about a timeline without filming it. A planner
// runs this on its own draft; the renderer runs it before opening a browser.
import { auditText } from './audit.mjs';
import { TRACKS, beatSeconds } from './music/tracks.mjs';
import { timelineFindings } from './schema.mjs';
import { storyFindings } from './stories.mjs';
import { SAFE } from './timeline.mjs';

/** Findings for a timeline against the archive (archive.mjs loadArchive()); `[]` when it may be filmed. */
export function reelFindings(reel, archive) {
  const found = timelineFindings(reel);
  if (found.length) return found;
  return [
    ...storyFindings(reel, archive),
    ...auditText(reel, { perBeat: beatSeconds(TRACKS[reel.track]), safe: SAFE }),
  ];
}
