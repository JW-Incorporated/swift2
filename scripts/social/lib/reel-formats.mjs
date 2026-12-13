// The reel formats of the growth plan (docs/specs/2026-12-13-social-growth-engine.md
// section 3) and the mix it starts with. Which formats exist, and that Then / Now
// and This week go out at most once a week, is decided here, by people. The measured mix
// (lib/reel-mix.mjs) can only divide the other slots.

/** `start` = pieces a week in the Start column of the plan. `weekly: true` = at most one a week, so it can never win more slots. */
export const MIX_FORMATS = {
  'site-cut': { name: 'Site cut', start: 3 },
  'on-this-day': { name: 'On this day', start: 2 },
  'clue-file': { name: 'Clue file', start: 1 },
  'this-week': { name: 'This week in Taylor', start: 1, weekly: true },
  'then-now': { name: 'Then / Now', start: 1, weekly: true },
};
/** Goes out when there is news. Measured, never planned by the mix. */
const EVENT_FORMATS = { 'news-flash': { name: 'News flash' } };
const ALL = { ...EVENT_FORMATS, ...MIX_FORMATS };

/** The item's own `format`, or the first part of its campaign when that names one. `null` = not named; never guessed. */
export function formatOf(item) {
  const named = [item?.format, String(item?.campaign ?? '').split(':')[0]];
  return named.find((f) => typeof f === 'string' && Object.hasOwn(ALL, f)) ?? null;
}
export const formatName = (format) => ALL[format]?.name ?? 'No format named';

const total = Object.values(MIX_FORMATS).reduce((sum, f) => sum + f.start, 0);
export const STARTING_SHARES = Object.freeze(Object.fromEntries(Object.entries(MIX_FORMATS).map(([id, f]) => [id, f.start / total])));
