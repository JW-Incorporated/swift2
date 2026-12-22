// The plan: which pieces on which days. News first, then pieces tied to a date, then the rest
// (docs/social/reel-planner.md). Everything here is worked out from the material, the memory of earlier
// pieces and the first day, so the same input always gives the same plan.
import { createHash } from 'node:crypto';
import { recentUse } from '../links/recent-use.mjs';
import { SIGNS, aboutOf, asksFor, feelingsFor, signed } from './captions.mjs';
import { FORMATS, MOODS_FOR, composePiece, openingOf } from './compose.mjs';
import { chooseStories } from './formats/site-cut.mjs';
import { addDays, weekOf, weekday } from './due.mjs';
import { sameWays } from './lines.mjs';
import { REST_DAYS, entryOf, familyOf, memory, reelIdOf } from './memory.mjs';
import { STARTING_WEEK } from './mix.mjs';
import { ERA_IDS } from './material.mjs';
import { LOOP_COUNT, bankMoods } from './music.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';
import { webSourceIds } from '../lib/clue-source.mjs';
import { EVENT_PLAN } from '../lib/event-plan.mjs';

const DAY_MS = 86_400_000;
const KEYS = [-5, -3, -1, 0, 2, 4, 6];
/** Candidates tried for one slot before it is left empty. */
const MAX_TRIES = 12;

export { addDays, weekOf };
/** Another piece, of any lane, has one of its sources: the peer review would hold it back as a repeat (taken.mjs). */
const TAKEN = 'another piece shows it already';
/** Reasons that say nothing about the candidate, only that its time has not come. */
const NOT_YET = [TAKEN, 'made not long ago', 'too few rested stories', 'its era was shown just now', 'the site cut next to it is told the same way', 'a clue to the same era was just made', 'its picture was shown just now'];

/** An earlier piece of which only the name is left, with what the name and the archive say about it. */
export function filledIn(entry, { material }) {
  const same = (key) => familyOf(reelIdOf(`${key}-2000`)) === familyOf(entry.id);
  const clue = entry.kind === 'clue' ? material.clues.find(({ id }) => same(id)) : null;
  const own = entry.kind === 'on-this-day' ? material.vault.find(({ slug }) => same(`on-this-day-${slug}`)) : null;
  const stories = entry.stories.length ? entry.stories : clue ? (CLUE_SCRIPTS[clue.id]?.stories ?? []) : own ? [own.id] : [];
  const [, structure, rest] = /^site-([a-z]+)-(.+)-\d{4}-/.exec(entry.id) ?? [];
  const eras = clue ? [clue.payoff.eraId] : ['era', 'versus'].includes(structure) ? ERA_IDS.filter((era) => `-${rest}-`.includes(`-${era}-`)) : [];
  return { ...entry, stories, eras: entry.eras ?? eras, structure: entry.structure ?? structure, photos: entry.photos ?? stories.flatMap((id) => material.vault.find((s) => s.id === id)?.photos[0]?.url ?? []) };
}
const number = (...parts) => Number.parseInt(createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 8), 16);
/** Sorted by longest unused, ties settled by the piece's own name. */
const byRest = (list, lastUse, salt) => [...list].sort((a, b) => lastUse(a) - lastUse(b) || number(salt, a) - number(salt, b));

/** The bank's pieces for a format, the one that was away the longest first. Never one a neighbour plays. */
export const bankFor = (kind, past, salt) =>
  bankMoods(kind).map((mood) => ({ mood, gap: past.moodGap(mood) })).filter(({ gap }) => gap > 1)
    .sort((a, b) => (a.gap === b.gap ? number(salt, a.mood) - number(salt, b.mood) : b.gap - a.gap)).map(({ mood }) => mood);

