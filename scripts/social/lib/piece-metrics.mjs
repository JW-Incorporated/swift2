// Reads what each post did, for growth-snapshot.mjs. Photos on Instagram, reels
// on Instagram, Facebook and TikTok; X stays out (paid reads, declined). Every
// number is stored with the state it was read in: see lib/metric-reading.mjs and
// docs/social/results.md, which also lists where each metric is documented.
//
// Records live beside the photo ones, social/metrics/posts/<YYYY-MM>/<postId>.json,
// and use the same names (`like_count`, `saved`, ...).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FAILED, NOT_OFFERED, OK, all, cell, mergeReading, readInsights } from './metric-reading.mjs';
import { buildPostMetricRecord, postMetricsLocation } from './post-metrics.mjs';
import { isRateLimitError, makeGraph, newBudget, RateLimitError, scrub } from './reply-sources.mjs';

const DAY_MS = 86_400_000;
/** Graph allows about 200 calls an hour and the poster shares them. One post costs two. */
export const MAX_GRAPH_CALLS = 180;
/** After a week the numbers barely move, so then a reel is read every third day. */
const FRESH_DAYS = 7;
const SLOW_READ_DAYS = 2.5; // a little under 3: the daily run is never exactly on time

export const REEL_METRICS = ['reach', 'views', 'avg_watch_sec', 'held_3s_pct', 'like_count', 'saved', 'shares', 'comments_count', 'follows', 'profile_visits'];
const PHOTO_INSIGHTS = ['reach', 'saved', 'shares', 'total_interactions', 'views', 'follows', 'profile_visits'];

const map = (c, f) => (c.state === OK ? { state: OK, value: Math.round(f(c.value) * 100) / 100 } : c);

/** Likes and comments come from the post itself, not from its insights. */
async function counts(read, pick) {
  try {
    const body = await read();
    return { like_count: cell(pick(body, 'like')), comments_count: cell(pick(body, 'comments')) };
  } catch (err) {
    return { ...all(['like_count', 'comments_count'], FAILED), err };
  }
}
const igCounts = (graph, id) => counts(() => graph.get(id, { fields: 'like_count,comments_count' }), (b, n) => b?.[`${n}_count`]);

async function instagramPhoto(ctx, { postId }) {
  const { err, ...numbers } = await igCounts(ctx.graph, postId);
  if (err) return { err, cells: { ...numbers, ...all(PHOTO_INSIGHTS, FAILED) } };
  return { cells: { ...numbers, ...(await readInsights(ctx.graph, postId, PHOTO_INSIGHTS, { refused: ctx.refusedOf('photo') })) } };
}

async function instagramReel(ctx, { postId }) {
  const { err, ...numbers } = await igCounts(ctx.graph, postId);
  if (err) return { err, cells: { ...all(REEL_METRICS, FAILED) } };
  const { ig_reels_avg_watch_time: watch, reels_skip_rate: skip, ...rest } = await readInsights(
    ctx.graph,
    postId,
    ['reach', 'views', 'saved', 'shares', 'ig_reels_avg_watch_time', 'reels_skip_rate'],
    { refused: ctx.refusedOf('instagram-reel') },
  );
  return {
    cells: {
      ...numbers,
      ...rest,
      avg_watch_sec: map(watch, (ms) => ms / 1000),
      held_3s_pct: map(skip, (pct) => 100 - pct),
      // Meta offers these two for photos and stories only.
      ...all(['follows', 'profile_visits'], NOT_OFFERED),
    },
  };
}

const sumOf = (v) => (v && typeof v === 'object' ? Object.values(v).reduce((a, b) => a + (Number(b) || 0), 0) : v);

