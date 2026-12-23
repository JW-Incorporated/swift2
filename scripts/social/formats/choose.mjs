// What a daily story or a carousel is made of: candidates, best first. Everything follows from the
// archive, the history and the day, so the same input gives the same answer.
import { createHash } from 'node:crypto';
import { ERA_NAMES, END_LINES } from '../lib/carousel-facts.mjs';
import { endOf } from '../lib/story-item.mjs';
import { picksFor } from '../lib/story-picks.mjs';
import { sentencesOf } from '../lib/carousel-words.mjs';
import { recentUse } from '../links/recent-use.mjs';
import { loadArchive } from '../links/stories.mjs';
import { BAR } from '../planner/formats/on-this-day.mjs';
import { maybeLyric, oncePerEvent } from '../planner/material.mjs';
import { happy } from '../planner/topics.mjs';
import { loadWorld, refused } from '../planner/world.mjs';
import { VARIANTS, freshCaptions, namesOf } from './captions.mjs';
import { carouselId } from './history.mjs';
import { JUDGED_REST_DAYS, THEME_REST_DAYS, THEMES } from './themes.mjs';
import { PICK_WEEKDAYS, roomFor, roomForPick, weekday } from './week.mjs';

export const REST_DAYS = Object.freeze({ pair: 30, theme: THEME_REST_DAYS, judged: JUDGED_REST_DAYS, story: 60, words: 70 });
/** Within `REST_DAYS.words` a song, a thing or the frame of a question comes at most this often. */
export const SAME_WORDS = 2;
/** Slides with a fact. With the cover and the end that is seven or eight, the most a carousel holds. */
export const FACTS = Object.freeze({ min: 5, max: 6 });
/** A summary longer than this is too much to read on a slide; then its first sentence, or only the headline. */
const NOTE_MAX = 170;
const DAY_MS = 86_400_000;

const number = (...parts) => Number.parseInt(createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 8), 16);
const near = (a, b, days) => Math.abs(Date.parse(a) - Date.parse(b)) < days * DAY_MS;
const pairKey = (pair) => [...pair].sort().join(' ');
const isoOf = ({ year, month, day }) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/**
 * The archive as both formats may use it. Left out: what the link engine, the studio or the reel planner's topic list
 * (planner/topics.mjs, the one list for all) holds back, and what is no happy news.
 */
export async function loadPool({ archive, world } = {}) {
  archive ??= await loadArchive();
  world ??= await loadWorld({ live: [], now: new Date() });
  const worth = new Map(world.material.vault.map((s) => [s.id, s.interest]));
  const fit = (s) => { const record = world.archive.stories.get(s.id); return !s.hold && s.date?.day && record && !refused(record) && happy(s) && !maybeLyric(`${s.title} ${s.lead}`, world.material.songs); };
  return { archive, posts: world.posts, stories: archive.filter(fit).map((s) => ({ ...s, interest: worth.get(s.id) ?? 0 })) };
}

/**
 * Does the headline name the album of another era and not its own? The archive files by date, so "Red (Taylor's Version)
 * opens at No. 1" lies under evermore. True as a story, wrong as the picture of an era. The debut album has her own
 * name, and "red" is also a colour and a band.
 */
export function namesOtherEra({ title, eraId }) {
  const names = (id) => new RegExp(`(?<!\\w|Big )${ERA_NAMES.get(id)}(?!\\w| carpet| lip| Machine)`).test(title);
  return !names(eraId) && [...ERA_NAMES.keys()].some((id) => id !== eraId && id !== 'debut' && names(id));
}

/** `of`: a theme may take the stories back that only the judge saw with it. */
export const rested = ({ history, posts }, date, of) => (story) =>
  !history.pieces.some((p) => near(p.date, date, REST_DAYS.story) && p.stories.includes(story.id) && !(of && p.theme === of && p.judgedDown)) &&
  !recentUse(story, posts);

export const noteOf = ({ lead }) => [lead, sentencesOf(lead)[0]].find((text) => text && text.length <= NOTE_MAX);

/** The stories of this calendar day, best first. */
export function dayStories(date, ctx) {
  const [year, month, day] = date.split('-').map(Number);
  return ctx.stories.filter((s) => s.date.month === month && s.date.day === day && s.date.year < year && s.interest >= BAR).filter(rested(ctx, date))
    .sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1));
}

