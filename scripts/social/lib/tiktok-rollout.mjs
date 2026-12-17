// When reels start to go to TikTok (docs/decisions.md 2026-12-17, docs/social/tiktok.md).
// A dated switch in code: nothing before the first day, one reel in the first week, every reel after.
// The planner names TikTok in a piece's targets from the first day; the reel lane holds the rest of the
// first week back, because only its ledger knows whether the one reel has already gone.

export const TIKTOK = 'tiktok';
/** The first day a reel may go to TikTok, from midnight Pacific (the owner's time zone, 08:00 UTC in winter). */
export const TIKTOK_FIRST_DAY = '2026-12-22';
/** From this day, midnight Pacific, every reel goes to TikTok. */
export const TIKTOK_EVERY_REEL_FROM = '2026-12-28';

/** Midnight Pacific as UTC. Both days are in winter time (UTC-8). */
export const DAY_STARTS_UTC = 'T08:00:00Z';
const start = (day) => Date.parse(`${day}${DAY_STARTS_UTC}`);

/** `off` before the first day, `one` in the first week, `all` after it. */
export function tiktokPhase(at) {
  const ms = new Date(at).getTime();
  if (!(ms >= start(TIKTOK_FIRST_DAY))) return 'off';
  return ms >= start(TIKTOK_EVERY_REEL_FROM) ? 'all' : 'one';
}

/** The targets of a piece that may first go out at `scheduledAt`: `base` without TikTok, and TikTok last from the first day on. Used when a draft is made or opened, before the judge and the stamp. */
export function plannedTargets(base, scheduledAt) {
  const rest = base.filter((t) => t !== TIKTOK);
  return tiktokPhase(scheduledAt) === 'off' ? rest : [...rest, TIKTOK];
}

/**
 * May the lane send this piece to TikTok at `now`? `others` = how many TikTok records (posted, failed or
 * still open) belong to other pieces. In the first week only the first piece goes; its own retries are its own.
 */
export function mayGoToTikTok({ now, others }) {
  const phase = tiktokPhase(now);
  return phase === 'all' || (phase === 'one' && others === 0);
}
