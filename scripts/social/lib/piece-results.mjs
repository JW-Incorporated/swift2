// Last week's best and worst pieces with their real numbers, for the writers: Tree (tree-inputs.json `results`,
// prepare-draft-inputs.mjs) and the caption writer (captions/write.mjs, the <results> block). Until 2026-12-21 reach,
// watch time and site visits reached no drafter at all; only Thursday's Discord list ranked pieces, for a person.
// Plain node, no AI, no network: it reads what Actions already commit.
//   - social/metrics/posts/<month>/*.json   per piece and platform, daily (growth-snapshot.yml)
//   - social/posted/*.json                  what the piece was (kind, title, opening words)
//   - social/metrics/weekly/<week>.json     site visits per campaign family (Thursday's collect.mjs), when one exists
// One ranking for everybody: `scoreOf` and `rankPieces` are also what Thursday's list uses (learning/scorecard.mjs).
// Null always means "not measured", never zero. Site visits are counted per campaign FAMILY and week
// (apps/web/lib/campaign-visit.ts keeps no finer row on purpose), so a piece carries its family's number, marked shared.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { piecesOf, weekWindowFor } from '../learning/collect.mjs';
import { readPostMetrics } from './post-metrics.mjs';

export const RESULTS_SIZE = 3;
const OPENING_CHARS = 110;

/** Views, or reach where a platform gives no views. Null: the piece has no number to rank by. */
export const scoreOf = (p) => (typeof p.views === 'number' ? p.views : typeof p.reach === 'number' ? p.reach : null);
const unitOf = (p) => (typeof p.views === 'number' ? 'views' : 'reach');

/** Measured pieces, best first. Ties: newest first, then by name, so the same files always give the same list. */
export function rankPieces(pieces) {
  return pieces.filter((p) => scoreOf(p) !== null).sort((a, b) => scoreOf(b) - scoreOf(a) || String(b.postedAt).localeCompare(String(a.postedAt)) || String(a.piece ?? a.postId).localeCompare(String(b.piece ?? b.postId)));
}

