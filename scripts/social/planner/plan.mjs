// The plan: which pieces on which days. News first, then pieces tied to a date, then the rest
// (docs/social/reel-planner.md). Everything here is worked out from the material, the ledger and
// the first day, so the same input always gives the same plan.
import { createHash } from 'node:crypto';
import { recentUse } from '../links/recent-use.mjs';
import { SIGNS, asksFor, feelingsFor } from './captions.mjs';
import { FORMATS, MOODS_FOR, composePiece, openingOf } from './compose.mjs';
import { chooseStories } from './formats/site-cut.mjs';
import { REST_DAYS, entryOf, memory } from './ledger.mjs';
import { STARTING_WEEK } from './mix.mjs';
import { LOOP_COUNT } from './music.mjs';

const DAY_MS = 86_400_000;
const KEYS = [-5, -3, -1, 0, 2, 4, 6];
/** Candidates tried for one slot before it is left empty. */
const MAX_TRIES = 12;

export const addDays = (date, n) => new Date(Date.parse(date) + n * DAY_MS).toISOString().slice(0, 10);
const weekday = (date) => new Date(Date.parse(date)).getUTCDay();
export const weekOf = (date) => addDays(date, -((weekday(date) + 6) % 7));
const number = (...parts) => Number.parseInt(createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 8), 16);
/** Sorted by longest unused, ties settled by the piece's own name. */
const byRest = (list, lastUse, salt) => [...list].sort((a, b) => lastUse(a) - lastUse(b) || number(salt, a) - number(salt, b));

