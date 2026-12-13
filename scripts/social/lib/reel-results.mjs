// Posted reels joined with their stored numbers, and the one definition of when
// a piece may be judged. Used by the mix and by the weekly summary. Pure.

/** Meta says its numbers can be two days late, and the snapshot runs once a day. */
export const SETTLE_HOURS = 72;
/** Below this a share or an average is a handful of people, so it is shown but never judged. */
export const MIN_VIEWS = 50;
/** Replays push the average watch time past the length. One obsessed viewer must not carry a piece. */
const MAX_HOLD = 1.5;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

export function median(values) {
  const sorted = values.filter(isNumber).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * One entry per piece: `{ reelId, format, title, durationSec, postedAt, on }`,
 * `on[platform]` = `{ postedAt, url, postId, numbers }`. `numbers` is the stored record, or null when
 * the piece was never read there. `postedAt` is the first time it went out.
 */
export function measuredPieces(published, records) {
  const numbersOf = new Map(records.filter((r) => r?.mediaKind === 'reel').map((r) => [`${r.platform}/${r.postId}`, r]));
  const pieces = new Map();
  for (const p of published) {
    const known = pieces.get(p.reelId) ?? { reelId: p.reelId, format: p.format, title: p.title, durationSec: p.durationSec, postedAt: p.postedAt, on: {} };
    if (Date.parse(p.postedAt) < Date.parse(known.postedAt)) known.postedAt = p.postedAt;
    known.on[p.platform] = { postedAt: p.postedAt, url: p.url, postId: p.postId, numbers: numbersOf.get(`${p.platform}/${p.postId}`) ?? null };
    pieces.set(p.reelId, known);
  }
  return [...pieces.values()];
}

export const isSettled = (piece, now) => now.getTime() - Date.parse(piece.postedAt) >= SETTLE_HOURS * 3_600_000;

/** How much of the piece a viewer watched on one platform, 1 = all of it. `null` when too few saw it, or no number came. */
export function holdOn(piece, platform) {
  const n = piece.on[platform]?.numbers;
  if (!n || !isNumber(n.avg_watch_sec) || !(n.views >= MIN_VIEWS) || !(piece.durationSec > 0)) return null;
  return Math.min(n.avg_watch_sec / piece.durationSec, MAX_HOLD);
}

/**
 * `Map(reelId -> hold score)`, 1 = as good as our usual piece. Each platform is
 * compared with itself first, because they count a view differently, and then averaged per piece.
 */
export function holdScores(pieces) {
  const parts = new Map();
  for (const platform of new Set(pieces.flatMap((p) => Object.keys(p.on)))) {
    const holds = pieces.map((p) => [p.reelId, holdOn(p, platform)]).filter(([, h]) => h !== null);
    const usual = median(holds.map(([, h]) => h));
    if (!usual) continue;
    for (const [id, h] of holds) parts.set(id, [...(parts.get(id) ?? []), h / usual]);
  }
  return new Map([...parts].map(([id, list]) => [id, list.reduce((a, b) => a + b, 0) / list.length]));
}
