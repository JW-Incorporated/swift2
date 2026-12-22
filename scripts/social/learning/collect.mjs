// `collect` job of routine-fable-thursday-learning.yml: the week's numbers as one
// file, social/metrics/weekly/<week>.json, plus the blind set for Fable's re-judge.
// Plain node, no AI. It reuses the readers that already exist: growth-data.mjs
// (site traffic, followers, posts, the first-party counter), the per-piece
// records growth-snapshot.yml writes daily, and the week funnel of the Monday
// brief. A part that cannot be read is `null` with a note, never a zero.
//
//   node scripts/social/learning/collect.mjs [--now <ISO>] [--out-dir .scratch/thursday]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isoWeek, milestoneFor } from './bounds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DAY_MS = 86_400_000;
export const SCHEMA = 1;
/** utm_source values the counter records (CAMPAIGN_SOURCES in apps/web/lib/campaign-visit.ts); anything else counts as `other`. */
export const VISIT_CHANNELS = ['instagram', 'x', 'facebook', 'tiktok', 'threads', 'youtube', 'reddit', 'other'];
const SEARCH_RE = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex|startpage|search\.brave)\./i;
const PIECE_NUMBERS = { reach: 'reach', views: 'views', avgWatchSec: 'avg_watch_sec', held3sPct: 'held_3s_pct', shares: 'shares', saves: 'saved', follows: 'follows', likes: 'like_count', comments: 'comments_count' };
const BLIND_DAYS = 14;
const BLIND_SIZE = 10;

/** The seven whole UTC days before the day of `nowMs` (Thursday to Wednesday on a Thursday). */
export function weekWindowFor(nowMs) {
  const endMs = Math.floor(nowMs / DAY_MS) * DAY_MS;
  return { startMs: endMs - 7 * DAY_MS, endMs, start: new Date(endMs - 7 * DAY_MS).toISOString(), end: new Date(endMs).toISOString() };
}