/** The ways to make a candidate, best first: structures, then the order of their beats, then moods, each the longest unused that may come back. */
function choicesFor(candidate, past) {
  const { kind, key, date } = candidate;
  const salt = `${key}|${date}`;
  const structures = byRest(candidate.structures, (s) => past.lastUse((e) => e.kind === kind && e.structure === s), salt)
    .filter((s) => candidate.structures.length === 1 || past.structureRested(kind, s));
  const used = (structure, order) => past.lastUse((e) => e.kind === kind && e.structure === structure && e.order === order);
  const shapes = structures.flatMap((structure) => [...(candidate.orders ?? [undefined])]
    .sort((a, b) => used(structure, a) - used(structure, b) || number(salt, 'order', a) - number(salt, 'order', b))
    .filter((order) => past.openingRested(openingOf(candidate, structure, order))).map((order) => ({ structure, order })));
  const moods = byRest(MOODS_FOR[kind], (m) => past.lastUse((e) => e.mood === m), salt).filter(past.moodRested);
  const pick = (part, count) => {
    const start = number(salt, part) % count;
    const order = Array.from({ length: count }, (_, i) => (start + i) % count);
    return order.find((i) => past.wordsRested(kind, part, i)) ?? start;
  };
  // Every second caption names the site, and neighbours say "fan-made" and the address in other words.
  const lately = past.around(4).filter((e) => Number.isInteger(e.sign)).map((e) => signed(e.sign));
  const before = past.around(1).find((e) => Number.isInteger(e.sign));
  const signs = byRest([...Array(SIGNS).keys()], (s) => past.lastUse((e) => e.sign === s), salt);
  const sign = signs.find((s) => (!before || (s + before.sign) % 2 === 1) && !lately.some(({ site, label }) => label === signed(s).label || (site && site === signed(s).site))) ?? signs[0];
  const tunes = KEYS.flatMap((k) => Array.from({ length: LOOP_COUNT }, (_, loop) => ({ key: k, loop })));
  const questions = Array.from({ length: 60 }, (_, i) => (number(salt, 'question') + i) % 1000);
  const spoken = past.around(3, (e) => e.kind === kind && Number.isInteger(e.question)).map((e) => e.question);
  // What the caption says of a search weighs more: it is a whole sentence, and there are three or four of them.
  const said = kind === 'site-cut' ? past.around(2, (e) => e.structure === candidate.structures[0] && Number.isInteger(e.question)).map((e) => aboutOf(e.structure, e.question)) : [];
  const echo = (q) => spoken.reduce((sum, other) => sum + sameWays(q, other), 0) + 10 * said.filter((way) => way === aboutOf(candidate.structures[0], q)).length;
  const askedAs = questions.reduce((best, q) => (echo(q) < echo(best) ? q : best));
  // The bank first. The music the planner writes itself is for a bank that has nothing rested that fits.
  const music = [...bankFor(kind, past, salt).slice(0, 3), ...moods.slice(0, 2)];
  return shapes.flatMap(({ structure, order }) => music.flatMap((mood) => {
    const tune = mood.startsWith('bank.') ? {} : [...tunes].sort((a, b) => number(salt, mood, a.key, a.loop) - number(salt, mood, b.key, b.loop)).find((t) => past.tuneRested(mood, t.key, t.loop));
    return tune ? [{ structure, order, mood, ...tune, seed: 1 + (number(salt, 'seed') % 99_991), question: askedAs, feeling: pick('feeling', feelingsFor(kind).length), ask: pick('ask', asksFor(candidate).length), sign }] : [];
  }));
}

/**
 * The piece for a candidate, or the reasons there is none. `world` is `{ material, archive, lookFor,
 * posts }`; `lookFor(url)` resolves to a photo's look or null.
 */
