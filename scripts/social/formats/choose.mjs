// What a daily story or a carousel is made of: candidates, best first. Everything follows from the
// archive, the history and the day, so the same input gives the same answer.
import { createHash } from 'node:crypto';
import { ERA_NAMES, END_LINES } from '../lib/carousel-facts.mjs';
import { PICK_LINES } from '../lib/story-facts.mjs';
import { sentencesOf } from '../lib/carousel-words.mjs';
import { recentUse } from '../links/recent-use.mjs';
import { loadArchive } from '../links/stories.mjs';
import { BAR } from '../planner/formats/on-this-day.mjs';
import { maybeLyric, oncePerEvent } from '../planner/material.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { loadWorld, refused } from '../planner/world.mjs';
import { VARIANTS, captionOf } from './captions.mjs';
import { carouselId } from './history.mjs';
import { THEMES } from './themes.mjs';
import { roomFor } from './week.mjs';

export const REST_DAYS = Object.freeze({ pair: 30, theme: 70, story: 60 });
/** Slides with a fact. With the cover and the end that is seven or eight, the most a carousel holds. */
export const FACTS = Object.freeze({ min: 5, max: 6 });
/** A summary longer than this is too much to read on a slide; then its first sentence, or only the headline. */
const NOTE_MAX = 170;
const DAY_MS = 86_400_000;

const number = (...parts) => Number.parseInt(createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 8), 16);
const near = (a, b, days) => Math.abs(Date.parse(a) - Date.parse(b)) < days * DAY_MS;
const pairKey = (pair) => [...pair].sort().join(' ');
const isoOf = ({ year, month, day }) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** The archive as both formats may use it: held back by the link engine, the studio or the quarrel filter = left out. */
export async function loadPool({ archive, world } = {}) {
  archive ??= await loadArchive();
  world ??= await loadWorld({ live: [], now: new Date() });
  const worth = new Map(world.material.vault.map((s) => [s.id, s.interest]));
  const fit = (s) => { const record = world.archive.stories.get(s.id); return !s.hold && s.date?.day && record && !refused(record) && !maybeLyric(`${s.title} ${s.lead}`, world.material.songs); };
  return { archive, posts: world.posts, stories: archive.filter(fit).map((s) => ({ ...s, interest: worth.get(s.id) ?? 0 })) };
}

const rested = ({ history, posts }, date) => (story) =>
  !history.pieces.some((p) => p.counts !== false && near(p.date, date, REST_DAYS.story) && p.stories.includes(story.id)) &&
  !history.pieces.some((p) => p.kind === 'made' && near(p.date, date, REST_DAYS.story) && p.stories.includes(story.id)) &&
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

/** The briefs for one day, best first; empty when the week is full or keeps its places for later anniversaries. */
export function storyBriefs(date, ctx) {
  if (ctx.history.pieces.some((p) => p.kind === 'story' && p.date === date)) return [];
  const room = roomFor('story', date, ctx.history, ctx.params);
  const at = { scheduledAt: `${date}T08:00:00.000Z` };
  const dated = dayStories(date, ctx).map((s) => ({ ...at, kind: 'day', story: s.id, note: noteOf(s), why: 'The format planner chose the best story of this day.' }));
  if (room <= 0) return [];
  if (dated.length) return dated;
  const sunday = addDays(weekOf(date), 6);
  let kept = 0;
  for (let day = addDays(date, 1); day <= sunday; day = addDays(day, 1)) if (dayStories(day, ctx).length) kept += 1;
  if (room <= kept) return [];
  return pairsFor(date, ctx).map((eras) => ({ ...at, kind: 'pick', eras, title: PICK_LINES[number(date, 'line') % PICK_LINES.length], why: 'The format planner found no story for this day and asks a question.' }));
}

/** Up to six stories of a theme: one of each era first, then the best of the rest; told from the oldest to the newest. */
export function storiesOf(theme, date, ctx) {
  const fits = ctx.stories.filter((s) => theme.categories.includes(s.category) && theme.title.test(s.title) && !theme.not?.test(s.title) && s.interest >= 0);
  const good = oncePerEvent(fits.filter(rested(ctx, date)).map((s) => ({ ...s, id: s.id })));
  const eras = new Set();
  const ahead = good.filter((s) => !eras.has(s.eraId) && eras.add(s.eraId));
  return [...ahead, ...good.filter((s) => !ahead.includes(s))].slice(0, FACTS.max).sort((a, b) => isoOf(a.date).localeCompare(isoOf(b.date)));
}

/** `{ briefs, skipped }`: one brief per theme, the longest unused first, and the themes left out with the reason. */
export function carouselBriefs(date, ctx) {
  const briefs = [];
  const skipped = [];
  const lastUse = (id) => ctx.history.pieces.filter((p) => p.theme === id).map((p) => p.date).sort().at(-1) ?? '';
  for (const theme of [...THEMES].sort((a, b) => lastUse(a.id).localeCompare(lastUse(b.id)) || number(date, a.id) - number(date, b.id))) {
    const used = lastUse(theme.id);
    const stories = storiesOf(theme, date, ctx);
    if (used && near(used, date, REST_DAYS.theme)) skipped.push({ theme: theme.id, why: `shown or refused on ${used}, less than ten weeks apart` });
    else if (stories.length < FACTS.min) skipped.push({ theme: theme.id, why: `only ${stories.length} good stories, ${FACTS.min} are needed` });
    else {
      const n = number(date, theme.id);
      briefs.push({
        pieceId: carouselId(theme.id, date), cover: { title: theme.cover }, facts: stories.map((s) => ({ story: s.id, note: noteOf(s) })), end: { title: END_LINES[n % END_LINES.length] },
        captions: [0, 1, 2].map((i) => captionOf(theme, (n + i) % VARIANTS)), scheduledAt: `${date}T17:00:00.000Z`, campaign: `carousel:${theme.id}`, why: `The format planner chose the theme "${theme.id}", unused the longest.`,
      });
    }
  }
  return { briefs, skipped };
}
