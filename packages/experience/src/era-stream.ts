// OS-032 — native era stream (docs/specs/2026-09-05-one-source-three-
// surfaces.md, Phase 3). This is the "golden view-model" builder: the exact
// sequence of steps `EraSection.tsx` runs client-side to turn one era's raw
// content into an ordered, renderable list. Extracting it here (rather than
// leaving the pipeline only inline in the web component) is what makes "the
// native renderer matches the web's section order" a property of shared code
// instead of two hand-kept-in-sync implementations (D2: two renderers, one
// headless core).
//
// This module does NOT decide card tiers on its own beyond what the pipeline
// already needs (`assignFeedTiers`/`withInlineVideoTiers`, imported
// unchanged from feed-tiers.ts) — it is the same ordering pipeline
// `EraSection.tsx` runs, factored into one callable so a second renderer
// (apps/mobile) gets it by construction, not by copying the component logic.
import type { ContentItem, VideoNote, Era } from './types';
import type { FilterId } from './filters';
import type { EraFeedEntry } from './feed-types';
import { mergeEraFeed, visibleFeed, inlineVideoMomentIds } from './era-feed';
import { spaceDoorways } from './space-doorways';
import { clusterSameDayMoments, type RenderFeedEntry } from './era-feed-clusters';
import { interleaveRecentVideo } from './media-interleave';
import { isWeekNewsPinned, streamExtraEntries } from './this-week-news';
import { assignFeedTiers, withInlineVideoTiers, type CardTier } from './feed-tiers';
import { needsPosterStill } from './card-still';

/**
 * Everything the pipeline needs beyond the era + its curated moments — every
 * caller (web today, native from this card) assembles this the same way
 * `EraSection.tsx` does: `videoFeed` from `eraVideoFeed`, `doorwayEntries`
 * from `threadDoorwaysForEra`/`eggDoorwaysForEra`, `liveEntries` from the
 * app's Stage 5 current-item feed (`useEraCurrentFeed`/`useCurrentItems`),
 * `imageHiddenFor` from the app's video-affordance rule
 * (`feedCardImageHidden` — kept an app concern since it reads
 * `hasRealPrimaryImage`/`youtubeFrameId`, which stay outside this
 * framework-free package deliberately, same boundary as
 * `content-item-provider.ts`).
 */
export interface EraStreamInputs<V extends VideoNote> {
  era: Era;
  items: ContentItem[];
  videoFeed: V[];
  doorwayEntries?: EraFeedEntry<V>[];
  liveEntries?: EraFeedEntry<V>[];
  filters: ReadonlySet<FilterId>;
  /** Whether a feed card's photo must not render, given whether it owns its video's player (video-affordance rule) — see `EraStreamInputs` doc. Asked here, after ownership is known. */
  imageHiddenFor?: (item: ContentItem, ownsVideo: boolean) => boolean;
  /** Clock for the "This week's news" window (live items inside it are pinned, not streamed). Defaults to `Date.now()`. */
  nowMs?: number;
  /** Clock for the media-aware 7-day interleave (media-interleave.ts). Separate from `nowMs` on purpose: leave it undefined for pure recency (SSR, first client render, snapshots) and set it only after mount, so hydration never sees a clock-dependent order. */
  interleaveNowMs?: number;
}

/** Everything a renderer needs to draw one era section, in final render order. */
export interface EraStreamViewModel<V extends VideoNote> {
  era: Era;
  /** The exact cards to render, in order — clusters already folded in. */
  entries: RenderFeedEntry<V>[];
  /** Card silhouette per moment id (`EraFeedList`'s `tiers` prop). */
  tiers: Map<string, CardTier>;
  /** Moment ids that own their embedded video's inline player (`EraFeedList`'s `videoOwnerIds`). */
  videoOwnerIds: Set<string>;
  /** Moment ids whose feed-card photo must not render. Derived from `imageHiddenFor` and the owners below; it travels with the view-model so a renderer never has to thread a fourth argument. */
  imageHiddenIds: ReadonlySet<string>;
}

/**
 * The single merge both renderers run: merge -> space doorways, over the
 * unfiltered feed (pure recency; the media interleave runs later, over the
 * rendered cards — see buildEraStreamViewModel).
 */
export function mergeEraStreamFeed<V extends VideoNote>(
  inputs: Pick<EraStreamInputs<V>, 'items' | 'videoFeed' | 'doorwayEntries' | 'liveEntries' | 'nowMs'> & {
    era: Pick<Era, 'start' | 'end'>;
    filters?: ReadonlySet<FilterId>;
  },
): EraFeedEntry<V>[] {
  const { era, items, videoFeed, doorwayEntries = [], liveEntries = [], nowMs = Date.now() } = inputs;
  const extras = streamExtraEntries(doorwayEntries, liveEntries, nowMs, isWeekNewsPinned(inputs.filters));
  return spaceDoorways(mergeEraFeed(items, videoFeed, era.start, era.end, extras));
}

/**
 * Builds the ordered, tiered render list for one era — the same sequence
 * `EraSection.tsx` runs: merge (`mergeEraFeed`) → space doorways
 * (`spaceDoorways`) → filter (`visibleFeed`) → cluster same-day moments
 * (`clusterSameDayMoments`) → optional 7-day video interleave
 * (`interleaveRecentVideo`, rendered cards, only when `interleaveNowMs` is set) for the entries; and, over the filtered
 * moments-only subset, ownership (`inlineVideoMomentIds`) → tiers
 * (`assignFeedTiers` floored by `withInlineVideoTiers`) for the map every
 * card kind besides `moment` ignores.
 *
 * Pure and framework-free: no rendering, no React, so both apps/web and
 * apps/mobile can call it and are, by construction, looking at the same
 * list in the same order — the OS-032 "done when" ("golden view-model →
 * rendered list matches the web's section order for three eras").
 */
export function buildEraStreamViewModel<V extends VideoNote>(
  inputs: EraStreamInputs<V>,
): EraStreamViewModel<V> {
  const { era, filters, imageHiddenFor } = inputs;

  const mergedFeed = mergeEraStreamFeed(inputs);
  const feedEntries = visibleFeed(mergedFeed, filters);
  const clustered = clusterSameDayMoments(feedEntries);
  const entries =
    inputs.interleaveNowMs === undefined
      ? clustered
      : interleaveRecentVideo(clustered, inputs.interleaveNowMs);

  const visible = feedEntries.flatMap((e) => (e.kind === 'moment' ? [e.item] : []));
  const videoOwnerIds = inlineVideoMomentIds(visible);
  const imageHiddenIds: ReadonlySet<string> = new Set(
    visible.filter((i) => imageHiddenFor?.(i, videoOwnerIds.has(i.id))).map((i) => i.id),
  );
  // Mirrors EraSection.tsx's `tierlessImageIds`: hidden-image moments that
  // don't own their own embed lose the score-derived tier floor a poster
  // would otherwise earn them (see feed-tiers.ts / video-affordance.ts).
  const tierlessImageIds = new Set(
    [...imageHiddenIds].filter((id) => !videoOwnerIds.has(id)),
  );
  // A card that defers its video and has no photo renders the video's poster as
  // a still (card-still.ts), so it gets the same `media` floor as a playing card.
  const stillIds = new Set(visible.filter((i) => needsPosterStill(i, videoOwnerIds.has(i.id))).map((i) => i.id));
  const tiers = withInlineVideoTiers(assignFeedTiers(visible, tierlessImageIds), new Set([...videoOwnerIds, ...stillIds]));

  return { era, entries, tiers, videoOwnerIds, imageHiddenIds };
}
