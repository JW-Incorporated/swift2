// The reel part of the weekly scorecard: what went out, what won, what flopped,
// how we stand against the first targets, what changes next week and why. Written
// for a reader who does not code and has one minute. Pure; weekly-scorecard.mjs
// loads the files.
import { formatName } from './reel-formats.mjs';
import { MIN_PIECES } from './mix-evidence.mjs';
import { MIN_VIEWS, SETTLE_HOURS, holdOn, holdScores, isSettled, median } from './reel-results.mjs';

const DAY_MS = 86_400_000;
const PLATFORM_NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };
/** Spec section 8, "First targets, for 30 days after the first reel". */
export const TARGETS = { days: 30, reach: 100, hold: 0.4, commented: 0.5 };
/** With fewer pieces than the mix asks for, a median, a winner or a flop is an anecdote. A winner also needs a clear lead: 25% over the usual piece. */
const CLEAR = 0.25;

const isNumber = (v) => typeof v === 'number';
const pct = (v) => `${Math.round(v * 100)}%`;
/** For a value beside its goal: one decimal and never rounded up, so that 39.6% is not shown as 40%. */
const exact = (v) => String(Math.floor(v * 10 + 1e-6) / 10);
const nameOf = (p) => `"${p.title ?? p.reelId.replace(/-/g, ' ')}" (${formatName(p.format)})`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Comments over all platforms; null unless every platform it is on gave a number, or one already has a comment. */
function commentsOf(piece) {
  const counts = Object.values(piece.on).map((o) => o.numbers?.comments_count);
  const known = counts.filter(isNumber).reduce((a, b) => a + b, 0);
  return known > 0 || counts.every(isNumber) ? known : null;
}

