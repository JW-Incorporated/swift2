// The numbers the sponsor tracker and the media kit stand on, worked out from files already
// committed: the daily follower snapshots (social/metrics/YYYY-MM-DD.json) and the per-post
// records (social/metrics/posts/**). Pure: no file, network or clock is read here, and "today" is
// the date of the newest snapshot, so the same commit always gives the same answer.
// Spec: docs/specs/2026-12-24-sponsor.md.

export const DAY_MS = 86_400_000;
/** Accounts a snapshot may carry. TikTok and YouTube are not collected yet; they are read the day they are. */
export const PLATFORMS = ['instagram', 'facebook', 'x', 'tiktok', 'youtube'];
/** "Now": the trailing window, in days, that the current growth rate is measured over. */
export const RECENT_DAYS = 90;

const dayMs = (date) => Date.parse(`${date}T00:00:00Z`);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(dayMs(v));
const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** YYYY-MM-DD `days` after `date`. */
export const addDays = (date, days) => new Date(dayMs(date) + days * DAY_MS).toISOString().slice(0, 10);

/** The snapshots that are usable, oldest first, one per day (the last one given for a day wins). */
export function cleanSnapshots(snapshots) {
  const byDate = new Map();
  for (const s of snapshots ?? []) if (isDate(s?.date) && s.followers && typeof s.followers === 'object') byDate.set(s.date, s);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** One account's counts over time, `[{ date, value }]`. A day the platform gave no number is left out, never read as 0. */
export function followerSeries(snapshots, platform) {
  return cleanSnapshots(snapshots)
    .filter((s) => isCount(s.followers[platform]))
    .map((s) => ({ date: s.date, value: s.followers[platform] }));
}

/**
 * Followers gained per day up to the newest point. With `windowDays`, from the newest point that is
 * at least that many days older; without, from the first point ever. Null when there is no such
 * earlier point: one reading is not a rate.
 */
export function ratePerDay(points, windowDays = null) {
  if (!points?.length) return null;
  const to = points[points.length - 1];
  const from = windowDays === null
    ? points[0]
    : [...points].reverse().find((p) => dayMs(to.date) - dayMs(p.date) >= windowDays * DAY_MS);
  if (!from || from.date === to.date) return null;
  const days = Math.round((dayMs(to.date) - dayMs(from.date)) / DAY_MS);
  return { perDay: (to.value - from.value) / days, days, from, to };
}

/** A field summed over the pieces one platform posted in the `days` up to the end of `asOf`. Null when none was measured. */
export function windowTotal(postMetrics, { platform, field, asOf, days }) {
  const end = dayMs(asOf) + DAY_MS;
  const start = end - days * DAY_MS;
  let total = 0;
  let pieces = 0;
  for (const r of postMetrics ?? []) {
    const at = Date.parse(r?.postedAt);
    if (r?.platform !== platform || Number.isNaN(at) || at < start || at >= end || !isCount(r[field])) continue;
    total += r[field];
    pieces += 1;
  }
  return pieces ? { total, pieces } : null;
}

/**
 * Every metric a program can ask about: `values[key]` is a number, or null when nothing committed
 * holds it. `rates[key]` exists for follower counts only: `{ recent, whole }`, each a ratePerDay
 * result or null. A views total has no rate; it is a level that must be held inside a window.
 */
export function metricsFrom({ snapshots, postMetrics }) {
  const clean = cleanSnapshots(snapshots);
  const asOf = clean.length ? clean[clean.length - 1].date : null;
  const values = {};
  const rates = {};
  const latestOn = {};
  for (const platform of PLATFORMS) {
    const points = followerSeries(clean, platform);
    const key = `followers.${platform}`;
    values[key] = points.length ? points[points.length - 1].value : null;
    latestOn[key] = points.length ? points[points.length - 1].date : null;
    rates[key] = { recent: ratePerDay(points, RECENT_DAYS), whole: ratePerDay(points) };
  }
  const known = PLATFORMS.filter((p) => values[`followers.${p}`] !== null);
  const largest = known.reduce((best, p) => (best === null || values[`followers.${p}`] > values[`followers.${best}`] ? p : best), null);
  values['followers.largest'] = largest ? values[`followers.${largest}`] : null;
  rates['followers.largest'] = largest ? rates[`followers.${largest}`] : { recent: null, whole: null };
  latestOn['followers.largest'] = largest ? latestOn[`followers.${largest}`] : null;

  const views = (platform, days) => (asOf ? windowTotal(postMetrics, { platform, field: 'views', asOf, days })?.total ?? null : null);
  values['views30d.tiktok'] = views('tiktok', 30);
  values['views90d.youtube'] = views('youtube', 90);
  values['impressions90d.x'] = null; // nothing we commit records impressions on X
  return { asOf, values, rates, latestOn, largest };
}
