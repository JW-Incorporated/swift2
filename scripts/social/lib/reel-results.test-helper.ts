// Test-only: posted reels with invented numbers.
export const DAY = 86_400_000;
export const HOUR = 3_600_000;

type Numbers = Record<string, unknown> | null;
/** A measured piece, as lib/reel-results.mjs measuredPieces returns it. `hold` = part of the length watched. */
export function measured(reelId: string, format: string | null, postedAt: number | string, { hold = 0.5, views = 200, on = ['instagram'], ...numbers }: { hold?: number | null; views?: number; on?: string[] } & Record<string, unknown> = {}) {
  const at = new Date(postedAt).toISOString();
  const record: Numbers = { mediaKind: 'reel', reach: Math.round(views * 0.8), views, avg_watch_sec: hold === null ? null : hold * 15, held_3s_pct: 60, like_count: 3, comments_count: 1, saved: 0, shares: 0, follows: null, profile_visits: null, status: {}, ...numbers };
  return { reelId, format, title: null, durationSec: 15, postedAt: at, on: Object.fromEntries(on.map((name) => [name, { postedAt: at, url: 'https://x', postId: `${reelId}-${name}`, numbers: record }])) };
}
export const published = (reelId: string, platform: string, postedAt: number, over: Record<string, unknown> = {}) => ({
  reelId, platform, format: 'site-cut', title: null, campaign: null, timing: 'evergreen', scheduledAt: new Date(postedAt).toISOString(), durationSec: 15, postId: `${reelId}-${platform}`, url: 'https://x', postedAt: new Date(postedAt).toISOString(), ...over,
});