const inside = (iso, w) => {
  const at = Date.parse(iso ?? '');
  return Number.isFinite(at) && at >= w.startMs && at < w.endMs;
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * First-party counter (`fetchCampaignVisits`: `{ rows: [{ campaign, pageviews }], bySource: [{ source, pageviews }], note }`)
 * → `{ total, byChannel, byFamily, note }`. `byChannel` comes from `bySource`: a source outside
 * VISIT_CHANNELS counts as `other`, `unknown` (a visit recorded before the counter kept the
 * channel) stays `unknown`. Without `bySource` it is null and the total still counts.
 */
export function socialVisits(result) {
  const rows = Array.isArray(result?.rows) ? result.rows : null;
  if (!rows) return { total: null, byChannel: null, byFamily: null, note: result?.note ?? 'Campaign visits were not collected.' };
  const byFamily = Object.create(null);
  let total = 0;
  for (const row of rows) {
    const n = num(Number(row?.pageviews));
    if (n === null) continue;
    total += n;
    const family = String(row.campaign ?? 'other').split(':')[0] || 'other';
    byFamily[family] = (byFamily[family] ?? 0) + n;
  }
  const sources = Array.isArray(result?.bySource) ? result.bySource : null;
  let byChannel = null;
  if (sources) {
    byChannel = Object.create(null);
    for (const s of sources) {
      const n = num(Number(s?.pageviews));
      if (n === null) continue;
      const raw = typeof s?.source === 'string' ? s.source.toLowerCase() : 'unknown';
      const channel = raw === 'unknown' || VISIT_CHANNELS.includes(raw) ? raw : 'other';
      byChannel[channel] = (byChannel[channel] ?? 0) + n;
    }
  }
  const note = sources ? result.note : `${result.note ?? ''} The counter gave no split by channel, so visits are not split by channel.`.trim();
  return { total, byChannel: byChannel && { ...byChannel }, byFamily: { ...byFamily }, note };
}

/** growth-data's `traffic` → the site block. Search = referrers that are search engines. */
export function siteBlock(traffic, trafficNote) {
  if (!traffic) return { visitors: null, pageviews: null, topReferrers: null, searchPageviews: null, note: trafficNote ?? 'Traffic was not collected.' };
  const refs = Array.isArray(traffic.topReferrers) ? traffic.topReferrers : null;
  return {
    visitors: num(traffic.visitors),
    pageviews: num(traffic.pageviews),
    topReferrers: refs ? refs.slice(0, 10).map((r) => ({ referrer: String(r.referrer ?? ''), pageviews: num(r.pageviews) ?? 0 })) : null,
    searchPageviews: refs ? refs.filter((r) => SEARCH_RE.test(String(r.referrer ?? ''))).reduce((a, r) => a + (num(r.pageviews) ?? 0), 0) : null,
    note: null,
  };
}

/** One row per posted piece of the window and platform, with its stored numbers (`null` = no number). */
export function piecesOf(records, posted, w) {
  const byPost = new Map((posted ?? []).filter((p) => p?.platformPostId).map((p) => [`${p.platform}/${p.platformPostId}`, p]));
  return (records ?? []).filter((r) => inside(r?.postedAt, w)).map((r) => {
    const item = byPost.get(`${r.platform}/${r.postId}`);
    const numbers = Object.fromEntries(Object.entries(PIECE_NUMBERS).map(([k, field]) => [k, num(r[field])]));
    return { platform: r.platform, postId: String(r.postId ?? ''), mediaKind: r.mediaKind ?? item?.mediaKind ?? 'photo', campaign: r.campaign ?? null, postedAt: r.postedAt, url: item?.url ?? null, ...numbers };
  }).sort((a, b) => a.postedAt.localeCompare(b.postedAt));
}

/** Sum of per-day group counts pushed from the PC (`social/metrics/groups/<day>.json`). No file in the window = no data, never zero. */
export function groupsBlock(days, w) {
  const mine = (days ?? []).filter((d) => d && inside(`${d.date}T12:00:00Z`, w));
  if (!mine.length) return { offered: null, pressed: null, removals: null, warnings: null, confirmed: null, stillUp: null, reactions: null, replies: null, days: 0, note: 'No data: the PC sent no counts this week (it may have been off).' };
  const sum = (k) => mine.reduce((a, d) => a + (num(d[k]) ?? 0), 0);
  // What the comments were worth, only from days that say so: read back after posting, still up the next day, and the reactions and replies on those.
  const worth = (k) => (mine.some((d) => num(d[k]) !== null) ? sum(k) : null);
  return { offered: sum('offered'), pressed: sum('pressed'), removals: sum('removals'), warnings: sum('warnings'), confirmed: worth('confirmed'), stillUp: worth('stillUp'), reactions: worth('reactions'), replies: worth('replies'), days: mine.length, note: null };
}

/** Up to 10 recently posted pieces the Opus judge scored, one per campaign, without its scores. */
export function blindSet(posted, nowMs) {
  const seen = new Set();
  const out = [];
  const recent = (posted ?? []).filter((p) => p.item?.critique?.judge?.scores && nowMs - Date.parse(p.item.postedAt) <= BLIND_DAYS * DAY_MS && Date.parse(p.item.postedAt) <= nowMs)
    .sort((a, b) => b.item.postedAt.localeCompare(a.item.postedAt) || (a.item.platform === 'instagram' ? -1 : 1));
  for (const { id, item } of recent) {
    const key = item.campaign ?? id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id, platform: item.platform, mediaKind: item.mediaKind ?? 'photo', body: String(item.body ?? '').slice(0, 2200), onScreenText: item.onScreenText ?? null, why: String(item.why ?? '').slice(0, 1500), postedAt: item.postedAt });
    if (out.length === BLIND_SIZE) break;
  }
  return out;
}

/** The weekly file. Every input is already loaded. */
export function buildWeekly({ nowMs, growth, visits, records, posted, pipeline, pipelineNote, groups }) {
  const w = weekWindowFor(nowMs);
  const followers = growth?.followers?.platforms ?? null;
  return {
    _readme: 'Written every Thursday by scripts/social/learning/collect.mjs (routine-fable-thursday-learning.yml). Numbers only; null means not measured, never zero. Read by the Thursday review and by Tree on Monday.',
    schema: SCHEMA,
    week: isoWeek(nowMs),
    window: { start: w.start, end: w.end },
    generatedAt: new Date(nowMs).toISOString(),
    visits: socialVisits(visits),
    site: siteBlock(growth?.traffic ?? null, growth?.trafficNote),
    posts: growth?.posts?.thisWeek ?? null,
    followers,
    pieces: piecesOf(records, posted, w),
    pipeline: pipeline ?? null,
    pipelineNote: pipeline ? null : (pipelineNote ?? 'The pipeline could not be read.'),
    groups: groupsBlock(groups, w),
    warnings: Array.isArray(growth?.warnings) ? growth.warnings.slice(0, 20) : [],
  };
}

