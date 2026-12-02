import { deepLinkTarget } from '@swift2/experience';
import type { CurrentItem } from '@swift2/shared';

/** The live item a `?item=<id>` link names, or null (no `?item=`, or the id is not in `items`). */
export function liveItemForDeepLink(href: string | undefined, items: readonly CurrentItem[]): CurrentItem | null {
  if (href === undefined) return null;
  let search: string;
  try {
    search = new URL(href).search;
  } catch {
    return null;
  }
  const target = deepLinkTarget(search, []);
  if (target?.kind !== 'item') return null;
  return items.find((i) => i.id === target.id) ?? null;
}

const DEEP_LINK_KEYS = ['item', 'song', 'guide', 'theories', 'lens', 'mode', 'era'];

/**
 * Drops every consumed deep-link key from the address bar (replaceState, no
 * new history entry), preserving unrelated params and the hash. Shared by the
 * store's one-time `?item=`/`?lens=`/... read and the live-item resolution
 * (`use-era-current-feed.ts`), so both clean the URL identically. State is
 * passed WITHOUT Next's __NA / internals-tree markers — carrying them takes
 * Next's bypass branch and desyncs the router; Next re-adds them from the
 * current entry. Best-effort: never throws.
 */
export function stripDeepLinkParams(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of DEEP_LINK_KEYS) params.delete(key);
    const rest = params.toString();
    const ours = { ...(window.history.state as Record<string, unknown> | null) };
    delete ours.__NA;
    delete ours.__PRIVATE_NEXTJS_INTERNALS_TREE;
    window.history.replaceState(
      window.history.state === null ? null : ours,
      '',
      window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash,
    );
  } catch {
    // Address-bar cleanup is best-effort.
  }
}
