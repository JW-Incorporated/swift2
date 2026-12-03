'use client';

import { useCallback, useState } from 'react';
import { feedCardStills } from '@swift2/experience';
import type { ContentItem, ImageRef } from '@swift2/experience';

/**
 * Walks a card's ordered stills (`feedCardStills`) past any that fail to load
 * in the browser. `still` is the first candidate whose URL has not failed on
 * this mount; `onError` marks it failed, so each URL is tried at most once and
 * a card whose every candidate fails gets `undefined` — the same no-image
 * layout as a card that never had a picture. State is local to the card.
 */
export function useStillFallback(stills: readonly ImageRef[]): {
  still: ImageRef | undefined;
  onError: () => void;
} {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const still = stills.find((s) => !failed.has(s.url));
  const url = still?.url;
  const onError = useCallback(() => {
    if (url === undefined) return;
    setFailed((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  }, [url]);
  return { still, onError };
}

/** The moment card's still with its load fallback: `feedCardStills` walked by `useStillFallback`. */
export function useCardStill(item: ContentItem, ownsVideo: boolean, hideImage: boolean) {
  return useStillFallback(feedCardStills(item, ownsVideo, hideImage));
}
