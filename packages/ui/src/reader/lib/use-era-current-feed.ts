'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurrentItem } from '@swift2/shared';
import { CURRENT_ERA_ID, currentFeedEntries, thisWeekNewsItems, type EraFeedEntry } from '@swift2/experience';
import type { PlayableVideoNote } from '@swift2/content-enrichment';
import { useHost } from '../../host/context';
import { liveItemForDeepLink, stripDeepLinkParams } from './deep-link-url';

/**
 * PLAN.md Stage 5 — the live-item slice of one `EraSection`'s wiring: builds
 * this era's `current` `EraFeedEntry` list (empty for every era but the
 * current one — `currentItems` is only ever non-empty for `CURRENT_ERA_ID`,
 * see `EraStream.tsx`) and owns the locally-scoped "which live item is
 * open" overlay state (see `CurrentItemDetail.tsx`'s header doc for why
 * it's local, not the shared store). Split out of `EraSection.tsx` to keep
 * that file under the 300-line cap (MAP.md).
 *
 * Also the live half of the `?item=` deep link: the store resolves the id as
 * a vault item / video slug on mount and leaves the URL alone when neither
 * matches; once the live feed first arrives, an id that names one of its
 * items opens that item's sheet and cleans the URL the way the vault path
 * does. An id that is not in the feed is left as is, quietly.
 */
export function useEraCurrentFeed(
  eraId: string,
  eraStart: string,
  eraEnd: string,
  currentItems: CurrentItem[],
): {
  liveEntries: EraFeedEntry<PlayableVideoNote>[];
  openCurrentItem: CurrentItem | null;
  setOpenCurrentItem: (item: CurrentItem | null) => void;
  nowMs: number;
  /** Items for the pinned "This week's news" section (empty off the current era). */
  weekItems: CurrentItem[];
} {
  const liveEntries = useMemo(
    () =>
      eraId === CURRENT_ERA_ID ? currentFeedEntries<PlayableVideoNote>(currentItems, eraStart, eraEnd) : [],
    [eraId, eraStart, eraEnd, currentItems],
  );
  const [openCurrentItem, setOpenCurrentItem] = useState<CurrentItem | null>(null);
  const [nowMs] = useState(() => Date.now());
  const weekItems = useMemo(
    () => (eraId === CURRENT_ERA_ID ? thisWeekNewsItems(currentItems, nowMs) : []),
    [eraId, currentItems, nowMs],
  );
  const currentUrl = useHost().currentUrl;
  const deepLinkTried = useRef(false);
  useEffect(() => {
    if (eraId !== CURRENT_ERA_ID || currentItems.length === 0 || deepLinkTried.current) return;
    deepLinkTried.current = true;
    const href = currentUrl?.() ?? (typeof window !== 'undefined' ? window.location.href : undefined);
    const item = liveItemForDeepLink(href, currentItems);
    if (!item) return;
    if (typeof window !== 'undefined' && window.location.search) stripDeepLinkParams();
    setOpenCurrentItem(item);
  }, [eraId, currentItems, currentUrl]);
  return { liveEntries, openCurrentItem, setOpenCurrentItem, nowMs, weekItems };
}