const firstLine = (text) => {
  const line = String(text ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return line.length <= OPENING_CHARS ? line : `${line.slice(0, line.lastIndexOf(' ', OPENING_CHARS))} ...`;
};
const familyOf = (campaign) => String(campaign ?? '').split(':')[0] || null;

/** The newest weekly file's visits per campaign family: `{ week, byFamily }`, or null when no file holds any. */
export function visitsOf(weeklies) {
  const newest = (weeklies ?? []).filter((w) => w?.visits?.byFamily && typeof w.week === 'string').sort((a, b) => b.week.localeCompare(a.week))[0];
  return newest ? { week: newest.week, byFamily: newest.visits.byFamily } : null;
}

/**
 * Pure. `records`: the metrics records, `posted`: the posted items, `weeklies`: the weekly files, all already read.
 * A piece sent to several platforms is one row, with the numbers of the platform where it scored highest.
 * `best` holds only pieces that beat the lowest score and `worst` only pieces under the highest, at most
 * RESULTS_SIZE each and never the same piece twice: a list of ties teaches nothing, so it is said in `note` instead.
 */
export function buildResults({ records, posted, weeklies = [], nowMs }) {
  const w = weekWindowFor(nowMs);
  const items = new Map((posted ?? []).filter((p) => p?.platformPostId).map((p) => [`${p.platform}/${p.platformPostId}`, p]));
  const raw = new Map((records ?? []).map((r) => [`${r.platform}/${r.postId}`, r]));
  const visits = visitsOf(weeklies);
  const byPiece = new Map();
  for (const row of piecesOf(records, posted, w)) {
    const item = items.get(`${row.platform}/${row.postId}`) ?? {};
    const record = raw.get(`${row.platform}/${row.postId}`) ?? {};
    const piece = item.reelId ?? item.pieceId ?? record.reelId ?? row.campaign ?? row.postId;
    const family = familyOf(row.campaign ?? item.campaign);
    const sent = visits && family && typeof visits.byFamily[family] === 'number' ? { family, week: visits.week, pageviews: visits.byFamily[family], sharedByFamily: true } : null;
    const full = {
      piece, kind: row.mediaKind, platform: row.platform, postedAt: row.postedAt, title: item.title ?? null, opening: firstLine(item.body),
      reach: row.reach, views: row.views, avgWatchSec: row.avgWatchSec, held3sPct: row.held3sPct, durationSec: typeof record.durationSec === 'number' ? record.durationSec : (item.video?.durationSec ?? null),
      likes: row.likes, comments: row.comments, saves: row.saves, shares: row.shares, siteVisits: sent,
    };
    const had = byPiece.get(piece);
    if (!had || (scoreOf(full) ?? -1) > (scoreOf(had) ?? -1)) byPiece.set(piece, full);
  }
  const all = [...byPiece.values()];
  const ranked = rankPieces(all);
  const base = { v: 1, window: { start: w.start, end: w.end }, posted: all.length, measured: ranked.length, best: [], worst: [], siteVisits: visits ? `counted per campaign family for week ${visits.week}, shared by every piece of the family, never per piece` : 'not measured per piece, and no weekly count per campaign family is on disk yet' };
  if (ranked.length < 2) return { ...base, note: `${ranked.length} piece(s) of the last seven days have numbers: too few to compare.` };
  const top = scoreOf(ranked[0]);
  const bottom = scoreOf(ranked.at(-1));
  if (top === bottom) return { ...base, note: `All ${ranked.length} measured pieces of the last seven days scored ${top} ${unitOf(ranked[0])}: the ranking says nothing.` };
  const most = Math.min(RESULTS_SIZE, Math.floor(ranked.length / 2));
  const best = ranked.slice(0, most).filter((p) => scoreOf(p) > bottom);
  // Lowest first; among equals the newest, the ones a writer still remembers.
  const worst = [...ranked].sort((a, b) => scoreOf(a) - scoreOf(b) || String(b.postedAt).localeCompare(String(a.postedAt))).slice(0, most).filter((p) => scoreOf(p) < top);
  const tied = ranked.filter((p) => scoreOf(p) === bottom).length;
  return { ...base, best, worst, note: tied > worst.length ? `${tied} pieces tie at ${bottom} ${unitOf(ranked.at(-1))}; the ${worst.length} newest are listed as the worst.` : null };
}

const day = (iso) => String(iso ?? '').slice(0, 10);
const say = (v, text) => (typeof v === 'number' ? [text(v)] : []);
/** Likes and the like are only worth a word when there were any. */
const some = (v, one, many) => (typeof v === 'number' && v > 0 ? [`${v} ${v === 1 ? one : many}`] : []);

/** One piece as one line of plain words. Only numbers that were measured are named. */
export function resultLine(p) {
  const numbers = [
    ...say(p.views, (v) => `${v} ${v === 1 ? 'view' : 'views'}`),
    ...say(p.reach, (v) => `reached ${v} ${v === 1 ? 'account' : 'accounts'}`),
    ...say(p.avgWatchSec, (v) => `watched ${v}s on average${typeof p.durationSec === 'number' ? ` of ${Math.round(p.durationSec * 10) / 10}s` : ''}`),
    ...say(p.held3sPct, (v) => `${v}% stayed past 3s`),
    ...some(p.likes, 'like', 'likes'), ...some(p.comments, 'comment', 'comments'), ...some(p.saves, 'save', 'saves'), ...some(p.shares, 'share', 'shares'),
    ...(p.siteVisits ? [`its campaign family "${p.siteVisits.family}" sent ${p.siteVisits.pageviews} site visits in ${p.siteVisits.week} (all its pieces together)`] : []),
  ];
  const what = p.title ? `"${p.title}"` : p.piece;
  return `- ${p.kind} ${what} (${p.platform}, ${day(p.postedAt)}): ${numbers.join(', ')}.${p.opening ? ` It opened: "${p.opening}"` : ''}`;
}

/** The block a writer reads. `''` when there is nothing to compare, so no prompt carries an empty list. */
export function renderResults(results) {
  if (!results || (!results.best.length && !results.worst.length)) return '';
  return [
    `How the pieces of ${day(results.window.start)} to ${day(new Date(Date.parse(results.window.end) - 1).toISOString())} did (${results.measured} of ${results.posted} have numbers):`,
    ...(results.best.length ? ['Did best:', ...results.best.map(resultLine)] : []),
    ...(results.worst.length ? ['Did worst:', ...results.worst.map(resultLine)] : []),
    ...(results.note ? [results.note] : []),
    `Site visits: ${results.siteVisits}.`,
  ].join('\n');
}

function readJsonDir(dir) {
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch {
    return [];
  }
  return files.flatMap((f) => {
    try {
      return [JSON.parse(readFileSync(path.join(dir, f), 'utf8'))];
    } catch {
      return [];
    }
  });
}

/** `buildResults` over the checkout at `root`. Missing folders are empty lists: then the result says "too few". */
export function readResults(root, nowMs) {
  const social = path.join(root, 'social');
  return buildResults({ records: readPostMetrics(path.join(social, 'metrics', 'posts')), posted: readJsonDir(path.join(social, 'posted')), weeklies: readJsonDir(path.join(social, 'metrics', 'weekly')), nowMs });
}

/** The block for a prompt, or '' when it cannot be read: results are a help, never a reason to hold a caption back. */
export function resultsText(root, nowMs) {
  try {
    return renderResults(readResults(root, nowMs));
  } catch {
    return '';
  }
}
