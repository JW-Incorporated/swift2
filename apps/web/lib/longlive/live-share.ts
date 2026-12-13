import { unstable_cache } from 'next/cache';
import { CURRENT_ERA_ID } from '@swift2/experience';
import { isAllowlistedImageHost, type CurrentItemStatus } from '@swift2/shared';
import { loadCurrentItems } from '@/lib/current';
import { getContentItemByIdOrSlug } from '@/lib/longlive/content';
import { liveItemShareTarget, resolveShareTarget, type ShareParams, type ShareTarget } from './share-target';

export interface LiveShareItem {
  id: string;
  headline: string;
  summary: string;
  status: CurrentItemStatus;
  imageUrl?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOOKUP_TIMEOUT_MS = 3000;

/** The era feed the reader itself shows (`/vault/live/<current era>`), cut down
 * to the fields a link preview needs. Same 15-minute window as that route. */
export const loadLiveShareItems = unstable_cache(
  async (): Promise<LiveShareItem[]> => {
    const items = await loadCurrentItems(CURRENT_ERA_ID);
    return items.map((i) => ({ id: i.id, headline: i.headline, summary: i.summary, status: i.status, imageUrl: i.imageUrl }));
  },
  ['live-share-items-v2'],
  { revalidate: 900 },
);

/** Some rows store the HTML entity for `&`; decode it, then require https on an allowlisted host. */
export function safeShareImage(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const decoded = raw.replace(/&#0*38;|&amp;/gi, '&');
  try {
    const url = new URL(decoded);
    return url.protocol === 'https:' && isAllowlistedImageHost(decoded) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('live share lookup timed out')), LOOKUP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `resolveShareTarget` plus live news: an `?item=<uuid>` that is not a static
 * vault id is looked up in the current era's live feed. Any failure, timeout or
 * unknown id returns exactly what `resolveShareTarget` would have.
 */
export async function resolveShareTargetWithLive(
  params: ShareParams,
  loadItems: () => Promise<LiveShareItem[]> = loadLiveShareItems,
): Promise<ShareTarget | null> {
  const id = params.item;
  if (id && UUID.test(id) && !getContentItemByIdOrSlug(id)) {
    try {
      const found = (await withTimeout(loadItems())).find((i) => i.id === id);
      if (found && found.headline.trim()) return liveItemShareTarget(found, safeShareImage(found.imageUrl));
    } catch {
      // fall through to the generic metadata
    }
  }
  return resolveShareTarget(params);
}
