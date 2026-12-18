// This week in Taylor: three or four stories, told calmly (owner, 2026-12-13). It opens on the house title over the photo
// of the strongest one, then shows each story once as a card: its photo drifts, its whole headline stands still.
// Confirmed stories from the vault, and reported ones only with the outlet named on the card.
import { FADE, fillCut, startCut } from '../cut.mjs';
import { hook, mainClause } from '../headline.mjs';
import { fill, line } from '../lines.mjs';
import { ERAS } from '../../../../packages/experience/src/eras.ts';
import { lookOf, oncePerEvent } from '../material.mjs';
import { happy, misread } from '../topics.mjs';
import { REEL_SECONDS } from '../../studio/schema.mjs';
import { dayLabel, readingTime } from '../words.mjs';
import { viewsFor } from '../views.mjs';
import { eventStory, roundUpEvent } from '../../lib/event-plan.mjs';
import { mayPrint } from '../words-gate.mjs';

export const KIND = 'week';
/** Lower than it looks: an item of the feed never gets the points a vault story has for being notable. */
export const BAR = -15;
const LEAST = 3;
/** Stories a film may have, and how many are kept ready in case a photo does not load. */
const MOST = 4;
const READY = 5;
const DAY_MS = 86_400_000;
/** Seconds of a card that belong to its coming and going (drawn.mjs `card`, `FADE`). */
const TURN = 0.5;
/** The address, alone: a round-up has said what it had to say. */
const END_SECONDS = 1.6;
const at = ({ year, month, day }) => Date.UTC(year, month - 1, day);
const names = (story) => new Set((story.title.match(/\p{Lu}[\p{L}’']{3,}/gu) ?? []).filter((w) => !['Taylor', 'Swift', 'Knew', 'With'].includes(w)));

/** The same news told by the vault and by the feed: one is enough, and the vault's is the better told. */
const sameNews = (a, b) => [...names(a)].filter((w) => names(b).has(w)).length >= 2;

/** Albums whose name at the head of a headline can only be the album; "Red" and "Lover" may be a carpet or a friend. */
const ALBUMS = ERAS.map(({ name }) => name).filter((name) => name.length > 5);

/** Its headline is about her or her work, and not about somebody who mentions her. A title in quotes may be anybody's, so it has to be one of hers (material.mjs) or stand next to her name. */
export function hers({ title, outlet, opensOnHers }) {
  const told = mainClause(title);
  return Boolean(opensOnHers) || /^[“‘].*(?<!\p{L})Taylor(?!\p{L})/u.test(told)
    || /^(?:Taylor(?!\p{L})|[^,]{1,40} (?:and|&) Taylor(?!\p{L}))/u.test(told)
    || ALBUMS.some((name) => told.startsWith(name))
    || Boolean(outlet && told.startsWith(outlet) && /\bTaylor\b/.test(told));
}

const canOpen = (story) => hers(story) && !story.outlet && story.photos.length > 0 && !story.photos[0].flat && Boolean(hook(story.title)) && !misread(hook(story.title));
const byWorth = (a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1);

/**
 * The seven days up to `date`. One candidate, or none: with fewer than three stories, or none to open on, the week has no round-up.
 * On an event's round-up day (event-plan.mjs) the event's stored stories come first and one of them opens it, when one can.
 */
export function candidates({ vault, live }, date) {
  const end = Date.parse(date);
  const fresh = (s) => !s.hold && s.date?.day && at(s.date) <= end && at(s.date) > end - 7 * DAY_MS && s.interest >= BAR && happy(s) && s.photos.length > 0 && mayPrint(s);
  const told = oncePerEvent(vault.filter(fresh));
  for (const story of live.filter(fresh).sort(byWorth)) if (!told.some((other) => sameNews(other, story))) told.push(story);
  const event = roundUpEvent(date);
  const first = (a, b) => Number(eventStory(event, b, date)) - Number(eventStory(event, a, date)) || byWorth(a, b);
  const own = told.filter(hers).sort(first);
  const opener = own.find(canOpen);
  // Somebody else's news that names her: one at most, and it comes last.
  const guest = told.filter((s) => !hers(s)).sort(first).slice(0, 1);
  const best = [...new Set([opener, ...own])].slice(0, READY - guest.length);
  if (!opener || best.length + guest.length < LEAST) return [];
  return [{ kind: KIND, key: `${KIND}-${date}`, timing: 'dated', date, stories: [...best, ...guest], score: 100, structures: ['straight-in', 'answer-last', 'day-by-day'] }];
}

export const OPENINGS = { 'straight-in': 'headline', 'answer-last': 'headline', 'day-by-day': 'headline' };

/** The cards in the order they come. The first story of a candidate is the one it opens on. */
function ordered(stories, structure) {
  const own = stories.filter(hers);
  const told = {
    'straight-in': own,
    'answer-last': [...own.slice(1), own[0]],
    'day-by-day': [...own].sort((a, b) => at(a.date) - at(b.date)),
  }[structure];
  return [...told, ...stories.filter((s) => !hers(s))];
}

const beatsOf = (seconds, perBeat) => Math.ceil(seconds / perBeat - 0.05);
/** Seconds a card wants: its headline read twice. */
const wanted = ({ title }) => 2 * readingTime(title) + TURN;
const sum = (list, of) => list.reduce((total, one) => total + of(one), 0);
/** The title card: long enough to read it twice. It is there from the first frame. */
const TITLE_SECONDS = 2 * readingTime(fill('week-title'));

/** Every choice of `n` out of `list`, its first ones first. */
const choices = (n, list) => (n === 0 ? [[]] : list.flatMap((one, i) => choices(n - 1, list.slice(i + 1)).map((rest) => [one, ...rest])));

/**
 * The stories a film has time for, the opener always among them: four, or the three that matter most, when every
 * headline can be read twice; else the three with the least to read. A film may run `REEL_SECONDS.max` and no longer.
 */
export function chosen([opener, ...others]) {
  const sets = [MOST, LEAST].flatMap((n) => choices(n - 1, others)).map((rest) => [opener, ...rest]);
  const seconds = (set) => TITLE_SECONDS + sum(set, wanted) + END_SECONDS;
  return sets.find((set) => seconds(set) <= REEL_SECONDS.max) ?? sets.filter((set) => set.length === LEAST).reduce((a, b) => (seconds(b) < seconds(a) ? b : a));
}

/** Whole beats for each card, shared out by what there is to read on it. */
function cardBeats(order, beats) {
  const due = order.map((story) => (wanted(story) / sum(order, wanted)) * beats);
  const lens = due.map(Math.floor);
  const byRest = due.map((_, i) => i).sort((a, b) => due[b] - lens[b] - (due[a] - lens[a]));
  for (const i of byRest.slice(0, beats - sum(lens, Number))) lens[i] += 1;
  return lens;
}

const addressOf = ({ url }) => url.split('?')[0];
/** The photo a story's card shows: its first, or another usable one when the title has that. */
const besides = ({ photos }, title) => Math.max(0, photos.findIndex((photo, i) => addressOf(photo) !== addressOf(title) && (i === 0 || !photo.flat)));
/** The opener's photo for the title: the first one that the fewest cards would have to show again. */
export function titlePhoto(opener, stories) {
  const again = (title) => stories.filter((story) => addressOf(story.photos[besides(story, title)]) === addressOf(title)).length;
  return opener.photos.filter(({ flat }) => !flat).reduce((best, photo) => (again(photo) < again(best) ? photo : best));
}

export function build({ stories, date, key }, { structure, track }, looksAt) {
  const [year, month, day] = date.split('-').map(Number);
  const [opener] = stories;
  const order = ordered(stories, structure);
  const look = lookOf('tloas');
  const facts = { stories: order, date: { year, month, day } };
  const cut = startCut({ id: key, title: 'This week in Taylor', track, look, backdrop: look.bg, facts, calm: true });
  const title = titlePhoto(opener, order);
  const viewOf = (story) => viewsFor(cut, { look: lookOf(story.eraId), looksAt, story: story.outlet ? { ...story, id: undefined, eraId: undefined } : story });

  const [opening, end] = [TITLE_SECONDS, END_SECONDS].map((seconds) => beatsOf(seconds, cut.perBeat));
  const lens = cardBeats(order, cut.left() - opening - end);
  order.forEach(({ title }, i) => { if (lens[i] * cut.perBeat - TURN < readingTime(title)) throw new Error(`"${title}" cannot be read in ${lens[i]} beats`); });
  fillCut(cut, [
    { least: opening, go(len) {
      cut.say(...line('week-title'), { at: 0, len, zone: { y: 580, height: 800 }, most: 240, stacked: true, hard: true, scrim: 'down' });
      const until = dayLabel(facts.date);
      const [words, from] = line('week-date', { until });
      cut.say(words.replace(until, `*${until}*`), from, { at: 0, len, zone: { y: 1386, height: 84 }, face: 'plain', most: 80, least: 64, hard: true });
      viewOf(opener)('close', len, { type: 'cut' }, { of: opener.photos.indexOf(title) });
    } },
    ...order.map((story, i) => ({ least: lens[i], go: (len) => viewOf(story)('card', len, FADE, { of: besides(story, title) }) })),
    { least: end, go(len) {
      cut.address({ at: cut.at, len });
      viewsFor(cut, { look })('tile', len, FADE);
    } },
  ]);
  return { ...cut.done({ beat: 1 }), facts };
}

/** Every headline read twice, or as many whole bars as a film may have. */
export const beatsNeeded = ({ stories }, perBeat) =>
  Math.min(beatsOf(TITLE_SECONDS + sum(stories, wanted) + END_SECONDS, perBeat), Math.floor(REEL_SECONDS.max / perBeat / 4 + 1e-9) * 4);
