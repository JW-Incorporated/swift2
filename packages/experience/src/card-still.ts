import { hasDisplayablePhoto, isEraArtFallback, primaryImageRef, type ContentItem, type ImageRef } from './types';

/**
 * The still a feed card prints for a video — YouTube's own thumbnail. The one
 * poster URL: `VideoPoster` (the player's facade) and the card's fallback still
 * below both read it, so the two can never show different frames.
 */
export function youtubePosterUrl(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/**
 * True when a card has a video it does NOT play (another, newer card owns that
 * YouTube id — `inlineVideoMomentIds`) and no photo of its own. It would render
 * bare, so it shows the video's poster as a plain, non-playing image instead.
 */
export function needsPosterStill(item: ContentItem, ownsVideo: boolean): boolean {
  return !ownsVideo && !!item.video?.youtubeId && !hasDisplayablePhoto(item);
}

/**
 * The ONE answer to "what picture does this feed card show?" — null when the
 * card shows none of its own (it is text-only, or `imageHidden` because its
 * poster / player is about to render that footage). Order:
 *   1. the card's own first usable photo — even when it is a frame of a video
 *      another card plays; the frame is only hidden on the card that plays it;
 *   2. the poster of its own video, as a still (card does not own playback).
 * Every feed card with any photo or video resolves to a visual: a card that owns
 * its video renders it as the sibling poster, which is why `imageHidden` is the
 * only way to get null from a card that has media.
 */
export function feedCardStill(
  item: ContentItem,
  ownsVideo: boolean,
  imageHidden: boolean,
): ImageRef | undefined {
  return feedCardStills(item, ownsVideo, imageHidden)[0];
}

/**
 * Every still the card may show, best first; `feedCardStill` is its head. The
 * tail is what a card falls back to when the browser cannot load the head (a
 * dead or throttled URL): the card's other real photos in gallery order, then
 * the poster of a video it does not play. Era art is never a candidate.
 */
export function feedCardStills(
  item: ContentItem,
  ownsVideo: boolean,
  imageHidden: boolean,
): ImageRef[] {
  if (imageHidden) return [];
  const stills: ImageRef[] = [];
  const head = hasDisplayablePhoto(item) ? primaryImageRef(item) : undefined;
  if (head) stills.push(head, ...item.images.filter((i) => i !== head && !isEraArtFallback(i.url)));
  if (!ownsVideo && item.video?.youtubeId)
    stills.push({
      url: youtubePosterUrl(item.video.youtubeId),
      credit: item.video.title,
      kind: 'archival',
    });
  return stills;
}