async function facebookReel(ctx, { postId }) {
  ctx.page ??= ctx.graph.exchangePageToken(ctx.env.FB_PAGE_ID).then((token) => ctx.graph.withToken(token));
  const page = await ctx.page;
  const { err, ...numbers } = await counts(
    () => page.get(postId, { fields: 'likes.limit(0).summary(true),comments.limit(0).summary(true)' }),
    (b, n) => b?.[n === 'like' ? 'likes' : n]?.summary?.total_count,
  );
  if (err) return { err, cells: all(REEL_METRICS, FAILED) };
  // Meta answers with an empty list, not an error, when the token may not read insights.
  const rest = ctx.mayReadPageInsights === false
    ? all(['post_total_media_view_unique', 'post_impressions_unique', 'fb_reels_total_plays', 'post_video_avg_time_watched', 'post_video_followers', 'post_video_social_actions', 'post_video_retention_graph'], NOT_OFFERED)
    : await readInsights(
        page,
        postId,
        // Two names for reach: Meta is replacing the second by the first.
        ['post_total_media_view_unique', 'post_impressions_unique', 'fb_reels_total_plays', 'post_video_avg_time_watched', 'post_video_followers', 'post_video_social_actions', 'post_video_retention_graph'],
        {
          edge: 'video_insights',
          refused: ctx.refusedOf('facebook-reel'),
          pick: { post_video_followers: sumOf, post_video_social_actions: (v) => v?.SHARE, post_video_retention_graph: (v) => v?.['3'] },
        },
      );
  const reach = [rest.post_total_media_view_unique, rest.post_impressions_unique];
  return {
    cells: {
      ...numbers,
      reach: reach.find((c) => c.state === OK) ?? reach.find((c) => c.state !== NOT_OFFERED) ?? reach[0],
      views: rest.fb_reels_total_plays,
      avg_watch_sec: map(rest.post_video_avg_time_watched, (ms) => ms / 1000),
      held_3s_pct: map(rest.post_video_retention_graph, (share) => share * 100),
      follows: rest.post_video_followers,
      shares: rest.post_video_social_actions,
      ...all(['saved', 'profile_visits'], NOT_OFFERED),
    },
  };
}

async function tiktokReel(ctx, { postId }) {
  let s;
  try {
    s = await ctx.readTikTokStats({ postId }, { fetch: globalThis.fetch, apiKey: ctx.env.ZERNIO_API_KEY });
  } catch (err) {
    return { err, cells: all(REEL_METRICS, FAILED) };
  }
  return {
    cells: {
      reach: cell(s.reach),
      views: cell(s.views),
      avg_watch_sec: cell(s.averageWatchSeconds),
      held_3s_pct: map(cell(s.heldAt3s), (share) => share * 100),
      like_count: cell(s.likes),
      saved: cell(s.saves),
      shares: cell(s.shares),
      comments_count: cell(s.comments),
      follows: cell(s.follows),
      profile_visits: cell(s.profileViews),
    },
  };
}

const READERS = {
  photo: { needs: ['IG_ACCESS_TOKEN'], read: instagramPhoto },
  instagram: { needs: ['IG_ACCESS_TOKEN'], read: instagramReel },
  facebook: { needs: ['IG_ACCESS_TOKEN', 'FB_PAGE_ID'], read: facebookReel },
  tiktok: { needs: ['ZERNIO_API_KEY'], read: tiktokReel },
};

/** Meta documents no unit for the average watch time. A value that cannot be milliseconds is a failed read, not a result. */
function checkWatch(cells, durationSec) {
  const c = cells.avg_watch_sec;
  if (c?.state !== OK || !durationSec || (c.value === 0 && !(cells.views?.value > 0))) return cells;
  const held = c.value / durationSec;
  return held >= 0.01 && held <= 5 ? cells : { ...cells, avg_watch_sec: { state: FAILED } };
}

/** The reels due for a read today: live, with an id, inside the window, and not read too recently once they are old. */
export function reelsToRead(published, previousOf, { now, windowDays = 30 }) {
  return published.filter((p) => {
    const age = (now.getTime() - Date.parse(p.postedAt)) / DAY_MS;
    if (!p.postId || age < 0 || age > windowDays) return false;
    const last = Date.parse(previousOf(p)?.fetchedAt ?? '');
    return age <= FRESH_DAYS || Number.isNaN(last) || (now.getTime() - last) / DAY_MS >= SLOW_READ_DAYS;
  });
}