export async function pieceFor(candidate, entries, world) {
  const past = memory(entries, candidate.date);
  if (!past.keyRested(candidate)) return { why: 'made not long ago' };
  let ready = candidate;
  // `world.taken` is what the peer review compares with (taken.mjs). The week's round-up is left to it: the week's news is its subject.
  const free = (...ids) => !ids.some((id) => Object.hasOwn(world.taken ?? {}, id));
  const web = candidate.structures?.[0] === 'web';
  let shown = [];
  if (web) {
    // One web that names a dot or a clue nobody confirmed is left out; the others and every other film are still made.
    try {
      shown = webSourceIds(candidate.web);
    } catch (err) {
      console.warn(`::warning::reel planner: ${candidate.key} is left out, its web cannot be shown (${err.message})`);
      return { why: 'its web names something no source confirms' };
    }
  }
  if (web ? !free(...shown) : ['on-this-day', 'clue'].includes(candidate.kind) && !free(...(candidate.clue ? [candidate.clue.id] : []), ...candidate.stories.map(({ id }) => id))) return { why: TAKEN };
  if (candidate.kind === 'site-cut') {
    if (!past.structureRested('site-cut', candidate.structures[0])) return { why: 'the site cut next to it is told the same way' };
    if (!past.erasRested(candidate.eras)) return { why: 'its era was shown just now' };
    const stories = chooseStories(candidate, (s) => past.storyRested(s) && (web || free(s.id)));
    if (stories.length < candidate.needs) return { why: 'too few rested stories' };
    ready = { ...candidate, stories };
  } else if (candidate.kind === 'on-this-day') {
    if (!candidate.stories.every((s) => past.storyRested(s, REST_DAYS.anniversary))) return { why: 'the story was shown not long ago' };
    const used = recentUse(candidate.stories[0], world.posts ?? []);
    if (used) return { why: `already a post: ${used.slice(0, 60)}` };
  } else if (candidate.kind === 'clue' && !past.clueRested(candidate.clue.payoff.eraId)) {
    return { why: 'a clue to the same era was just made' };
  } else if (candidate.kind === 'clue' && !candidate.stories.every((s) => past.storyRested(s, REST_DAYS.clueStory))) {
    return { why: 'its picture was shown just now' };
  }
  const looksAt = {};
  // The site's web is filmed as it is; every other picture is looked at first.
  const asFilmed = ready.structures[0] === 'web';
  for (const story of asFilmed ? [] : ready.stories) {
    const photos = [];
    for (const photo of story.photos.slice(0, 2)) {
      const look = await world.lookFor(photo.url);
      if (look) { looksAt[photo.url] = look; photos.push(photo); }
    }
    ready = { ...ready, stories: ready.stories.map((s) => (s === story ? { ...s, photos } : s)) };
  }
  if (candidate.kind === 'site-cut' && !asFilmed) {
    const seen = ready.stories.filter((s) => s.photos.length);
    if (seen.length < candidate.needs || ready.eras.length > 1 && ready.eras.some((era) => seen.filter((s) => s.eraId === era).length < 2)) return { why: 'too few of its photos load' };
    ready = { ...ready, stories: ready.structures[0] === 'versus' ? seen : seen.slice(0, candidate.needs + 2) };
  }
  // A story of the week whose photo would not load is shown another way, or not at all.
  if (candidate.kind === 'week') {
    [ready] = FORMATS.week.candidates({ vault: ready.stories.filter((s) => !s.outlet), live: ready.stories.filter((s) => s.outlet) }, candidate.date);
    if (!ready) return { why: 'too few of its stories can be shown' };
    ready = { ...ready, stories: FORMATS.week.chosen(ready.stories) };
  }
  const why = [];
  for (const choice of choicesFor(ready, past)) {
    try {
      const piece = await composePiece(ready, choice, { looksAt, archive: world.archive });
      const opening = openingOf(ready, choice.structure, choice.order);
      const entry = entryOf({ candidate: ready, choice, opening, ...piece });
      // The posting side knows a piece by its id and, on a platform, by its caption: neither may come back, ever.
      const twin = entries.find((e) => e.id === entry.id || (e.caption && e.caption === entry.caption));
      if (twin) throw new Error(`same ${twin.id === entry.id ? 'id' : 'caption'} as ${twin.id}`);
      return { piece: { candidate: ready, choice, opening, ...piece, entry } };
    } catch (err) {
      why.push(`${choice.structure}/${choice.order}/${choice.mood}: ${err.message}`);
    }
  }
  return { why: why.join(' | ') || 'every way to tell it was used just now' };
}

/** Candidates of a format for a day, best first: score, then the longest unused subject. */
export function rankedFor(kind, date, entries, { material }) {
  const past = memory(entries, date);
  const all = FORMATS[kind].candidates(material, date);
  const shown = (c) => (kind === 'site-cut' ? Math.max(-1, ...(c.eras ?? []).map((era) => past.lastUse((e) => e.eras?.includes(era)))) : 0);
  return all.sort((a, b) =>
    b.score - a.score ||
    past.lastUse((e) => e.kind === kind && e.structure === a.structures[0]) * (kind === 'site-cut' ? 1 : 0) - past.lastUse((e) => e.kind === kind && e.structure === b.structures[0]) * (kind === 'site-cut' ? 1 : 0) ||
    (kind === 'clue') * (past.lastUse((e) => e.eras?.includes(a.clue?.payoff.eraId)) - past.lastUse((e) => e.eras?.includes(b.clue?.payoff.eraId))) ||
    // Of the eras, the one that was away the longest; of a pair, the one seen last decides.
    shown(a) - shown(b) ||
    number(date, a.key) - number(date, b.key));
}