/** The ways to make a candidate, best first: structures, then moods, each the longest unused that may come back. */
function choicesFor(candidate, past) {
  const { kind, key, date } = candidate;
  const salt = `${key}|${date}`;
  const structures = byRest(candidate.structures, (s) => past.lastUse((e) => e.kind === kind && e.structure === s), salt)
    .filter((s) => (candidate.structures.length === 1 || past.structureRested(kind, s)) && past.openingRested(openingOf(candidate, s)));
  const moods = byRest(MOODS_FOR[kind], (m) => past.lastUse((e) => e.mood === m), salt).filter(past.moodRested);
  const pick = (part, count) => {
    const start = number(salt, part) % count;
    const order = Array.from({ length: count }, (_, i) => (start + i) % count);
    return order.find((i) => past.wordsRested(kind, part, i)) ?? start;
  };
  const signs = byRest([...Array(SIGNS).keys()], (s) => past.lastUse((e) => e.sign === s), salt);
  const sign = signs.find(past.signRested) ?? signs[0];
  const tunes = KEYS.flatMap((k) => Array.from({ length: LOOP_COUNT }, (_, loop) => ({ key: k, loop })));
  const questions = Array.from({ length: 60 }, (_, i) => (number(salt, 'question') + i) % 60);
  const askedAs = questions.find((q) => past.questionRested(kind, q)) ?? questions[0];
  return structures.flatMap((structure) => moods.slice(0, 2).flatMap((mood) => {
    const tune = [...tunes].sort((a, b) => number(salt, mood, a.key, a.loop) - number(salt, mood, b.key, b.loop)).find((t) => past.tuneRested(mood, t.key, t.loop));
    return tune ? [{ structure, mood, ...tune, seed: 1 + (number(salt, 'seed') % 99_991), question: askedAs, feeling: pick('feeling', feelingsFor(kind).length), ask: pick('ask', asksFor(candidate).length), sign }] : [];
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
  if (candidate.kind === 'site-cut') {
    const stories = chooseStories(candidate, (s) => past.storyRested(s));
    if (stories.length < candidate.needs) return { why: 'too few rested stories' };
    ready = { ...candidate, stories };
  } else if (candidate.kind === 'on-this-day') {
    if (!candidate.stories.every((s) => past.storyRested(s, REST_DAYS.anniversary))) return { why: 'the story was shown not long ago' };
    const used = recentUse(candidate.stories[0], world.posts ?? []);
    if (used) return { why: `already a post: ${used.slice(0, 60)}` };
  } else if (candidate.kind === 'clue' && !past.clueRested(candidate.clue.payoff.eraId)) {
    return { why: 'a clue to the same era was just made' };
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
  }
  const why = [];
  for (const choice of choicesFor(ready, past)) {
    try {
      const piece = await composePiece(ready, choice, { looksAt, archive: world.archive });
      const opening = openingOf(ready, choice.structure);
      const entry = entryOf({ candidate: ready, choice, opening, ...piece });
      // The posting side knows a piece by its id and, on a platform, by its caption: neither may come back, ever.
      const twin = entries.find((e) => e.id === entry.id || (e.caption && e.caption === entry.caption));
      if (twin) throw new Error(`same ${twin.id === entry.id ? 'id' : 'caption'} as ${twin.id}`);
      return { piece: { candidate: ready, choice, opening, ...piece, entry } };
    } catch (err) {
      why.push(`${choice.structure}/${choice.mood}: ${err.message}`);
    }
  }
  return { why: why.join(' | ') || 'every way to tell it was used just now' };
}

/** Candidates of a format for a day, best first: score, then the longest unused subject. */
export function rankedFor(kind, date, entries, { material }) {
  const past = memory(entries, date);
  const all = FORMATS[kind].candidates(material, date);
  return all.sort((a, b) =>
    b.score - a.score ||
    past.lastUse((e) => e.kind === kind && e.structure === a.structures[0]) * (kind === 'site-cut' ? 1 : 0) - past.lastUse((e) => e.kind === kind && e.structure === b.structures[0]) * (kind === 'site-cut' ? 1 : 0) ||
    number(date, a.key) - number(date, b.key));
}

/**
 * `{ slots, skipped }` for `days` days from `from`. A slot is `{ date, time, kind, piece }`, or `waiting` for
 * a round-up of a week that has not happened. `week` is the most of each format in a week (mix.mjs).
 * `exclude` is a set of keys that were tried and failed.
 */
export async function makePlan({ from, days = 14, today = from, perDay = 1, week: places = STARTING_WEEK, ledger, world, exclude = new Set() }) {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const slots = [];
  const skipped = [];
  const entries = () => [...ledger, ...slots.flatMap(({ piece }) => (piece ? [piece.entry] : []))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const counted = (week, kind) => ledger.filter((e) => weekOf(e.date) === week && e.date < from && (!kind || e.kind === kind)).length + slots.filter((s) => weekOf(s.date) === week && (!kind || s.kind === kind)).length;
  const onDay = (date) => slots.filter((s) => s.date === date).length + ledger.filter((e) => e.date === date).length;
  const room = (date, kind) => onDay(date) < perDay && counted(weekOf(date), kind) < places[kind] + (kind === 'site-cut' ? places.spare : 0) && counted(weekOf(date)) < places.total
    && !slots.some((s) => s.date === date && s.kind === kind) && !ledger.some((e) => e.date === date && e.kind === kind);
  const fill = async (kind, date) => {
    let tries = 0;
    for (const candidate of rankedFor(kind, date, entries(), world)) {
      if (exclude.has(candidate.key) || tries >= MAX_TRIES) continue;
      const { piece, why } = await pieceFor(candidate, entries(), world);
      if (piece) { slots.push({ date, kind, piece }); return true; }
      if (!['made not long ago', 'too few rested stories'].includes(why)) tries += 1;
      skipped.push({ date, key: candidate.key, why });
    }
    return false;
  };

  for (const date of dates.filter((d) => weekday(d) === 0)) {
    if (!room(date, 'week')) continue;
    if (date > today) slots.push({ date, kind: 'week', waiting: true });
    else await fill('week', date);
  }
  for (const date of dates) if (room(date, 'on-this-day')) await fill('on-this-day', date);
  // The rest goes to the emptiest days first, so a week is even and no day is silent while another has two.
  for (const week of [...new Set(dates.map(weekOf))]) {
    const own = dates.filter((d) => weekOf(d) === week);
    const share = own.length / 7;
    const quiet = () => own.filter((d) => onDay(d) < perDay).sort((a, b) => onDay(a) - onDay(b) || number(week, a) - number(week, b));
    for (let i = 0; i < Math.round(places.clue * share); i += 1) {
      const day = quiet().find((d) => room(d, 'clue') && weekday(d) !== 0);
      if (day) await fill('clue', day);
    }
    const most = Math.round(places.total * share);
    const open = () => most - slots.filter((s) => weekOf(s.date) === week).length;
    // The quietest days, filled in date order, so each piece has to differ from what came before and not from both sides.
    const chosen = quiet().filter((d) => room(d, 'site-cut')).slice(0, Math.max(0, open())).sort();
    for (const date of [...chosen, ...quiet().filter((d) => !chosen.includes(d))]) if (room(date, 'site-cut') && open() > 0) await fill('site-cut', date);
  }
  return { slots: slots.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : order(a) - order(b))), skipped };
}
const order = ({ kind }) => ['week', 'on-this-day', 'clue', 'site-cut'].indexOf(kind);
