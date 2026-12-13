// The weekly mix: how the open reel slots are divided between the formats
// (docs/specs/2026-12-13-social-growth-engine.md section 8, docs/social/results.md).
//
// Our numbers are tiny, so doing nothing is the normal outcome, and "not enough
// data" the normal reason. Slots move only when one format clearly stands apart
// from the rest (lib/mix-evidence.mjs). A move uses its evidence up: from then on
// only newer pieces count. Without a new proof the mix slides slowly back to the
// starting one, so a lucky streak never stays for good.
//
// It divides slots and nothing else. Daily caps, the list of formats, their
// once-a-week limit and the topics live elsewhere, and `loadMix` returns nothing but shares.
import { MIX_FORMATS, STARTING_SHARES, formatName } from './reel-formats.mjs';
import { MIN_PIECES, PROOF, judgeFormats } from './mix-evidence.mjs';
import { SETTLE_HOURS, isSettled, median } from './reel-results.mjs';

export { loadMix } from './mix-file.mjs';

/** Twelve weeks: a format with one piece a week must be able to reach MIN_PIECES and go on from there. */
export const WINDOW_DAYS = 84;
/** At most this part of all slots changes hands in a week. */
export const MAX_MOVE = 0.2;
/** A format that is not dropped keeps this much: about a piece a week, so that it can be judged again. */
export const MIN_SHARE = 0.1;
/** Without a new proof this part of the way back to the starting mix, every week. */
export const PULL_BACK = 0.05;
export const LOW_WEEKS_TO_DROP = 3;
/** Then a dropped format gets a second, small trial. */
export const TRIAL_AFTER_WEEKS = 8;
const DAY_MS = 86_400_000;
const IDS = Object.keys(MIX_FORMATS);

