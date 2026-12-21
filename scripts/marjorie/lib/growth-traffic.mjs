// Site traffic for the weekly growth collector (W5), from Vercel's documented
// Web Analytics REST API (https://vercel.com/docs/analytics/web-analytics-api):
//   GET /v1/query/web-analytics/visits/count      → { data: { pageviews, visitors } }
//   GET /v1/query/web-analytics/visits/aggregate  → { data: [{ <dim>, pageviews, visitors }] }
// `aggregate` also takes `by=utmCampaign` and a `filter` (documented dimensions
// utmSource/utmMedium/utmCampaign/utmContent) — used for per-campaign visits
// from Tree's utm-tagged links. UTM dimensions need Web Analytics Plus or
// Enterprise; on a plan without them that one call fails and only the
// campaign section degrades (`topCampaigns: null` + `campaignNote`). On this
// account that call is always HTTP 402; the weekly collector reads per-campaign
// visits from the first-party counter instead (lib/growth-campaign-visits.mjs, #4719).
//
// A top-10 list cannot answer "is search working" or "are the 850+ story pages
// being read" (#7747), so this module also pulls a wide (`BREAKDOWN_LIMIT` rows,
// the API's documented maximum) aggregate of referrers and paths for both weeks
// and sums it here:
// `search` (pageviews/visitors per search engine), `findable` (pageviews on
// every /era/ and /story/ page) and `appReviewPageviews` (/privacy + /support,
// which is app-store review traffic, not fans). Those two calls fail soft — the
// three fields go `null` with a `breakdownNote`, never 0, and the rest of the
// section still reports.
//
// Read-only; production data only (the count endpoint's own scope). The token
// comes from the environment (VERCEL_TOKEN) and is never logged, echoed in an
// error, or written into the output. Any failure — no token, no project, HTTP
// error, an unexpected shape — returns `traffic: null` with a reason; a number
// is never estimated.
const API = 'https://api.vercel.com/v1/query/web-analytics/visits';
const TOP = 10;
/**
 * Row cap for the wide breakdown aggregates. The documented maximum for the
 * aggregate endpoint's `limit` is 100 (min 1, max 100, default 10) — anything
 * above it is rejected with HTTP 400, which is what silently emptied the
 * search/findable counters on their first real run (#7938). Rows past the cap
 * are grouped into `Others` by Vercel, so hitting it makes the sums a floor;
 * `breakdown()` says so in its note.
 */
export const BREAKDOWN_LIMIT = 100;

export const NO_TOKEN_NOTE =
  'Traffic not collected: VERCEL_TOKEN is not set in this environment (the weekly-review workflow\'s collect job sets it; a local run does not).';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** An error message with the token redacted, capped for the evidence file. */
const reason = (err, token) => String(err?.message ?? err).replaceAll(token, '[token]').slice(0, 160);