function readDir(dir, ext = '.json') {
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(ext)).sort();
  } catch {
    return [];
  }
  return files.flatMap((f) => {
    try {
      return [{ id: f.slice(0, -ext.length), item: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }];
    } catch {
      return [];
    }
  });
}

function flag(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(argv = process.argv.slice(2)) {
  const nowMs = flag(argv, 'now') ? Date.parse(flag(argv, 'now')) : Date.now();
  if (!Number.isFinite(nowMs)) throw new Error('--now must be an ISO time');
  const outDir = path.resolve(flag(argv, 'out-dir') ?? path.join(ROOT, '.scratch', 'thursday'));
  const { collect } = await import('../../marjorie/growth-data.mjs');
  const { fetchCampaignVisits } = await import('../../marjorie/lib/growth-campaign-visits.mjs');
  const { serviceClient } = await import('../../lib/supabase.mjs');
  const { readPostMetrics } = await import('../lib/post-metrics.mjs');
  const { readWeek } = await import('../lib/week-funnel.mjs');
  const { loadStrategyParams } = await import('../lib/strategy-params.mjs');
  const { fetchLedgerRows } = await import('../weekly-scorecard.mjs');

  const w = weekWindowFor(nowMs);
  const db = serviceClient(process.env);
  const weekEnding = new Date(w.endMs - DAY_MS).toISOString().slice(0, 10);
  const growth = await collect({ weekEnding, supabase: db }).catch((err) => ({ warnings: [`growth-data: ${String(err?.message ?? err).slice(0, 200)}`] }));
  const visits = await fetchCampaignVisits(db, { startMs: w.startMs - 1, endMs: w.endMs - 1 });
  const posted = readDir(path.join(ROOT, 'social', 'posted'));
  let pipeline = null;
  let pipelineNote = null;
  try {
    const on = ['reel', 'carousel', 'story'].filter((k) => loadStrategyParams(ROOT).media.allowedKinds.includes(k));
    pipeline = on.length ? readWeek({ root: ROOT, on, now: nowMs, feedback: fetchLedgerRows(path.join(ROOT, 'social', 'feedback')), repo: process.env.GITHUB_REPOSITORY }) : null;
    if (!on.length) pipelineNote = 'No reel, swipe or story lane is listed in strategy-params.';
  } catch (err) {
    pipelineNote = `The pipeline could not be read: ${String(err?.message ?? err).split('\n')[0].slice(0, 160)}`;
  }
  const weekly = buildWeekly({
    nowMs, growth, visits, pipeline, pipelineNote,
    records: readPostMetrics(path.join(ROOT, 'social', 'metrics', 'posts')),
    posted: posted.map((p) => p.item),
    groups: readDir(path.join(ROOT, 'social', 'metrics', 'groups')).map((d) => d.item),
  });
  const text = `${JSON.stringify(weekly, null, 2)}\n`;
  const file = path.join(ROOT, 'social', 'metrics', 'weekly', `${weekly.week}.json`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'weekly.json'), text);
  writeFileSync(path.join(outDir, 'blind.json'), `${JSON.stringify({ week: weekly.week, pieces: blindSet(posted, nowMs) }, null, 2)}\n`);
  const milestone = milestoneFor(nowMs);
  if (milestone) writeFileSync(path.join(outDir, 'milestone.json'), `${JSON.stringify(milestone, null, 2)}\n`);
  console.log(`thursday collect: ${weekly.week}, ${weekly.pieces.length} measured piece rows, visits from social ${weekly.visits.total ?? 'not measured'}.`);
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `week=${weekly.week}\n`, { flag: 'a' });
  return 0;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/social/learning/collect.mjs')) {
  const { runMain } = await import('../../lib/cli.mjs');
  runMain(main, { name: 'thursday-collect' });
}