/** Days to the nearest piece, then to the second nearest: the rest of a week goes where it is quietest. */
function quietAround(date, taken) {
  const [near = 4, next = 4] = taken.map((other) => Math.min(4, Math.abs(Date.parse(other) - Date.parse(date)) / DAY_MS)).sort((a, b) => a - b);
  return near * 10 + next;
}

/**
 * `{ slots, skipped }` for `days` days from `from`. A slot is `{ date, kind, piece }`, or `waiting` for a round-up
 * of a week that has not happened, or whose news could not be read today. `week` is the most of each format in a
 * week and of all together (mix.mjs). `earlier` are the entries of memory.mjs. `exclude` is a set of keys that were
 * tried and failed.
 */
export async function makePlan({ from, days = 14, today = from, perDay = 1, week: places = STARTING_WEEK, earlier = [], world, exclude = new Set() }) {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const slots = [];
  const skipped = [];
  const past = earlier.map((entry) => filledIn(entry, world));
  const counting = past.filter((e) => e.counts !== false);
  const entries = () => [...past, ...slots.flatMap(({ piece }) => (piece ? [piece.entry] : []))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const all = () => [...counting, ...slots];
  const inWeek = (date, kind) => all().filter((e) => weekOf(e.date) === weekOf(date) && (!kind || e.kind === kind)).length;
  const onDay = (date) => all().filter((e) => e.date === date).length;
  const room = (date, kind) => onDay(date) < perDay && inWeek(date) < places.total && inWeek(date, kind) < places[kind] + (kind === 'site-cut' ? places.spare : 0) && !all().some((e) => e.date === date && e.kind === kind);
  const fill = async (kind, date) => {
    let tries = 0;
    for (const candidate of rankedFor(kind, date, entries(), world)) {
      if (exclude.has(candidate.key) || tries >= MAX_TRIES) continue;
      const { piece, why } = await pieceFor(candidate, entries(), world);
      if (piece) { slots.push({ date, kind, piece }); return true; }
      if (!NOT_YET.includes(why)) tries += 1;
      skipped.push({ date, key: candidate.key, why });
    }
    return false;
  };

  // The news of a week: on its Sunday, or on the Monday after when Sunday brought none.
  const told = (sunday) => counting.some((e) => e.kind === 'week' && [sunday, addDays(sunday, 1)].includes(e.date));
  // A Sunday is kept for it, until there turns out to be too little news: then the day is as open as any other.
  const quiet = new Set();
  // An event week (event-plan.mjs): its round-up waits for the results and is made on the event's own day, which is kept for it.
  const held = new Set();
  for (const { roundUpOn } of EVENT_PLAN) {
    const sunday = addDays(roundUpOn, -((weekday(roundUpOn) + 7) % 7));
    if (!dates.includes(roundUpOn) && !dates.includes(sunday)) continue;
    held.add(sunday);
    quiet.add(sunday);
    if (!places.week || told(sunday) || !dates.includes(roundUpOn) || onDay(roundUpOn) >= perDay) continue;
    if (roundUpOn > today || world.news === false) slots.push({ date: roundUpOn, kind: 'week', waiting: true });
    else await fill('week', roundUpOn);
  }
  for (const date of dates) {
    const sunday = weekday(date) === 0 ? date : weekday(date) === 1 && date === today ? addDays(date, -1) : null;
    if (!sunday || held.has(sunday) || !places.week || told(sunday) || onDay(date) >= perDay || inWeek(date) >= places.total) continue;
    if (date > today || world.news === false) slots.push({ date, kind: 'week', waiting: true });
    else if (!(await fill('week', date))) quiet.add(date);
  }
  for (const date of dates) if (room(date, 'on-this-day')) await fill('on-this-day', date);
  // Clues and site cuts take the quietest days, so a week is even.
  for (const week of [...new Set(dates.map(weekOf))]) {
    const own = dates.filter((d) => weekOf(d) === week);
    for (const kind of ['clue', 'site-cut']) {
      const tried = new Set();
      for (;;) {
        const taken = all().map((e) => e.date);
        const [day] = own.filter((d) => !tried.has(d) && room(d, kind) && (weekday(d) !== 0 || quiet.has(d))).sort((a, b) => quietAround(b, taken) - quietAround(a, taken) || number(week, a) - number(week, b));
        if (!day) break;
        tried.add(day);
        await fill(kind, day);
      }
    }
  }
  return { slots: slots.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : order(a) - order(b))), skipped };
}
const order = ({ kind }) => ['week', 'on-this-day', 'clue', 'site-cut'].indexOf(kind);