/** One piece, one number: the average over the platforms where enough people saw it. */
function holdOf(piece) {
  const known = Object.keys(piece.on).map((name) => holdOn(piece, name)).filter(isNumber);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

function targetsOf(pieces, now) {
  const first = Math.min(...pieces.map((p) => Date.parse(p.postedAt)));
  const inTime = pieces.filter((p) => isSettled(p, now) && Date.parse(p.postedAt) - first <= TARGETS.days * DAY_MS);
  const measure = (values, summary, goal) => {
    const known = values.filter((v) => v !== null && v !== undefined);
    return { pieces: known.length, left: values.length - known.length, value: known.length >= MIN_PIECES ? summary(known) : null, goal };
  };
  return {
    day: Math.floor((now.getTime() - first) / DAY_MS) + 1,
    reach: measure(inTime.map((p) => p.on.instagram?.numbers?.reach), median, TARGETS.reach),
    hold: measure(inTime.map(holdOf), median, TARGETS.hold),
    commented: measure(inTime.map(commentsOf), (list) => list.filter((n) => n > 0).length / list.length, TARGETS.commented),
  };
}

/**
 * `pieces` = measuredPieces(all time). The window says what went out; what is judged are the
 * pieces whose numbers settled inside it, so a weekend piece is judged a week later, not never.
 * `null` when no reel ever went out and none is expected.
 */
export function buildReelReport({ pieces, troubles = [], mix = null, health = null, window }) {
  if (!pieces.length && !health?.reelsOnSince) return null;
  const now = new Date(window.endMs);
  const inside = (ms) => ms > window.startMs && ms <= window.endMs;
  const out = pieces.filter((p) => inside(Date.parse(p.postedAt)));
  const settled = pieces.filter((p) => inside(Date.parse(p.postedAt) + SETTLE_HOURS * 3_600_000));

  // Scored against everything settled in the four weeks before, so that a week of three is not its own yardstick.
  const recent = pieces.filter((p) => isSettled(p, now) && now.getTime() - Date.parse(p.postedAt) <= 35 * DAY_MS);
  const scores = holdScores(recent);
  const ranked = settled.filter((p) => scores.has(p.reelId)).sort((a, b) => scores.get(b.reelId) - scores.get(a.reelId));
  const comparable = ranked.length >= MIN_PIECES;
  const views = (p) => Math.max(0, ...Object.values(p.on).map((o) => o.numbers?.views ?? 0));
  const lost = troubles.filter((t) => inside(Date.parse(t.at ?? '')));
  return {
    out,
    perPlatform: Object.fromEntries(Object.keys(PLATFORM_NAMES).map((name) => [name, {
      posts: pieces.filter((p) => p.on[name] && inside(Date.parse(p.on[name].postedAt))).length,
      read: settled.filter((p) => p.on[name]?.numbers).map((p) => ({ ...p.on[name].numbers, hold: holdOn(p, name) })),
      settled: settled.filter((p) => p.on[name]).length,
    }])),
    won: comparable && scores.get(ranked[0].reelId) >= 1 + CLEAR ? ranked[0] : null,
    flopped: comparable && scores.get(ranked.at(-1).reelId) <= 1 - CLEAR ? ranked.at(-1) : null,
    comparable: ranked.length,
    settled: settled.length,
    mostSeen: settled.filter((p) => views(p) > 0).sort((a, b) => views(b) - views(a)).map((p) => ({ piece: p, views: views(p) }))[0] ?? null,
    targets: pieces.length ? targetsOf(pieces, now) : null,
    notSent: lost,
    mix: mix?.reasons ?? [],
    noPageInsights: health?.mayReadPageInsights === false,
  };
}

/** "watched 8.2 s (55%) on Instagram, 120 views": the platform that held best. */
function resultOf(piece) {
  const best = Object.keys(piece.on).map((name) => ({ name, hold: holdOn(piece, name), n: piece.on[name].numbers })).filter((o) => o.hold !== null).sort((a, b) => b.hold - a.hold)[0];
  const past3 = isNumber(best.n.held_3s_pct) ? `, ${Math.round(best.n.held_3s_pct)}% stayed past 3 seconds` : '';
  return `${best.n.views} views on ${PLATFORM_NAMES[best.name]}, watched for ${best.n.avg_watch_sec.toFixed(1)} of ${Math.round(piece.durationSec)} seconds${past3}`;
}

/** The middle value and the totals of one platform. A number nobody gave is left out, never written as 0. */
function platformLine(name, { read, settled }) {
  const middle = (key) => median(read.map((r) => r[key]));
  const total = (key) => {
    const known = read.map((r) => r[key]).filter(isNumber);
    return known.length ? known.reduce((a, b) => a + b, 0) : null;
  };
  const parts = [];
  for (const key of ['reach', 'views']) {
    const known = read.filter((r) => isNumber(r[key])).length;
    if (known) parts.push(`typical ${key} ${Math.round(middle(key))}${known < settled ? ` (known for ${known})` : ''}`);
  }
  for (const [key, word] of [['like_count', 'like'], ['comments_count', 'comment'], ['shares', 'share'], ['saved', 'save'], ['follows', 'new follower'], ['profile_visits', 'profile visit']]) {
    if (total(key) !== null) parts.push(plural(total(key), word));
  }
  const stale = read.filter((r) => Object.values(r.status ?? {}).includes('failed')).length;
  if (stale) parts.push(`${plural(stale, 'post')} could not be read fully, so the last good numbers are used`);
  return `${PLATFORM_NAMES[name]} (${plural(settled, 'piece')}): ${parts.length ? parts.join(', ') : 'no numbers yet'}`;
}

function targetLine({ day, reach, hold, commented }) {
  // Two goals say "above", the third "at least".
  const one = (label, t, show, met, why) => `${label} ${t.value === null ? `not enough data yet (${t.pieces} of ${MIN_PIECES} pieces)` : `${show(t.value)}, ${met(t.value) ? 'met' : 'not met'} (${t.pieces} pieces)`}${t.left ? `, ${t.left} left out ${why}` : ''}`;
  const share = (v) => `${exact(v * 100)}%`;
  return [
    one(`Typical Instagram reach above ${TARGETS.reach}:`, reach, exact, (v) => v > reach.goal, 'without a reach'),
    one(`watched for over ${pct(TARGETS.hold)} of the length:`, hold, share, (v) => v > hold.goal, `with under ${MIN_VIEWS} views or no watch time`),
    one('a comment on half of the pieces:', commented, share, (v) => v >= commented.goal, 'without a count'),
  ].join(' · ') + ` (${day <= TARGETS.days ? `day ${day} of ${TARGETS.days}` : `the first ${TARGETS.days} days are over`})`;
}

/** Plain text for the weekly report; paste as it is. `''` when there is nothing to say. */
export function renderReelReport(r) {
  if (!r) return '';
  const sent = Object.entries(r.perPlatform).filter(([, p]) => p.posts).map(([name, p]) => `${PLATFORM_NAMES[name]} ${p.posts}`).join(', ');
  const lines = [`**Reels, what went out:** ${r.out.length ? `${plural(r.out.length, 'piece')} (${sent}): ${r.out.map(nameOf).join(', ')}` : 'nothing new this week'}`];
  if (r.notSent.length) lines.push(`**Did not go out:** ${r.notSent.map((t) => `"${t.reelId.replace(/-/g, ' ')}" on ${PLATFORM_NAMES[t.platform]}`).join(', ')}`);
  if (r.won) lines.push(`**Won:** ${nameOf(r.won)}: ${resultOf(r.won)}`);
  if (r.flopped) lines.push(`**Flopped:** ${nameOf(r.flopped)}: ${resultOf(r.flopped)}`);
  if (!r.won && !r.flopped && r.settled) {
    const why = r.comparable < MIN_PIECES ? `only ${plural(r.comparable, 'piece')} of ${r.settled} with ${MIN_VIEWS} views and a watch time, too early to say (it takes ${MIN_PIECES})` : 'the pieces did about equally well';
    lines.push(`**Won and flopped:** no call this week, ${why}.${r.mostSeen ? ` Most seen: ${nameOf(r.mostSeen.piece)}, ${plural(r.mostSeen.views, 'view')}.` : ''}`);
  }
  const numbers = Object.entries(r.perPlatform).filter(([, p]) => p.settled).map(([name, p]) => platformLine(name, p));
  if (numbers.length) lines.push(`**The numbers**, for pieces at least ${SETTLE_HOURS / 24} days old: ${numbers.join(' · ')}`);
  if (r.targets) lines.push(`**First targets:** ${targetLine(r.targets)}`);
  if (r.mix.length) lines.push(`**Next week:** ${r.mix.join(' ')}`);
  const gaps = ['visits to the site per piece'];
  if (r.perPlatform.instagram.settled) gaps.push('followers won and profile visits per reel on Instagram (Meta does not give them)');
  if (r.noPageInsights) gaps.push('Facebook reach and watch time (our key lacks the right to read them)');
  if (r.settled) lines.push(`**Not measured:** ${gaps.join('; ')}.`);
  return lines.join('\n');
}
