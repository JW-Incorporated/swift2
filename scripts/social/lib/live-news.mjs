// The live-news stories production shows right now, for Tree's `launch:news-surface`
// beats (#7377): an `/?item=<id>` link needs a real live story id, and no committed
// file holds one. Read from the same public route the reader itself fetches
// (`/vault/live/tloas`, apps/web/app/vault/live/[eraId]/route.ts). Never throws: any
// failure is `{ error, stories: [] }`, so a fetch problem can only cost the beat.
export const LIVE_NEWS_URL = 'https://www.longlivets.com/vault/live/tloas';
export const LIVE_NEWS_MAX = 12;
const TIMEOUT_MS = 10_000;
const USER_AGENT = 'Mozilla/5.0 (compatible; draft-inputs/1.0)';

/**
 * The items a visitor can see and open. The route already serves only rows that
 * pass getCurrentItems' filters (packages/core/src/knowledge/client.ts:114-141:
 * redline_ok, unexpired, not promoted/merged/retracted, the quality gate); this
 * repeats the ones a payload can show — redlineOk, expiresAt, mergedInto, one
 * entry per id (collapseMergedDuplicates, packages/experience/src/current-feed.ts:69)
 * — so a stale cached payload never offers a story the next render drops.
 */
export function visibleLiveItems(items, nowMs) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || typeof item.headline !== 'string' || seen.has(item.id)) return false;
    if (item.redlineOk !== true || item.mergedInto) return false;
    if (item.expiresAt && !(Date.parse(item.expiresAt) > nowMs)) return false;
    seen.add(item.id);
    return true;
  });
}

/** The `liveNews` block from a parsed `/vault/live/<era>` payload; throws on an unexpected shape. */
export function liveNewsBlock(payload, { nowMs, fetchedAt, source = LIVE_NEWS_URL, max = LIVE_NEWS_MAX }) {
  if (!payload || !Array.isArray(payload.items)) throw new Error('unexpected response shape: no items array');
  const shown = visibleLiveItems(payload.items, nowMs);
  const newest = [...shown].sort((a, b) => String(b.observedOn ?? '').localeCompare(String(a.observedOn ?? '')) || a.id.localeCompare(b.id));
  return {
    fetchedAt,
    source,
    count: shown.length,
    stories: newest.slice(0, max).map((item) => ({
      id: item.id,
      headline: item.headline,
      observedOn: item.observedOn ?? null,
      category: item.category ?? null,
      sourceTier: item.sourceTier ?? null,
      hasImage: Boolean(item.imageUrl),
      link: `/?item=${item.id}`,
    })),
  };
}

/** Fetch (one retry) and shape the block; `fetchImpl` is injectable so tests never touch the network. */
export async function fetchLiveNews({ fetchImpl = globalThis.fetch, now = () => new Date(), url = LIVE_NEWS_URL, timeoutMs = TIMEOUT_MS, retries = 1 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetchImpl(url, { redirect: 'follow', headers: { accept: 'application/json', 'user-agent': USER_AGENT }, signal: globalThis.AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const at = now();
      return liveNewsBlock(payload, { nowMs: at.getTime(), fetchedAt: at.toISOString(), source: url });
    } catch (err) {
      lastError = err;
    }
  }
  const reason = String(lastError?.message ?? lastError).split('\n')[0].slice(0, 160);
  return { error: `live news could not be read from ${url} (${reason}); no live story id is available, so defer the beat and never guess one`, stories: [] };
}

/** One job-log line for the block. */
export function summarizeLiveNews(liveNews) {
  return liveNews.error
    ? `  ! live news: ${liveNews.error}`
    : `  live news: ${liveNews.count} shown on production as of ${liveNews.fetchedAt}; newest ${liveNews.stories.length} offered with /?item= links`;
}
