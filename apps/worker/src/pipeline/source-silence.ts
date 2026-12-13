// Two failures `deadSources` cannot see (docs/decisions.md 2026-12-12): a whole group of sources with
// no success, and a feed that answers 200 but has stopped publishing. Counts only; the status page
// check N5 sets the colours (scripts/ops/pipeline-health/thresholds.mjs).

import type { NormalizedNewsItem } from '@swift2/shared/news';
import { validTimestamp } from './source-health';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Silent = quiet for longer than this many times the longest gap between the feed's own listed items... */
const SILENT_GAP_FACTOR = 3;
/** ...and at least this long. Ten days passes a show's week off; the Google News search covers the whole web. */
const SILENT_MIN_DAYS = 10;
const SILENT_MIN_DAYS_GOOGLE_NEWS = 2;
/** Fewer dated items than this say nothing about a feed's normal gap. */
const MIN_DATED_ITEMS = 5;

interface SourceLike { source_type: string; config: Record<string, unknown> | null }

/** The group whose loss the site would feel, or null for a source that stands alone. */
export function sourceGroup(source: SourceLike): 'google_news' | 'youtube' | 'press_feeds' | null {
  if (source.source_type === 'google_news') return 'google_news';
  if (source.source_type !== 'rss') return null;
  const url = typeof source.config?.url === 'string' ? source.config.url : '';
  return /^https?:\/\/(?:www\.)?youtube\.com\//i.test(url) ? 'youtube' : 'press_feeds';
}

/**
 * Whole days a feed has been silent, 0 when it answered with no items at all, or null when it is fine
 * or cannot be judged. `items` is everything the feed listed, before the Taylor Swift filter.
 */
export function silentDays(source: SourceLike, items: readonly NormalizedNewsItem[], now = Date.now()): number | null {
  const group = sourceGroup(source);
  if (!group) return null;
  if (items.length === 0) return 0;
  const dates = [...new Set(items.map((item) => Date.parse(validTimestamp(item.publishedAt) ?? '')))]
    .filter((at) => at <= now)
    .sort((a, b) => a - b);
  if (dates.length < MIN_DATED_ITEMS) return null;
  const longestGap = Math.max(...dates.slice(1).map((at, index) => at - dates[index]!));
  const silence = now - dates[dates.length - 1]!;
  const minDays = group === 'google_news' ? SILENT_MIN_DAYS_GOOGLE_NEWS : SILENT_MIN_DAYS;
  return silence > Math.max(minDays * DAY_MS, SILENT_GAP_FACTOR * longestGap) ? Math.floor(silence / DAY_MS) : null;
}

/** Hours since any source in each group last worked; -1 when none has a success on record. */
export class GroupHealth {
  private readonly lastOk = new Map<string, number>();

  seen(source: SourceLike, lastOk: string | null | undefined): void {
    const group = sourceGroup(source);
    if (!group) return;
    const at = Date.parse(lastOk ?? '');
    this.lastOk.set(group, Math.max(this.lastOk.get(group) ?? 0, Number.isNaN(at) ? 0 : at));
  }

  hours(now = Date.now()): Record<string, number> {
    return Object.fromEntries([...this.lastOk].map(([group, at]) => [group, at === 0 ? -1 : Math.max(0, Math.floor((now - at) / HOUR_MS))]));
  }
}
