import type { CurrentItemCategory, CurrentItemStatus, SourceTier } from '@swift2/shared';

// Deterministic "worth a post" floor (docs/decisions.md 2026-11-03). Runs
// before the writer pass; not yet wired into the extract stage.

export const WORTH_FLOOR_CATEGORIES: readonly CurrentItemCategory[] = ['release', 'tour', 'sighting'];
const MIN_DISTINCT_HOSTS = 2;
const GOOGLE_NEWS_HOST = 'news.google.com';

export interface WorthSource {
  url: string;
  tier: SourceTier;
}

export type WorthResult = { ok: true } | { ok: false; reason: 'below_tier_floor' };

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

/** The source-only part of the floor: an official/established source, or at least two distinct hosts. */
export function sourcesClearFloor(sources: readonly WorthSource[]): boolean {
  if (sources.some((source) => source.tier === 'official' || source.tier === 'established')) return true;
  const hosts = new Set(
    sources.map((source) => hostOf(source.url)).filter((host): host is string => host !== null && host !== GOOGLE_NEWS_HOST),
  );
  return hosts.size >= MIN_DISTINCT_HOSTS;
}

export function worthAPost(input: {
  sources: readonly WorthSource[];
  category: CurrentItemCategory;
  statusHint: CurrentItemStatus;
}): WorthResult {
  const { sources, category, statusHint } = input;
  if (sourcesClearFloor(sources)) return { ok: true };
  if (WORTH_FLOOR_CATEGORIES.includes(category) && statusHint === 'confirmed') return { ok: true };
  return { ok: false, reason: 'below_tier_floor' };
}