async function call(kind, params, { token, teamId, fetchImpl }) {
  const url = new URL(`${API}/${kind}`);
  for (const [k, v] of Object.entries({ ...params, ...(teamId ? { teamId } : {}) })) url.searchParams.set(k, String(v));
  const res = await fetchImpl(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from the Vercel Web Analytics API (${kind})`);
  const body = await res.json();
  if (!body || body.data === undefined) throw new Error(`unexpected response shape from ${kind}`);
  return body.data;
}

async function totals(range, ctx) {
  const d = await call('count', { projectId: ctx.projectId, ...range }, ctx);
  const pageviews = num(d?.pageviews);
  const visitors = num(d?.visitors);
  if (pageviews === null || visitors === null) throw new Error('count response lacked pageviews/visitors');
  return { visitors, pageviews };
}

async function top(dimension, key, range, ctx, extra = {}) {
  const rows = await call('aggregate', { projectId: ctx.projectId, by: dimension, limit: TOP, ...extra, ...range }, ctx);
  if (!Array.isArray(rows)) throw new Error(`aggregate by ${dimension} was not a list`);
  return rows
    .filter((r) => r && typeof r[dimension] === 'string' && r[dimension] !== 'Others')
    .map((r) => ({ [key]: r[dimension] || '(direct)', pageviews: num(r.pageviews) ?? 0, visitors: num(r.visitors) ?? 0 }))
    .sort((a, b) => b.pageviews - a.pageviews);
}

const SOCIAL_FILTER = "utmMedium eq 'social'";

/** Visits per `utm_campaign` for social-medium links; never throws — a failure is `{ rows: null, note }`. */
async function campaignVisits(range, ctx) {
  try {
    return { rows: await top('utmCampaign', 'campaign', range, ctx, { filter: SOCIAL_FILTER }), note: null };
  } catch (err) {
    return { rows: null, note: `Campaign visits not collected: ${reason(err, ctx.token)}` };
  }
}

// Referrer hostnames Vercel reports for organic search. Android's in-app search
// arrives as `com.google.android.googlequicksearchbox`, not a google.* host.
const SEARCH_ENGINES = [
  ['google', /(?:^|\.)google(?:\.[a-z]{2,3}){1,2}$/],
  ['google', /(?:^|\.)googlequicksearchbox$/],
  ['bing', /(?:^|\.)bing\.com$/],
  ['duckduckgo', /(?:^|\.)duckduckgo\.com$/],
  ['yahoo', /(?:^|\.)yahoo(?:\.[a-z]{2,3}){1,2}$/],
  ['ecosia', /(?:^|\.)ecosia\.org$/],
  ['yandex', /(?:^|\.)yandex(?:\.[a-z]{2,3}){1,2}$/],
];

/** `search.yahoo.co.jp` → `yahoo`; anything that is not a search engine → `null`. */
export function searchEngineOf(referrer) {
  const host = String(referrer ?? '').trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '');
  if (!host) return null;
  for (const [engine, re] of SEARCH_ENGINES) if (re.test(host)) return engine;
  return null;
}

/** Organic-search pageviews/visitors over every referrer row, and per engine. */
export function summarizeSearch(rows) {
  const byEngine = {};
  let pageviews = 0;
  let visitors = 0;
  for (const row of rows) {
    const engine = searchEngineOf(row?.referrerHostname);
    if (!engine) continue;
    const pv = num(row.pageviews) ?? 0;
    const v = num(row.visitors) ?? 0;
    pageviews += pv;
    visitors += v;
    const prev = byEngine[engine] ?? { pageviews: 0, visitors: 0 };
    byEngine[engine] = { pageviews: prev.pageviews + pv, visitors: prev.visitors + v };
  }
  return { pageviews, visitors, byEngine };
}

const pathOf = (row) => (typeof row?.requestPath === 'string' ? row.requestPath.split(/[?#]/)[0].toLowerCase() : null);

/** Pageviews on every era page, every story page, and the two app-review pages. */
export function summarizePaths(rows) {
  const out = { eraPageviews: 0, storyPageviews: 0, appReviewPageviews: 0 };
  for (const row of rows) {
    const p = pathOf(row);
    if (!p) continue;
    const pv = num(row.pageviews) ?? 0;
    if (p.startsWith('/era/')) out.eraPageviews += pv;
    else if (p.startsWith('/story/')) out.storyPageviews += pv;
    else if (/^\/(privacy|support)(\/|$)/.test(p)) out.appReviewPageviews += pv;
  }
  return out;
}

/**
 * The wide search/findable breakdown for one range. Never throws: a failure
 * leaves all three fields `null` with a note, so a number is never guessed at 0.
 */
async function breakdown(range, ctx) {
  try {
    const [referrers, paths] = await Promise.all([
      call('aggregate', { projectId: ctx.projectId, by: 'referrerHostname', limit: BREAKDOWN_LIMIT, ...range }, ctx),
      call('aggregate', { projectId: ctx.projectId, by: 'requestPath', limit: BREAKDOWN_LIMIT, ...range }, ctx),
    ]);
    if (!Array.isArray(referrers) || !Array.isArray(paths)) throw new Error('a breakdown aggregate was not a list');
    const { eraPageviews, storyPageviews, appReviewPageviews } = summarizePaths(paths);
    return {
      search: summarizeSearch(referrers),
      findable: { eraPageviews, storyPageviews },
      appReviewPageviews,
      note: referrers.length >= BREAKDOWN_LIMIT || paths.length >= BREAKDOWN_LIMIT
        ? `Breakdown truncated at ${BREAKDOWN_LIMIT} rows, so search/findable are a floor, not the full total.`
        : null,
    };
  } catch (err) {
    return { search: null, findable: null, appReviewPageviews: null, note: `Search/findable breakdown not collected: ${reason(err, ctx.token)}` };
  }
}

/**
 * `win` = { startMs, endMs } of the review week. Returns
 * `{ traffic, trafficNote }` — `traffic` is `{ source, visitors, pageviews,
 * topPaths, topReferrers, search, findable, appReviewPageviews, breakdownNote,
 * previousWeek: { visitors, pageviews, search, findable, appReviewPageviews } }`
 * or `null`.
 */
export async function fetchTraffic({ token, projectId, teamId, win, fetchImpl = fetch }) {
  if (!token) return { traffic: null, trafficNote: NO_TOKEN_NOTE };
  if (!projectId) return { traffic: null, trafficNote: 'Traffic not collected: no Vercel projectId configured (scripts/marjorie/marjorie-config.json → traffic.projectId).' };
  const ctx = { token, projectId, teamId, fetchImpl };
  const week = { since: win.startMs, until: win.endMs };
  const prior = { since: win.startMs - (win.endMs - win.startMs), until: win.startMs };
  try {
    const [now, before, topPaths, topReferrers, campaigns, wide, widePrior] = await Promise.all([
      totals(week, ctx), totals(prior, ctx), top('requestPath', 'path', week, ctx), top('referrerHostname', 'referrer', week, ctx), campaignVisits(week, ctx),
      breakdown(week, ctx), breakdown(prior, ctx),
    ]);
    return {
      traffic: {
        source: 'vercel-web-analytics', ...now, topPaths, topReferrers,
        topCampaigns: campaigns.rows, campaignNote: campaigns.note,
        search: wide.search, findable: wide.findable, appReviewPageviews: wide.appReviewPageviews,
        breakdownNote: wide.note ?? widePrior.note,
        previousWeek: { ...before, search: widePrior.search, findable: widePrior.findable, appReviewPageviews: widePrior.appReviewPageviews },
      },
      trafficNote: 'Vercel Web Analytics (production). Visitors are unique per range, so they do not sum across rows or weeks — `search.visitors` is a row sum and so an upper bound. `search`/`findable` are summed over every referrer and path row, not the top 10.',
    };
  } catch (err) {
    return { traffic: null, trafficNote: `Traffic not collected: ${reason(err, token)}` };
  }
}
