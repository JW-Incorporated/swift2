// The carousel slot of the poster (docs/social/carousels.md). The rules of sending
// are the reel lane's (lib/reel-lane.mjs); this says only what differs: its own
// switch, its own limits per day and week, and what is proven right before sending.
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { loadArchive } from '../links/stories.mjs';
import { CAROUSEL_KIND, isCarouselItem } from './carousel-item.mjs';
import { carouselFactIssues } from './carousel-facts.mjs';
import { mediaUrlFor } from './queue.mjs';
import { sha256 } from './reel-store.mjs';

/** strategy-params can ask for less, never for more. */
export const CAROUSEL_HARD_MAX = { perDay: 1, perWeek: 2 };

export const carouselsEnabled = (env, params) => env.SOCIAL_CAROUSEL_ENABLED === 'true' && params.media.allowedKinds.includes(CAROUSEL_KIND);
const changed = (message) => Object.assign(new Error(message), { code: 'CHANGED' });

/** Throws CHANGED when `pictures` are not the approved ones. */
export function assertApproved(item, pictures) {
  for (const [i, { sha256: hash, bytes }] of item.slides.entries()) {
    if (pictures[i]?.length !== bytes || sha256(pictures[i]) !== hash) throw changed(`slide ${i + 1} is not the approved picture`);
  }
  return pictures;
}

/** Every slide from the very address Meta will read, proven to be the approved one. */
export async function downloadSlides(item) {
  const read = () => Promise.all(item.media.map(async (media) => {
    const res = await fetch(mediaUrlFor(media), { signal: globalThis.AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${media} could not be downloaded (HTTP ${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }));
  // A cut-off answer also looks like another file, and CHANGED is final: look twice.
  return assertApproved(item, await read().then((p) => assertApproved(item, p)).catch((err) => (err.code === 'CHANGED' ? read() : Promise.reject(err))));
}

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
