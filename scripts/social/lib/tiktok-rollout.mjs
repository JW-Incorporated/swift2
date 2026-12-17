// When reels start to go to TikTok (docs/decisions.md 2026-12-17, docs/social/tiktok.md).
// A dated switch in code: nothing before the first day, one reel in the first week, every reel after.
// The planner names TikTok in a piece's targets from the first day; the reel lane holds the rest of the
// first week back, because only its ledger knows whether the one reel has already gone.

export const TIKTOK = 'tiktok';
/** The first day a reel may go to TikTok (UTC). */
export const TIKTOK_FIRST_DAY = '2026-12-22';
/** From this day (UTC) every reel goes to TikTok. */
export const TIKTOK_EVERY_REEL_FROM = '2026-12-28';

const start = (day) => Date.parse(`${day}T00:00:00Z`);

/** `off` before the first day, `one` in the first week, `all` after it. */
export function tiktokPhase(at) {
  const ms = new Date(at).getTime();
  if (!(ms >= start(TIKTOK_FIRST_DAY))) return 'off';
  return ms >= start(TIKTOK_EVERY_REEL_FROM) ? 'all' : 'one';
}

/** The planner's targets for a piece that may first go out at `scheduledAt`. */
export const plannedTargets = (base, scheduledAt) => (tiktokPhase(scheduledAt) === 'off' ? [...base] : [...base, TIKTOK]);

/**
 * May the lane send this piece to TikTok at `now`? `others` = how many TikTok records (posted, failed or
 * still open) belong to other pieces. In the first week only the first piece goes; its own retries are its own.
 */
export function mayGoToTikTok({ now, others }) {
  const phase = tiktokPhase(now);
  return phase === 'all' || (phase === 'one' && others === 0);
}