/** One posted reel plus its merged reading, as stored. */
export function reelRecord(p, previous, cells, at) {
  const { values, status, readAt } = mergeReading(previous, checkWatch(cells, p.durationSec), at);
  const { postId, platform, reelId, format, campaign, postedAt, url, durationSec } = p;
  return { postId, platform, mediaKind: 'reel', reelId, format, campaign, postedAt, url, durationSec, ...values, status, readAt, fetchedAt: at };
}

function photoRecord(item, previous, cells, at) {
  const { values, status, readAt } = mergeReading(previous, cells, at);
  const { like_count, comments_count, ...insights } = values;
  const { fetchedAt, ...record } = buildPostMetricRecord(item, { like_count, comments_count, insights, fetchedAt: at });
  return { ...record, follows: values.follows, profile_visits: values.profile_visits, status, readAt, fetchedAt };
}

/**
 * Reads every post of `photos` (posted records) and `reels` (lib/reel-records.mjs)
 * and writes its file. Never throws for one post. A platform without its key is
 * left out; one whose key or quota is gone is not asked again in this run, and
 * its other posts are marked as failed reads.
 * Returns `{ written, failed, skipped }`.
 */
export async function writePieceMetrics({ photos, reels, metricsDir, now, env, readTikTokStats, mayReadPageInsights, fetchImpl = fetch, log = console.error }) {
  const at = now.toISOString();
  const refused = new Map();
  const ctx = {
    env,
    readTikTokStats,
    mayReadPageInsights,
    graph: makeGraph({ token: env.IG_ACCESS_TOKEN, fetchImpl, budget: newBudget(MAX_GRAPH_CALLS) }),
    refusedOf: (kind) => refused.get(kind) ?? refused.set(kind, new Set()).get(kind),
  };
  const fileOf = (p) => {
    const { yearMonth, postId } = postMetricsLocation({ postedAt: p.postedAt, platformPostId: p.postId ?? p.platformPostId });
    return path.join(metricsDir, 'posts', yearMonth, `${postId}.json`);
  };
  const previousOf = (p) => {
    try {
      return JSON.parse(readFileSync(fileOf(p), 'utf8'));
    } catch {
      return null;
    }
  };
  const jobs = [
    ...reelsToRead(reels, previousOf, { now }).map((p) => ({ kind: p.platform, p, build: reelRecord })),
    ...photos.map((item) => ({ kind: 'photo', p: { ...item, postId: item.platformPostId }, build: photoRecord })),
  ];
  const result = { written: 0, failed: 0, skipped: 0 };
  const strikes = {};
  for (const { kind, p, build } of jobs) {
    const reader = READERS[kind];
    if (!reader || reader.needs.some((name) => !env[name])) {
      result.skipped += 1;
      continue;
    }
    let answer;
    if (strikes[kind] >= 2) answer = { err: null, cells: null };
    else {
      answer = await reader.read(ctx, p).catch((err) => ({ err, cells: null }));
      if (answer.err) {
        log(`growth-snapshot: the numbers of ${kind} post ${p.postId} could not be read: ${scrub(scrub(answer.err.message ?? answer.err, env.IG_ACCESS_TOKEN), env.ZERNIO_API_KEY)}`);
        // A spent quota or a dead key fails every post alike. A post that is gone says nothing about the next one.
        const dead = answer.err instanceof RateLimitError || isRateLimitError(answer.err) || Number(answer.err.graphCode) === 190;
        const onlyThisPost = Number(answer.err.graphCode) === 100 || answer.err.code === 'WRONG_POST';
        strikes[kind] = dead ? 2 : onlyThisPost ? 0 : (strikes[kind] ?? 0) + 1;
      } else strikes[kind] = 0;
    }
    const metrics = kind === 'photo' ? ['like_count', 'comments_count', ...PHOTO_INSIGHTS] : REEL_METRICS;
    if (!answer.cells || answer.err) result.failed += 1;
    const file = fileOf(p);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(build(p, previousOf(p), answer.cells ?? all(metrics, FAILED), at), null, 2) + '\n');
    result.written += 1;
  }
  return result;
}
