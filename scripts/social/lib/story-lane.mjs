// The story slot of the poster (docs/social/stories.md): what differs from the carousel's
// (lib/carousel-lane.mjs). The reel lane (lib/reel-lane.mjs) does the sending.
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { loadArchive } from '../links/stories.mjs';
import { carouselFormat, downloadSlides } from './carousel-lane.mjs';
import { storyIssues } from './story-facts.mjs';
import { isStoryItem, STORY_KIND } from './story-item.mjs';

export const storyFormat = ({ archive = () => loadArchive(SEED_ROOT) } = {}) => ({
  ...carouselFormat(),
  noun: 'story',
  owns: isStoryItem,
  enabled: (env, params) => env.SOCIAL_STORIES_ENABLED === 'true' && params.media.allowedKinds.includes(STORY_KIND),
  off: 'daily stories are switched off (SOCIAL_STORIES_ENABLED and media.allowedKinds in social/strategy-params.json must both allow them). Left in the queue until the end of its day.',
  /** It counts for the day it is for, not for the day it was settled on, and is given up when that day ends. */
  oneDay: true,
  /** No caption to look for, and the list may lag: not listed counts only when a look this much later says so too. */
  lookAgainMinutes: 30,
  perWeek: (params) => Math.min(Math.max(0, params.stories.maxPerPlatformPerWeek), 7), // can ask for less, never for more
  async load(item) {
    const issues = storyIssues(item, { archive: await archive() });
    if (issues.length) throw Object.assign(new Error(`something changed after the approval: ${issues.join('; ')}`), { code: 'CHANGED' });
    return downloadSlides(item);
  },
});
