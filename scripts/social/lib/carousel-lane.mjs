// The carousel slot of the poster (docs/social/carousels.md). The rules of sending
// are the reel lane's (lib/reel-lane.mjs); this says only what differs: its own
// switch, its own limits per day and week, and what is proven right before sending.
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { loadArchive } from '../links/stories.mjs';
import { CAROUSEL_KIND, isCarouselItem } from './carousel-item.mjs';
import { carouselFactIssues } from './carousel-facts.mjs';
import { changed, downloadSlides } from './carousel-pictures.mjs';

export { assertApproved, downloadSlides } from './carousel-pictures.mjs';

/** strategy-params can ask for less, never for more. */
export const CAROUSEL_HARD_MAX = { perDay: 1, perWeek: 2 };

export const carouselsEnabled = (env, params) => env.SOCIAL_CAROUSEL_ENABLED === 'true' && params.media.allowedKinds.includes(CAROUSEL_KIND);
export const carouselFormat = ({ archive = () => loadArchive(SEED_ROOT) } = {}) => ({
  noun: 'carousel',
  owns: isCarouselItem,
  idOf: (item) => item.pieceId,
  enabled: carouselsEnabled,
  off: 'carousels are switched off (SOCIAL_CAROUSEL_ENABLED and media.allowedKinds in social/strategy-params.json must both allow them). Left in the queue.',
  perDay: () => CAROUSEL_HARD_MAX.perDay,
  perWeek: (params) => Math.min(Math.max(0, params.carousels.maxPerPlatformPerWeek), CAROUSEL_HARD_MAX.perWeek),
  /** The approval can be days old, so the stories are read again: withdrawn or corrected means not sent. */
  async load(item) {
    const issues = carouselFactIssues(item, await archive());
    if (issues.length) throw changed(`a story changed after the approval: ${issues.join('; ')}`);
    return downloadSlides(item);
  },
  withFile: (_bytes, send) => send(null),
});
