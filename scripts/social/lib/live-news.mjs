// Pure shaping of the site's live news rows for Tree's daily-draft inputs
// (issue #7377). I/O lives in ../live-news.mjs, which reads `current_item`
// through the same public path the website reads.
//
// WHY: a `launch:news-surface` beat has to link one real live story
// (`/?item=<current_item id>`), and before this the pre-compute carried no
// live-story data at all — so the 2026-12-03 day-0 beat went undrafted
// because nothing in the repo lists the current rows. Grouping is by
// `storyId`, the column the clusterer writes (packages/shared/src/news/
// cluster.ts), so several live updates of ONE story surface as one linkable
// story with its own `liveCount`, never as duplicates.

/** Stories handed to the model — a shortlist, not the feed. */
export const LIVE_NEWS_MAX = 5;
const HEADLINE_MAX = 140;

/** Newest first; ties keep the caller's order (`getCurrentItems` is already observed_on desc). */
const byNewest = (a, b) => String(b.observedOn ?? '').localeCompare(String(a.observedOn ?? ''));

/**
 * `current_item` rows (as `{ id, storyId, headline, observedOn }`) → one entry per live
 * story, newest first, capped at `max`:
 * `{ id, headline, observedOn, liveCount, deepLink, storyId? }`.
 *
 * `id` is the row a `/?item=` link names (the newest row of the story, which is what the
 * reader opens); `liveCount` is how many live rows that story has. A row with no id or no
 * headline is dropped rather than surfaced half-formed — the drafter must never be handed
 * a link it cannot build or a story it cannot name.
 */
export function liveNewsStories(items, { max = LIVE_NEWS_MAX } = {}) {
  const byStory = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const id = typeof item?.id === 'string' && item.id ? item.id : null;
    const headline = typeof item?.headline === 'string' ? item.headline.trim() : '';
    if (!id || !headline) continue;
    const key = typeof item.storyId === 'string' && item.storyId ? item.storyId : id;
    const seen = byStory.get(key);
    if (seen) {
      seen.liveCount += 1;
      continue;
    }
    byStory.set(key, {
      id,
      ...(key === id ? {} : { storyId: key }),
      headline: headline.slice(0, HEADLINE_MAX),
      observedOn: typeof item.observedOn === 'string' ? item.observedOn : null,
      liveCount: 1,
      deepLink: `/?item=${encodeURIComponent(id)}`,
    });
  }
  return [...byStory.values()].sort(byNewest).slice(0, max);
}

const NOT_READ = 'live news was NOT read in this run — do not link a /?item= story and do not assert one is live';
const NONE_LIVE = 'no live news story is on the site right now — do not link a /?item= story and do not assert one is live';

/**
 * `{ stories, reason }` for the inputs. `reason` is null exactly when there is at least one
 * story; otherwise it SAYS WHY in words the model can act on (not read / read but empty /
 * the reader's own failure), because an empty array alone reads the same as "no news today"
 * and would have the drafter invent a link.
 */
export function liveNewsSection(liveNews) {
  const stories = liveNewsStories(liveNews?.items);
  if (stories.length) return { stories, reason: null };
  if (liveNews === null || liveNews === undefined) return { stories, reason: NOT_READ };
  return { stories, reason: liveNews.reason || NONE_LIVE };
}
