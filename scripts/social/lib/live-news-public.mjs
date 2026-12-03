// Fallback source for Tree's live news input (#7377): the site's own public
// `/vault/live/<era>` route (apps/web/app/vault/live/[eraId]/route.ts), whose
// `items` come from the same `getCurrentItems` read the primary reader
// (../live-news.mjs) makes, server-side with the read and quality gates applied.
// Used when the primary reader has no items, e.g. on a runner without the
// NEXT_PUBLIC_SUPABASE_* env. Plain node, no workspace imports, so it works
// without tsx or `npm ci`. Never throws: any failure is `{ items: [], reason }`.
export const PUBLIC_LIVE_NEWS_URL = 'https://www.longlivets.com/vault/live/tloas';
const USER_AGENT = 'Mozilla/5.0 (compatible; draft-inputs/1.0)';

/**
 * The items a visitor can open: an id and headline, redline-cleared, not merged into
 * another row, unexpired. The route already applies these; repeating them means a
 * stale cached payload never offers a story the next render drops. Feed order is kept.
 */
export function visibleLiveItems(items, nowMs) {
  return items.filter((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || typeof item.headline !== 'string') return false;
    if (item.redlineOk !== true || item.mergedInto) return false;
    return !item.expiresAt || Date.parse(item.expiresAt) > nowMs;
  });
}

/**
 * Fetch (one retry) → the primary CLI's shape: `{ items: [{ id, storyId, headline, observedOn }], reason }`.
 * `fetchImpl` is injectable so tests never touch the network.
 */
export async function fetchPublicLiveItems({ fetchImpl = globalThis.fetch, nowMs = Date.now(), url = PUBLIC_LIVE_NEWS_URL, timeoutMs = 10_000, retries = 1 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { redirect: 'follow', headers: { accept: 'application/json', 'user-agent': USER_AGENT }, signal: globalThis.AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (!payload || !Array.isArray(payload.items)) throw new Error('unexpected response shape: no items array');
      const items = visibleLiveItems(payload.items, nowMs).map((i) => ({
        id: i.id,
        storyId: i.storyId ?? null,
        headline: i.headline,
        observedOn: i.observedOn ?? null,
      }));
      if (!items.length) return { items: [], reason: 'the public live feed returned no live stories (a failed read on the site looks the same, so this does not prove there is no news)' };
      return { items, reason: null };
    } catch (err) {
      lastError = err;
    }
  }
  const why = String(lastError?.message ?? lastError).split('\n')[0].slice(0, 120);
  return { items: [], reason: `the public live feed could not be read (${why})` };
}
