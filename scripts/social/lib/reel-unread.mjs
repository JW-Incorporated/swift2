// Are the numbers of our reels still coming in? Looks at the stored records only,
// for the alarm (scripts/watchdog/check-social-engine.mjs). Pure.
import { SETTLE_HOURS } from './reel-results.mjs';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The snapshot writes every day. Three missed days are a fault. */
const SNAPSHOT_HOURS = 72;
/** A reel is read at least every third day for 30 days (lib/piece-metrics.mjs), plus a day of slack. */
const READ_DAYS = 4;
const MEASURED_DAYS = 30;
/** TikTok only refreshes younger posts, so an older one says nothing about a missing number. */
const YOUNG_DAYS = 7;
/** One reel without a number can be a quirk of that reel. */
const SEVERAL = 3;

const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
const LABELS = { reach: 'reach', views: 'views', avg_watch_sec: 'watch time', held_3s_pct: 'share past 3 seconds', like_count: 'likes', comments_count: 'comments', shares: 'shares', saved: 'saves', follows: 'new followers', profile_visits: 'profile visits' };
/** The weekly summary and the mix cannot do without these. The others count as missing only where we once had them. */
const NEEDED = ['reach', 'views', 'avg_watch_sec'];

const ms = (iso) => Date.parse(iso ?? '');

function problemOn(platform, posts, records, health, now) {
  const age = (p) => now - ms(p.postedAt);
  const mine = posts.filter((p) => p.platform === platform && p.postId && age(p) <= MEASURED_DAYS * DAY_MS);
  const due = mine.filter((p) => age(p) >= SETTLE_HOURS * HOUR_MS);
  if (!due.length) return null;
  const recordOf = new Map(records.filter((r) => r?.mediaKind === 'reel' && r.platform === platform).map((r) => [r.postId, r]));
  const read = mine.map((p) => ({ p, r: recordOf.get(p.postId) })).filter(({ r }) => r && !Number.isNaN(ms(r.fetchedAt)));
  const last = Math.max(0, ...read.map(({ r }) => ms(r.fetchedAt)));
  if (now - last > READ_DAYS * DAY_MS) return `${NAMES[platform]}: no reel has been read ${last ? `since ${new Date(last).toISOString().slice(0, 10)}` : 'yet'}. Is its key still there?`;

  const newest = read.filter(({ r }) => ms(r.fetchedAt) === last);
  if (!newest.some(({ r }) => Object.values(r.status ?? {}).includes('ok'))) return `${NAMES[platform]}: the last run asked for ${newest.length} reel(s) and got no number at all. If you removed a reel there yourself, that explains it.`;

  const settled = newest.filter(({ p }) => age(p) >= SETTLE_HOURS * HOUR_MS && age(p) <= YOUNG_DAYS * DAY_MS).map(({ r }) => r)
    // TikTok has no reach or watch time for a reel nobody saw; that one belongs to the alert about reach 0.
    .filter((r) => !(platform === 'tiktok' && r.status?.views === 'ok' && r.views === 0));
  if (!settled.length) return null;
  const onlyCounts = platform === 'facebook' && health?.mayReadPageInsights === false;
  const missing = Object.keys(LABELS).filter((metric) => {
    const wanted = onlyCounts ? ['like_count', 'comments_count'].includes(metric) : NEEDED.includes(metric) || [...recordOf.values()].some((r) => typeof r[metric] === 'number');
    const states = settled.map((r) => r.status?.[metric]);
    if (!wanted || states.includes('ok')) return false;
    return states.every((s) => s === 'not_offered') || states.length >= SEVERAL;
  });
  return missing.length ? `${NAMES[platform]}: no longer gives ${missing.map((m) => LABELS[m]).join(', ')}. The platform may have renamed or withdrawn it.` : null;
}

/** One plain sentence per problem; `[]` when all is well. `now` in ms. */
export function unreadNumbers({ published, records, health, now }) {
  const due = published.some((p) => now - ms(p.postedAt) >= SETTLE_HOURS * HOUR_MS && now - ms(p.postedAt) <= MEASURED_DAYS * DAY_MS);
  if (!due) return [];
  const last = ms(health?.checkedAt) || 0;
  if (now - last > SNAPSHOT_HOURS * HOUR_MS) return [`The daily snapshot last stored them ${last ? `on ${new Date(last).toISOString().slice(0, 10)}` : 'never'}.`];
  return Object.keys(NAMES).map((name) => problemOn(name, published, records, health, now)).filter(Boolean);
}
