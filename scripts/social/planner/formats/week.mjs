// This week in Taylor: three to five stories. It opens on the strongest one in the words of its own
// headline, then shows each story once as a card: its photo, its whole headline, the telling words lit up.
// Confirmed stories from the vault, and reported ones only with the outlet named on the card.
import { entrance, fillCut, startCut } from '../cut.mjs';
import { hook, mainClause } from '../headline.mjs';
import { line, wayOf } from '../lines.mjs';
import { ERAS } from '../../../../packages/experience/src/eras.ts';
import { lookOf, oncePerEvent } from '../material.mjs';
import { happy, misread } from '../topics.mjs';
import { clean, phrases, readingTime, shown } from '../words.mjs';
import { viewsFor } from '../views.mjs';
import { mayPrint } from '../words-gate.mjs';

export const KIND = 'week';
/** Lower than it looks: an item of the feed never gets the points a vault story has for being notable. */
export const BAR = -15;
const LEAST = 3;
const MOST = 5;
const DAY_MS = 86_400_000;
/** Seconds one card stands, a short headline and a long one. */
const CARD = [2, 2.4];
/** The address, alone: a round-up has said what it had to say. */
const END_SECONDS = 2;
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

/** The seven days up to `date`. One candidate, or none: with fewer than three stories, or none to open on, the week has no round-up. */
export function candidates({ vault, live }, date) {
  const end = Date.parse(date);
  const fresh = (s) => !s.hold && s.date?.day && at(s.date) <= end && at(s.date) > end - 7 * DAY_MS && s.interest >= BAR && happy(s) && s.photos.length > 0 && mayPrint(s);
  const told = oncePerEvent(vault.filter(fresh));
  for (const story of live.filter(fresh).sort(byWorth)) if (!told.some((other) => sameNews(other, story))) told.push(story);
  const own = told.filter(hers).sort(byWorth);
  const opener = own.find(canOpen);
  // Somebody else's news that names her: one at most, and it comes last.
  const guest = told.filter((s) => !hers(s)).sort(byWorth).slice(0, 1);
  const best = [...new Set([opener, ...own])].slice(0, MOST - guest.length);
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
const cardBeats = ({ title }, perBeat) => beatsOf(clean(title).split(' ').length > 10 ? CARD[1] : CARD[0], perBeat);
/** What it opens on, in as many pieces as a viewer takes in at a glance. */
const spoken = ({ title }) => phrases(hook(title)).map(shown);
const hookBeats = ([first], perBeat) => beatsOf(Math.max(1.5, spoken(first).reduce((sum, piece) => sum + readingTime(piece), 0)), perBeat);

export function build({ stories, date, key }, { structure, track, question = 0 }, looksAt) {
  const [year, month, day] = date.split('-').map(Number);
  const [opener] = stories;
  const order = ordered(stories, structure);
  const look = lookOf('tloas');
  const facts = { stories: order, date: { year, month, day } };
  const cut = startCut({ id: key, title: 'This week in Taylor', track, look, backdrop: look.bg, facts });
  // The opening showed its first photo; its card shows another when there is one.
  const second = (story) => (story === opener && story.photos[1] && !story.photos[1].flat ? 1 : 0);
  const viewOf = (story) => viewsFor(cut, { look: lookOf(story.eraId), looksAt, story: story.outlet ? { ...story, id: undefined, eraId: undefined } : story });

  // The track comes in whole bars. What is over goes to the opening and the address first, so no card stands long.
  const spare = cut.left() - beatsNeeded({ stories }, cut.perBeat);
  fillCut(cut, [
    { least: hookBeats(stories, cut.perBeat) + Math.min(1, spare), go(len) {
      cut.tell(spoken(opener), { story: opener.id, field: 'hook' }, { at: 0, len, hard: true, most: 180 });
      cut.say(...line(wayOf('week', question)), { at: 0, len, zone: { y: 262, height: 80 }, face: 'plain', most: 64, least: 64, hard: true });
      viewOf(opener)('close', len, { type: 'cut' }, { from: 1.9, to: 1.3 });
    } },
    ...order.map((story, i) => ({ least: cardBeats(story, cut.perBeat), grow: true, go: (len) => viewOf(story)('card', len, entrance(i * 2 + question), { near: i % 2 === 0, of: second(story) }) })),
    { least: beatsOf(END_SECONDS, cut.perBeat) + (spare > 1 ? 1 : 0), go(len) {
      cut.address({ at: cut.at, len, middle: true });
      viewsFor(cut, { look })('tile', len, entrance(4 + question), { from: 2.2 });
    } },
  ]);
  return { ...cut.done({ beat: 1 }), facts };
}

export const beatsNeeded = ({ stories }, perBeat) => hookBeats(stories, perBeat) + stories.reduce((sum, s) => sum + cardBeats(s, perBeat), 0) + beatsOf(END_SECONDS, perBeat);
