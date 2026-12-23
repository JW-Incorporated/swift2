// When reels start to go to YouTube Shorts (docs/decisions.md 2026-12-20, docs/social/youtube.md).
// No date in code: the repo variable YOUTUBE_ENABLED, set once the owner has signed the channel in (scripts/ops/youtube-auth.mjs).
// Only a piece PLANNED while it is true names YouTube; a piece planned, opened or signed before keeps its targets.
// The one exception is a Blank Spaces series reel, staged weeks ahead: it gains youtube when its draft opens
// (series-drafts.mjs openedItem, owner 2026-12-22), while the switch is on; a draft already open keeps its targets.

export const YOUTUBE = 'youtube';

/** The switch, exactly as set: anything but "true" is off. */
export const youtubeEnabled = (env = process.env) => env?.YOUTUBE_ENABLED === 'true';

/** `base` with YouTube last when the switch is on at planning time; unchanged when it is off or already there. */
export function withYouTube(base, env = process.env) {
  return youtubeEnabled(env) && !base.includes(YOUTUBE) ? [...base, YOUTUBE] : base;
}
