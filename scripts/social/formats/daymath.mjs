// What a Day Math piece is made of (docs/social/day-math.md): candidates, best first. Everything follows from
// the archive, the history and the day, so the same input gives the same answer. Two kinds:
//   since    one story that is a number of days old worth saying, on exactly that day ("3,000 days ago today")
//   between  two stories the archive itself links, and the days from one to the other ("632 days apart")
// Off unless the repo variable SOCIAL_DAY_MATH_ENABLED is exactly `true`; a rehearsal needs no switch.
import { createHash } from 'node:crypto';
import { END_LINES } from '../lib/carousel-facts.mjs';
import { CAROUSEL_HARD_MAX } from '../lib/carousel-lane.mjs';
import { DAY_MATH, countOf } from '../lib/day-math.mjs';
import { BAR } from '../planner/formats/on-this-day.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { noteOf, rested } from './choose.mjs';
import { carouselId } from './history.mjs';
import { CAROUSEL_WEEKDAYS, weekday } from './week.mjs';

export const DAY_MATH_SWITCH = 'SOCIAL_DAY_MATH_ENABLED';
export const dayMathOn = (env = process.env) => env[DAY_MATH_SWITCH] === 'true';

/** The counts worth a post of their own: a round thousand, and the two numbers every fan knows. */
export const MILESTONES = Object.freeze([1000, 1313, 1989, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000]);
/** Her two numbers come before a round one of the same week. */
const WEIGHT = Object.freeze({ 1989: 40, 1313: 25 });
/** A count that thirteen divides is the better one of two pairs. */
const THIRTEEN = 30;
/** Tuesday: the day for two linked stories, in a week that has no day of its own. */
export const BETWEEN_WEEKDAY = 2;
/** Two stories closer than this are one event told twice, and "15 days apart" is no post. */
export const MIN_APART = 100;
/** A story that stood in one pair does not stand in another for a year. */
export const PAIR_REST_DAYS = 365;
const DAY_MS = 86_400_000;

const number = (...parts) => Number.parseInt(createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 8), 16);
const near = (a, b, days) => Math.abs(Date.parse(a) - Date.parse(b)) < days * DAY_MS;
const best = (a, b) => b.score - a.score || (a.stories[0].id < b.stories[0].id ? -1 : 1);
const monday = (date) => (weekday(date) + 6) % 7;
const restOfWeek = (date) => Array.from({ length: 6 - monday(date) }, (_, i) => addDays(date, i + 1));
/** Does a carousel that holds its place already go out on this UTC date? The poster sends one carousel a day. */
const taken = (date, history) => history.pieces.some((p) => p.kind === 'carousel' && p.counts && p.date === date);

/** The stories that are a milestone number of days old on `date`, best first. */
export function sinceOn(date, ctx) {
  return ctx.stories.filter((s) => s.interest >= BAR).filter(rested(ctx, date)).flatMap((story) => {
    const count = countOf(story, date);
    return count && MILESTONES.includes(count.days) ? [{ stories: [story], count, score: story.interest + (WEIGHT[count.days] ?? 0) }] : [];
  }).sort(best);
}

/** The pairs of stories that the archive links (`relatedIds`), far enough apart, best first. */
export function pairsOn(date, ctx) {
  const byId = new Map(ctx.stories.filter((s) => s.interest >= BAR).map((s) => [s.id, s]));
  const fresh = rested(ctx, date);
  const used = (story) => ctx.history.pieces.some((p) => p.theme === DAY_MATH && near(p.date, date, PAIR_REST_DAYS) && p.stories.includes(story.id));
  const pairs = new Map();
  for (const a of byId.values()) {
    for (const b of a.relatedIds.map((id) => byId.get(id)).filter(Boolean)) {
      const stories = countOf(a, b) ? [a, b] : [b, a];
      const count = countOf(...stories);
      if (!count || count.days < MIN_APART || !stories.every((s) => fresh(s) && !used(s))) continue;
      pairs.set(stories.map((s) => s.id).join(' '), { stories, count, score: a.interest + b.interest + (count.days % 13 === 0 ? THIRTEEN : 0) });
    }
  }
  return [...pairs.values()].sort(best);
}

