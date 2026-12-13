// The weekly mix: how the open reel slots are divided between the formats, from
// what the last four weeks showed, eight for a once-a-week format (docs/specs/2026-12-13-social-growth-engine.md
// section 8, docs/social/results.md). Writes social/metrics/reels/mix.json, which
// the planner reads through `loadMix`.
//
// Our numbers are tiny, so doing nothing is the normal outcome. A format is
// judged only with MIN_PIECES pieces that each had enough viewers, and slots move
// only when the winner stays ahead without its best piece and the loser without
// its worst. This is a guard against luck, not a proof.
//
// It divides slots and nothing else. Daily caps, the list of formats, their
// once-a-week limit and the topics live elsewhere, and `loadMix` returns nothing but shares.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MIX_FORMATS, STARTING_SHARES, formatName } from './reel-formats.mjs';
import { holdScores, isSettled, median } from './reel-results.mjs';

export const MIX_FILE = 'social/metrics/reels/mix.json';
export const WINDOW_DAYS = 28;
/** A once-a-week format needs longer to reach MIN_PIECES. */
const WEEKLY_WINDOW_DAYS = 56;
const windowOf = (format) => (MIX_FORMATS[format]?.weekly ? WEEKLY_WINDOW_DAYS : WINDOW_DAYS);
/** Pieces with enough viewers before a format is judged at all. */
export const MIN_PIECES = 5;
/** At most this part of all slots changes hands in a week. */
export const MAX_MOVE = 0.2;
/** A format that is not dropped keeps this much, or it could never show that it got better. */
export const MIN_SHARE = 0.05;
export const LOW_WEEKS_TO_DROP = 3;
/** Follows count for 30% of the score, but only once there are this many in the window. */
const MIN_FOLLOWS = 10;
const FOLLOW_WEIGHT = 0.3;
const DAY_MS = 86_400_000;
const IDS = Object.keys(MIX_FORMATS);

const round = (v, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits;
const pct = (share) => `${Math.round(share * 100)}%`;
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** ISO week of a date, `2026-W51`. */
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const week = Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
/** Decided from Sunday on, because the weekly plan is written on Monday before the snapshot runs. */
export const weekToDecide = (now) => isoWeek(new Date(now.getTime() + DAY_MS));

/** Shares of known formats, summing to 1; null when `raw` holds none that can be used. */
function cleanShares(raw) {
  const usable = IDS.map((id) => [id, raw?.[id]]).filter(([, v]) => typeof v === 'number' && v >= 0 && v <= 1);
  const total = sum(usable.map(([, v]) => v));
  if (usable.length !== IDS.length || !(total > 0)) return null;
  return Object.fromEntries(usable.map(([id, v]) => [id, v / total]));
}

/** The stored file as it is, or null. For `decideMix` only. */
export function readMixFile(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, MIX_FILE), 'utf8'));
  } catch {
    return null;
  }
}

/** For the planner: `{ shares, dropped, reasons }`. A missing or damaged file gives the starting mix. */
export function loadMix(root) {
  const raw = readMixFile(root);
  const shares = cleanShares(raw?.shares);
  if (!shares) return { shares: { ...STARTING_SHARES }, dropped: [], reasons: ['No measured mix yet: the starting mix of the plan.'] };
  const list = (v) => (Array.isArray(v) ? v : []);
  return { shares, dropped: list(raw.dropped).filter((id) => IDS.includes(id)), reasons: list(raw.reasons).filter((r) => typeof r === 'string') };
}

/** Follows per view, over the platforms that report follows. */
function follows(pieces) {
  let got = 0;
  let views = 0;
  for (const p of pieces) {
    for (const { numbers: n } of Object.values(p.on)) {
      if (typeof n?.follows !== 'number' || !(n.views > 0)) continue;
      got += n.follows;
      views += n.views;
    }
  }
  return { got, rate: views ? got / views : 0 };
}

/** `{ [format]: { pieces, score, low, high } }`; score is null below MIN_PIECES. `low`/`high`: without the best / the worst piece. */
export function scoreFormats(pieces) {
  const holds = holdScores(pieces);
  const everyone = follows(pieces);
  const out = {};
  for (const id of IDS) {
    const mine = pieces.filter((p) => p.format === id && holds.has(p.reelId));
    const list = mine.map((p) => holds.get(p.reelId)).sort((a, b) => a - b);
    const withFollows = (hold) => (everyone.got >= MIN_FOLLOWS ? hold * (1 - FOLLOW_WEIGHT) + (follows(mine).rate / everyone.rate) * FOLLOW_WEIGHT : hold);
    out[id] = { pieces: list.length, score: null };
    if (list.length < MIN_PIECES) continue;
    Object.assign(out[id], { score: withFollows(median(list)), low: withFollows(median(list.slice(0, -1))), high: withFollows(median(list.slice(1))) });
  }
  return out;
}

/**
 * The mix for the coming week. Once decided, a week keeps its mix: `previous` is returned as it is.
 * `pieces` = lib/reel-results.mjs measuredPieces, all of them.
 */
