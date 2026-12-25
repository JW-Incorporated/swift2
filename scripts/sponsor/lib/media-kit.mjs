// The media kit's facts: who we are, how many follow us, what we posted and what it reached, all
// from committed files. Pure, and it never rounds up: a number we do not hold is null and the page
// says so. Rendering lives in media-kit-render.mjs. Spec: docs/specs/2026-12-24-sponsor.md.
import { DAY_MS, followerSeries, ratePerDay } from './metrics.mjs';

const WINDOW_DAYS = 30;
const FIELDS = { views: 'views', reach: 'reach', likes: 'like_count', comments: 'comments_count', shares: 'shares', saves: 'saved' };
const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const within = (iso, asOf, days) => {
  const at = Date.parse(iso);
  const end = Date.parse(`${asOf}T00:00:00Z`) + DAY_MS;
  return !Number.isNaN(at) && at >= end - days * DAY_MS && at < end;
};

/** Followers gained over the last `days`, or null when the series does not reach back that far. */
export function followerChange(snapshots, platform, days) {
  const rate = ratePerDay(followerSeries(snapshots, platform), days);
  return rate ? rate.to.value - rate.from.value : null;
}

/** Pieces published per platform in the last 30 days. A story is not a post; a cross-post to the Page is. */
export function output30d(posted, asOf) {
  const counts = {};
  for (const item of posted ?? []) {
    if (item?.mediaKind === 'story' || typeof item?.platform !== 'string' || !within(item.postedAt, asOf, WINDOW_DAYS)) continue;
    counts[item.platform] = (counts[item.platform] ?? 0) + 1;
    if (item.facebookPostId) counts.facebook = (counts.facebook ?? 0) + 1;
  }
  return counts;
}

/** What the last 30 days' pieces reached on one platform. A field no piece reported stays null. */
export function engagement30d(postMetrics, platform, asOf) {
  const rows = (postMetrics ?? []).filter((r) => r?.platform === platform && within(r.postedAt, asOf, WINDOW_DAYS));
  const out = { pieces: rows.length };
  for (const [name, field] of Object.entries(FIELDS)) {
    const got = rows.map((r) => r[field]).filter(isCount);
    out[name] = got.length ? got.reduce((a, b) => a + b, 0) : null;
  }
  return out;
}

/** The week of site traffic out of a weekly evidence file (scripts/marjorie/growth-data.mjs --out), or null. */
export function siteFromEvidence(evidence) {
  const t = evidence?.traffic;
  const end = evidence?.generatedFor?.end;
  if (!t || !isCount(t.visitors) || !isCount(t.pageviews) || typeof end !== 'string') return null;
  return { weekEnding: end.slice(0, 10), visitors: t.visitors, pageviews: t.pageviews };
}

/**
 * Whether the kit may be sent. Below the floor in programs.json it is only ever a draft.
 */
export function readiness(metrics, kitFloor) {
  const largest = metrics.values[kitFloor.metric] ?? null;
  if (largest !== null && largest >= kitFloor.target) return { ready: true, reasons: [] };
  return {
    ready: false,
    reasons: [
      largest === null
        ? 'No follower count is committed yet.'
        : `Our largest account has ${largest.toLocaleString('en-US')} followers; the floor for sending a kit is ${kitFloor.target.toLocaleString('en-US')}.`,
      kitFloor.why,
    ],
  };
}

export function buildMediaKit({ metrics, snapshots, posted, postMetrics, property, programs, site = null, contact = null, rules = [] }) {
  const asOf = metrics.asOf;
  const output = asOf ? output30d(posted, asOf) : {};
  const accounts = Object.entries(property.accounts).map(([platform, a]) => ({
    platform,
    label: a.label,
    handle: a.handle,
    url: a.url,
    followers: metrics.values[`followers.${platform}`] ?? null,
    change30d: followerChange(snapshots, platform, 30),
    change90d: followerChange(snapshots, platform, 90),
    posts30d: output[platform] ?? 0,
    engagement30d: asOf ? engagement30d(postMetrics, platform, asOf) : null,
  }));
  const counted = accounts.filter((a) => a.followers !== null);
  return {
    asOf,
    name: property.name,
    url: property.url,
    tagline: property.tagline,
    disclaimer: property.disclaimer,
    audience: property.audience,
    contact: contact || property.contactDefault,
    totalFollowers: counted.length ? counted.reduce((sum, a) => sum + a.followers, 0) : null,
    countedAccounts: counted.map((a) => a.label),
    accounts,
    site,
    // Partner terms are the owner's to write; they come from a local file when a kit is made, never from the repo.
    partnerRules: rules,
    ...readiness(metrics, programs.kitFloor),
  };
}