/** Two eras to choose between that did not meet for 30 days; neither stood in the newest one. */
export function pairsFor(date, { history }) {
  const ids = [...ERA_NAMES.keys()];
  const past = history.pieces.filter((p) => p.pair);
  const last = past.filter((p) => p.date < date).sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.pair ?? [];
  const recent = new Set(past.filter((p) => near(p.date, date, REST_DAYS.pair)).map((p) => pairKey(p.pair)));
  return ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b])).filter((pair) => !recent.has(pairKey(pair)) && !pair.some((id) => last.includes(id)))
    .sort((a, b) => number(date, a) - number(date, b));
}

/** The questions for this pair that were never asked and whose frame and things were not heard too often lately. */
function freshQuestions(eras, date, { history }) {
  const past = history.pieces.filter((p) => p.pair);
  const heard = past.filter((p) => near(p.date, date, REST_DAYS.words)).flatMap((p) => picksFor(p.pair).find((q) => q.title === p.title)?.parts ?? []);
  return picksFor(eras).filter(({ title, parts }) => !past.some((p) => p.title === title) && parts.every((part) => heard.filter((h) => h === part).length < SAME_WORDS));
}

/** The briefs for one day, best first. `until` is the end of the approval's use. A question only on its two weekdays. */
export function storyBriefs(date, ctx) {
  if (ctx.history.pieces.some((p) => p.kind === 'story' && p.date === date) || roomFor('story', date, ctx.history, ctx.params) <= 0) return [];
  const of = (kind) => ({ kind, scheduledAt: `${date}T08:00:00.000Z`, until: endOf(date, kind) });
  const dated = dayStories(date, ctx).map((s) => ({ ...of('day'), story: s.id, note: noteOf(s), why: 'The format planner chose the best story of this day.' }));
  if (dated.length) return dated;
  if (!PICK_WEEKDAYS.includes(weekday(date)) || roomForPick(date, ctx.history) <= 0) return [];
  return pairsFor(date, ctx).flatMap((eras) => {
    const questions = freshQuestions(eras, date, ctx);
    return questions.length ? [{ ...of('pick'), eras, title: questions[number(date, ...eras) % questions.length].title, why: 'The format planner found no story for this day and asks a question.' }] : [];
  });
}

/** Up to six stories of a theme: one of each era first, then the best of the rest; told from the oldest to the newest. */
export function storiesOf(theme, date, ctx) {
  const fits = ctx.stories.filter((s) => theme.categories.includes(s.category) && theme.title.test(s.title) && !theme.not?.test(s.title) && s.interest >= 0 && (theme.dressed || !namesOtherEra(s)));
  const good = oncePerEvent(fits.filter(rested(ctx, date, theme.id)));
  const eras = new Set();
  const ahead = good.filter((s) => !eras.has(s.eraId) && eras.add(s.eraId));
  return [...ahead, ...good.filter((s) => !ahead.includes(s))].slice(0, FACTS.max).sort((a, b) => isoOf(a.date).localeCompare(isoOf(b.date)));
}

/** `{ briefs, skipped }`: one brief per theme, the longest unused first, and the themes left out with the reason. */
export function carouselBriefs(date, ctx) {
  const briefs = [];
  const skipped = [];
  const uses = (id) => ctx.history.pieces.filter((p) => p.theme === id);
  const lastUse = (id) => uses(id).map((p) => p.date).sort().at(-1) ?? '';
  for (const theme of [...THEMES].sort((a, b) => lastUse(a.id).localeCompare(lastUse(b.id)) || number(date, a.id) - number(date, b.id))) {
    const resting = uses(theme.id).find((p) => near(p.date, date, p.judgedDown ? REST_DAYS.judged : REST_DAYS.theme));
    const stories = storiesOf(theme, date, ctx);
    if (resting) skipped.push({ theme: theme.id, why: `resting since ${resting.date}` });
    else if (stories.length < FACTS.min) skipped.push({ theme: theme.id, why: `only ${stories.length} good stories, ${FACTS.min} are needed` });
    else if (!namesOf(stories).length) skipped.push({ theme: theme.id, why: 'no story with a short name for the caption' });
    else {
      const n = number(date, theme.id);
      briefs.push({
        pieceId: carouselId(theme.id, date), cover: { title: theme.cover }, facts: stories.map((s) => ({ story: s.id, note: noteOf(s) })), end: { title: END_LINES[n % END_LINES.length] },
        captions: freshCaptions(theme, stories, n % VARIANTS, 3, uses(theme.id).map((p) => p.body ?? '')), scheduledAt: `${date}T17:00:00.000Z`, until: `${date}T17:00:00.000Z`, campaign: `carousel:${theme.id}`, why: `The format planner chose the theme "${theme.id}", unused the longest.`,
      });
    }
  }
  return { briefs, skipped };
}