export function decideMix({ pieces, previous, now }) {
  const forWeek = weekToDecide(now);
  if (previous?.forWeek === forWeek && cleanShares(previous.shares)) return previous;

  const before = cleanShares(previous?.shares) ?? { ...STARTING_SHARES };
  const recent = pieces.filter((p) => isSettled(p, now) && now.getTime() - Date.parse(p.postedAt) <= windowOf(p.format) * DAY_MS);
  const scores = scoreFormats(recent);
  const judged = IDS.filter((id) => scores[id].score !== null);
  const usual = median(judged.map((id) => scores[id].score));
  const reasons = [];

  // Weeks in a row below half of the median. A week without a new piece proves nothing again, so it does not count.
  const seenBefore = new Set(previous?.seen ?? []);
  const lowWeeks = {};
  for (const id of IDS) {
    const had = previous?.evidence?.[id]?.lowWeeks ?? 0;
    const isNew = recent.some((p) => p.format === id && !seenBefore.has(p.reelId));
    if (!judged.includes(id) || judged.length < 3 || !isNew) lowWeeks[id] = had;
    else lowWeeks[id] = scores[id].score < usual / 2 ? had + 1 : 0;
  }
  const dropped = IDS.filter((id) => previous?.dropped?.includes(id) || lowWeeks[id] >= LOW_WEEKS_TO_DROP);

  const shares = { ...before };
  const canGrow = IDS.filter((id) => !MIX_FORMATS[id].weekly && !dropped.includes(id));
  const best = canGrow.filter((id) => judged.includes(id)).sort((a, b) => scores[b].score - scores[a].score)[0];
  const takes = {};
  let proven = false;
  for (const id of dropped) if (shares[id] > 0 && canGrow.length) takes[id] = shares[id];
  for (const id of judged) {
    if (!best || id === best || takes[id] || dropped.includes(id) || scores[best].low <= scores[id].high) continue;
    const spare = Math.max(0, shares[id] - MIN_SHARE);
    takes[id] = Math.min(spare, shares[id] * (1 - scores[id].score / scores[best].score));
    proven = true;
  }
  const wanted = sum(Object.values(takes));
  const factor = wanted > MAX_MOVE ? MAX_MOVE / wanted : 1;
  const moved = wanted * factor;
  for (const [id, take] of Object.entries(takes)) shares[id] -= take * factor;
  // A proven winner gets the slots. Without one, a dropped format's slots go to all that remain.
  const receivers = proven ? [best] : canGrow;
  const weight = sum(receivers.map((id) => before[id])) || 1;
  for (const id of receivers) shares[id] += moved * (before[id] ? before[id] / weight : 1 / receivers.length);

  for (const id of dropped) reasons.push(`${formatName(id)} is dropped: below half of our usual result for ${LOW_WEEKS_TO_DROP} weeks. It needs a redesign before it comes back.`);
  for (const id of judged) if (!dropped.includes(id) && lowWeeks[id] > 0) reasons.push(`${formatName(id)} was below half of our usual result, week ${lowWeeks[id]} of ${LOW_WEEKS_TO_DROP} before it is dropped.`);
  if (moved >= 0.005) {
    const from = Object.keys(takes).filter((id) => takes[id] * factor >= 0.005).map((id) => `${formatName(id)} (now ${pct(shares[id])})`);
    const to = receivers.map((id) => `${formatName(id)} (now ${pct(shares[id])})`);
    reasons.push(`${pct(moved)} of the slots move from ${from.join(' and ')} to ${to.join(' and ')}${proven ? ', which holds viewers best' : ''}.`);
  } else if (judged.length < 2) {
    const counts = IDS.map((id) => `${formatName(id)} ${scores[id].pieces}`).join(', ');
    reasons.push(`Not enough data, so the mix stays. A format is judged from ${MIN_PIECES} pieces with 50 views each; so far: ${counts}.`);
  } else if (!dropped.length) reasons.push('The formats are too close to call, so the mix stays.');

  return {
    _readme: 'Written by scripts/social/growth-snapshot.mjs, read by the reel planner through loadMix (scripts/social/lib/reel-mix.mjs). It divides the open reel slots and nothing else. To bring a redesigned format back: take it out of `dropped`, set its `lowWeeks` to 0 and give it a share. See docs/social/results.md.',
    forWeek,
    decidedAt: now.toISOString(),
    outcome: moved >= 0.005 ? 'changed' : judged.length < 2 ? 'not enough data' : 'unchanged',
    shares: Object.fromEntries(IDS.map((id) => [id, round(shares[id], 4)])),
    previousShares: Object.fromEntries(IDS.map((id) => [id, round(before[id], 4)])),
    dropped,
    reasons,
    evidence: Object.fromEntries(IDS.map((id) => [id, { pieces: scores[id].pieces, score: scores[id].score === null ? null : round(scores[id].score, 2), lowWeeks: lowWeeks[id] }])),
    seen: recent.map((p) => p.reelId).sort(),
  };
}