/**
 * Places left for a Day Math piece on `date`. One draft a week. For the poster it is a carousel, so it needs room
 * under the number the poster holds to (`carousels.maxPerPlatformPerWeek`, two at the very most), and until Friday
 * is over it leaves one place to the week's own carousel. With that number at 1 it only takes a place the week's
 * carousel left empty, on Saturday or Sunday. And never a date on which a carousel already goes out.
 */
export function roomForDayMath(date, history, params) {
  const sameWeek = (p) => weekOf(p.date) === weekOf(date);
  if (taken(date, history) || history.pieces.some((p) => p.theme === DAY_MATH && sameWeek(p))) return 0;
  const most = Math.min(Math.max(0, params?.carousels?.maxPerPlatformPerWeek ?? 1), CAROUSEL_HARD_MAX.perWeek);
  const carousels = history.pieces.filter((p) => p.kind === 'carousel' && sameWeek(p));
  const mayStillCome = !carousels.length && monday(date) <= Math.max(...CAROUSEL_WEEKDAYS.map((d) => (d + 6) % 7));
  return Math.min(1, most - carousels.filter((p) => p.counts).length - (mayStillCome ? 1 : 0));
}

/** Fixed lines without a name or a claim; the only number is the count. They never go out: a model writes the caption (docs/social/captions.md). */
const STAND_IN = {
  since: ['{n} days. the calendar and i are not on speaking terms.', 'somebody check the math, because {n} days cannot be right.', '{n} days. counting it twice did not make it smaller.'],
  between: ['{n} days from one to the other, and the calendar agrees.', 'the math between these two comes to {n} days.', '{n} days apart, and yes, somebody counted.'],
};
const SITE = ['the story, with its sources, is at longlivets.com', 'fans built the archive this comes from: longlivets.com'];
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift'];
/** The end lines that fit one story as well as two. */
const ENDS = [END_LINES[3], END_LINES[0]];

function briefOf({ stories, count }, date, n) {
  const kind = count.today ? 'since' : 'between';
  const until = count.today ? `${addDays(date, 1)}T00:00:00.000Z` : `${date}T17:00:00.000Z`;
  return {
    pieceId: carouselId(DAY_MATH, date), facts: stories.map((s) => ({ story: s.id, note: noteOf(s) })), end: { title: ENDS[n % ENDS.length] },
    body: [STAND_IN[kind][n % STAND_IN[kind].length].replace('{n}', count.words.title.replace(/ days?$/, '')), SITE[n % SITE.length], TAGS[n % TAGS.length]].join('\n\n'),
    scheduledAt: count.today ? `${date}T13:00:00.000Z` : until, ...(count.today ? { expiresAt: until } : {}), until, campaign: `${DAY_MATH}:${kind}`,
    why: count.today ? `Day Math: "${stories[0].title}" is ${count.words.title} old on this day.` : `Day Math: the archive links these two stories, ${count.words.title} apart.`,
  };
}

/**
 * The briefs for `date`, best first; `until` is the end of the approval's use. A day with a milestone gives way to a
 * better one later in the same week (not to a day a carousel already has), and two linked stories come only on Tuesday of a week without any.
 * `alone`: for a rehearsal, the day as if nothing else were planned.
 */
export function dayMathBriefs(date, ctx, { alone = false } = {}) {
  if (!alone && roomForDayMath(date, ctx.history, ctx.params) <= 0) return [];
  const later = alone ? [] : restOfWeek(date).filter((day) => !taken(day, ctx.history)).map((day) => sinceOn(day, ctx)[0]).filter(Boolean);
  const mine = sinceOn(date, ctx);
  const picks = mine.length ? (later.some((other) => other.score > mine[0].score) ? [] : mine) : later.length || (!alone && weekday(date) !== BETWEEN_WEEKDAY) ? [] : pairsOn(date, ctx);
  return picks.map((pick, i) => briefOf(pick, date, number(date, pick.stories[0].id) + i));
}