const round = (v, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits;
const pct = (share) => `${Math.round(share * 100)}%`;
const sum = (list) => list.reduce((a, b) => a + b, 0);
const names = (ids) => ids.map(formatName).join(' and ');

/** ISO week of a date, `2026-W51`. */
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const week = Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
/** Decided from Sunday on, because the weekly plan is written on Monday before the snapshot runs. */
export const weekToDecide = (now) => isoWeek(new Date(now.getTime() + DAY_MS));

/** Takes `amount` from `givers` and hands it to `takers`, both in proportion to `weight`. Nobody goes below `floor`. Returns what moved. */
function shift(shares, givers, takers, amount, floor) {
  const spare = givers.map((id) => [id, Math.max(0, shares[id] - floor)]);
  const total = sum(spare.map(([, s]) => s));
  const moved = Math.min(amount, total);
  if (!(moved > 0) || !takers.length) return 0;
  const weight = sum(takers.map((id) => STARTING_SHARES[id]));
  for (const [id, s] of spare) shares[id] -= (moved * s) / total;
  for (const id of takers) shares[id] += (moved * STARTING_SHARES[id]) / weight;
  return moved;
}

/**
 * The mix for the coming week. Once decided, a week keeps its mix: `previous` is returned as it is.
 * `pieces` = lib/reel-results.mjs measuredPieces, all of them. `previous` = lib/mix-file.mjs readMix, sound or null.
 */
export function decideMix({ pieces, previous, now }) {
  const forWeek = weekToDecide(now);
  if (previous?.forWeek === forWeek) return previous;

  const nowMs = now.getTime();
  const before = previous?.shares ?? { ...STARTING_SHARES };
  const trialFrom = { ...previous?.trialFrom };
  const droppedAt = { ...previous?.droppedAt };
  const was = (previous?.dropped ?? []).filter((id) => IDS.includes(id));
  const inWindow = pieces.filter((p) => isSettled(p, now) && nowMs - Date.parse(p.postedAt) <= WINDOW_DAYS * DAY_MS && !(Date.parse(p.postedAt) <= Date.parse(trialFrom[p.format])));
  // Used once: what led to the last move does not lead to the next.
  const found = judgeFormats(inWindow.filter((p) => !(Date.parse(p.postedAt) <= Date.parse(previous?.evidenceFrom))));

  // Dropping is its own question, asked three weeks in a row, so it looks at the whole window.
  const whole = judgeFormats(inWindow);
  const judged = IDS.filter((id) => whole[id].score !== null);
  const usual = median(judged.map((id) => whole[id].score));
  const lastLook = Date.parse(previous?.decidedAt ?? 0);
  const isNew = (id) => inWindow.some((p) => p.format === id && Date.parse(p.postedAt) + SETTLE_HOURS * 3_600_000 > lastLook);
  const lowWeeks = {};
  for (const id of IDS) {
    const had = previous?.evidence?.[id]?.lowWeeks ?? 0;
    // A week without a new piece proves nothing again.
    if (was.includes(id) || judged.length < 3 || !judged.includes(id) || !isNew(id)) lowWeeks[id] = had;
    else lowWeeks[id] = whole[id].score < usual / 2 && whole[id].z <= -PROOF ? had + 1 : 0;
  }

  const fresh = IDS.filter((id) => !was.includes(id) && lowWeeks[id] >= LOW_WEEKS_TO_DROP);
  // A trial waits until the slots of every dropped format are handed out.
  const busy = fresh.length > 0 || was.some((id) => before[id] > 0.0005);
  const back = was.filter((id) => !busy && nowMs - Date.parse(droppedAt[id]) >= TRIAL_AFTER_WEEKS * 7 * DAY_MS);
  const dropped = IDS.filter((id) => fresh.includes(id) || (was.includes(id) && !back.includes(id)));
  for (const id of fresh) droppedAt[id] = now.toISOString();
  for (const id of back) {
    trialFrom[id] = now.toISOString();
    delete droppedAt[id];
    lowWeeks[id] = 0;
  }

  const shares = { ...before };
  const live = IDS.filter((id) => !dropped.includes(id));
  const canGrow = live.filter((id) => !MIX_FORMATS[id].weekly);
  const proven = (id, sign) => found[id].z !== null && found[id].z * sign >= PROOF;
  const best = canGrow.filter((id) => proven(id, 1)).sort((a, b) => found[b].z - found[a].z)[0];
  const worst = live.filter((id) => proven(id, -1) && shares[id] > MIN_SHARE + 0.001);
  const leaving = dropped.filter((id) => shares[id] > 0.0005);
  const reasons = [];
  let moved = 0;

  // One thing a week, so that each week's change has one reason.
  if (leaving.length && canGrow.length) {
    moved = shift(shares, leaving, canGrow, MAX_MOVE, 0);
    reasons.push(`${pct(moved)} of the slots go from ${names(leaving)} to the other formats.`);
  } else if (back.length) {
    const others = live.filter((id) => !back.includes(id));
    for (const id of back) moved += shift(shares, others, [id], Math.min(MIN_SHARE - shares[id], MAX_MOVE - moved), MIN_SHARE);
    reasons.push(`${names(back)} gets a second, small trial after ${TRIAL_AFTER_WEEKS} weeks.`);
  } else if (best) {
    moved = shift(shares, canGrow.filter((id) => id !== best), [best], MAX_MOVE, MIN_SHARE);
    if (moved) reasons.push(`${pct(moved)} of the slots move to ${formatName(best)} (now ${pct(shares[best])}): it clearly holds viewers better than the rest.`);
  } else if (worst.length) {
    moved = shift(shares, worst, canGrow.filter((id) => !worst.includes(id)), MAX_MOVE, MIN_SHARE);
    if (moved) reasons.push(`${pct(moved)} of the slots move away from ${names(worst)}: it clearly holds viewers worse than the rest.`);
  }
  const measured = moved > 0.0005 && !back.length;
  if (moved <= 0.0005) {
    const base = sum(live.map((id) => STARTING_SHARES[id])) || 1;
    for (const id of live) shares[id] += PULL_BACK * (STARTING_SHARES[id] / base - shares[id]);
    const away = sum(live.map((id) => Math.abs(STARTING_SHARES[id] / base - before[id]))) / 2;
    const enough = IDS.some((id) => found[id].z !== null);
    const counts = IDS.map((id) => `${formatName(id)} ${found[id].pieces}`).join(', ');
    reasons.push(enough ? 'No format clearly stands apart from the rest.' : `Not enough data yet. A format is judged from ${MIN_PIECES} pieces with 50 views each; so far: ${counts}.`);
    reasons.push(away >= 0.01 ? 'So the mix goes a small step back towards the starting one.' : 'So the mix stays.');
  }
  const weeklyBest = live.filter((id) => MIX_FORMATS[id].weekly && proven(id, 1));
  if (weeklyBest.length) reasons.push(`${names(weeklyBest)} holds viewers better than the rest, but goes out at most once a week.`);
  for (const id of dropped) reasons.push(`${formatName(id)} is out since ${droppedAt[id].slice(0, 10)}: below half of our usual result for ${LOW_WEEKS_TO_DROP} weeks. Redesign it before its second trial, ${TRIAL_AFTER_WEEKS} weeks after that date.`);
  for (const id of live) if (lowWeeks[id] > 0) reasons.push(`${formatName(id)} was below half of our usual result, week ${lowWeeks[id]} of ${LOW_WEEKS_TO_DROP} before it is dropped.`);

  return {
    _readme: 'Written by scripts/social/growth-snapshot.mjs, read by the reel planner through loadMix (scripts/social/lib/reel-mix.mjs). It divides the open reel slots and nothing else. See docs/social/results.md.',
    forWeek,
    decidedAt: now.toISOString(),
    outcome: moved > 0.0005 ? 'changed' : IDS.some((id) => found[id].z !== null) ? 'unchanged' : 'not enough data',
    shares: Object.fromEntries(IDS.map((id) => [id, round(shares[id], 4)])),
    previousShares: Object.fromEntries(IDS.map((id) => [id, round(before[id], 4)])),
    dropped,
    droppedAt,
    trialFrom,
    evidenceFrom: measured ? now.toISOString() : (previous?.evidenceFrom ?? null),
    reasons,
    evidence: Object.fromEntries(IDS.map((id) => [id, { pieces: found[id].pieces, score: found[id].score === null ? null : round(found[id].score, 2), z: found[id].z === null ? null : round(found[id].z, 2), lowWeeks: lowWeeks[id] }])),
  };
}
