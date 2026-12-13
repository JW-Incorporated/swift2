// The story slot of the poster (docs/social/stories.md): what differs from the reel lane
// (lib/reel-lane.mjs), which does the sending.
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { loadArchive } from '../links/stories.mjs';
import { downloadSlides } from './carousel-lane.mjs';
import { readPosted, storyIssues } from './story-facts.mjs';
import { isStoryItem, STORY_KIND } from './story-item.mjs';

/** strategy-params can ask for less, never for more. One a day also follows from the record name. */
export const STORY_HARD_MAX = { perDay: 1, perWeek: 7 };
export const storiesEnabled = (env, params) => env.SOCIAL_STORIES_ENABLED === 'true' && params.media.allowedKinds.includes(STORY_KIND);

export const storyFormat = ({ root, archive = () => loadArchive(SEED_ROOT) }) => ({
  noun: 'story',
  owns: isStoryItem,
  idOf: (item) => item.pieceId,
  enabled: storiesEnabled,
  off: 'daily stories are switched off (SOCIAL_STORIES_ENABLED and media.allowedKinds in social/strategy-params.json must both allow them). Left in the queue until the end of its day.',
  perDay: () => STORY_HARD_MAX.perDay,
  perWeek: (params) => Math.min(Math.max(0, params.stories.maxPerPlatformPerWeek), STORY_HARD_MAX.perWeek),
  async load(item) {
    const issues = storyIssues(item, { archive: await archive(), posted: readPosted(root) });
    if (issues.length) throw Object.assign(new Error(`something changed after the approval: ${issues.join('; ')}`), { code: 'CHANGED' });
    return downloadSlides(item);
  },
  withFile: (_bytes, send) => send(null),
});
