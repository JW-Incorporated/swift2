// Every way one older story and one newer story are joined, each one checkable on both sides.
import { daysBetween, gapYears, roundDays, yearsToTheDay } from './text.mjs';

/** Below this the two stories belong to one episode, not to a then and a now. */
export const MIN_YEARS = 2;
/** A headline word is telling when at most this many archive headlines carry it. */
const RARE_WORD = 8;
/** Stories this close to the new one are part of the same news, so they do not count as "the last time". */
const SAME_NEWS_DAYS = 45;
const CLUE_DAYS = 1;
/** A clue and its payoff are one tale told twice, so they may stand closer together. */
const MIN_CLUE_DAYS = 30;

const FIELD_RANK = { title: 2, lead: 1, body: 0 };
const isoOf = ({ year, month, day }) => [year, String(month).padStart(2, '0'), String(day ?? 1).padStart(2, '0')].join('-');

/** Which stories carry each name over the whole archive, held stories included, oldest first. `namesOf` gives a story's names. */
export function indexArchive(archive, namesOf) {
  const byName = new Map();
  for (const story of archive.filter(({ date }) => date)) {
    for (const name of namesOf(story)) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(story);
    }
  }
  for (const stories of byName.values()) stories.sort((a, b) => daysBetween(b.date, a.date));
  return byName;
}

/** How many separate months of her life a name turns up in: ten stories from one wedding week count once. */
export const spread = (stories) => new Set(stories.map(({ date }) => `${date.year}-${date.month}`)).size;

/**
 * Where `older` stands among the archive's stories that carry the name: `first` when nothing in
 * the archive is earlier, `last` when nothing lies between it and the new story's own news.
 * `index` is the loose one: any story that may be about the name, by any spelling, counts against a claim.
 */
export function standing(name, older, newer, index) {
  const earlier = (index.get(name) ?? []).filter((story) => daysBetween(story.date, newer.date) > SAME_NEWS_DAYS);
  const others = earlier.filter(({ id }) => id !== older.id);
  // A story dated only to a month may fall on any of its days, so it blocks a claim within that month.
  const sameMonth = (story) => (!story.date.day || !older.date.day) && story.date.year === older.date.year && story.date.month === older.date.month;
  const inOrder = others.every((story) => !sameMonth(story));
  return {
    first: inOrder && others.every((story) => daysBetween(older.date, story.date) > 0),
    last: inOrder && others.every((story) => daysBetween(story.date, older.date) > 0),
  };
}

const headlineWords = (story) => new Set(story.title.toLowerCase().match(/\p{L}{5,}/gu) ?? []);

/** How many archive headlines carry each word. */
export function countHeadlineWords(archive) {
  const counts = new Map();
  for (const story of archive) for (const word of headlineWords(story)) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

/** Rare words both headlines use ("piano", "monologue"): not a link, but a sign that the link is about the same thing. */
export function echoes(older, newer, { wordCounts }, name = '') {
  const now = headlineWords(newer);
  return [...headlineWords(older)].filter((word) => now.has(word) && wordCounts.get(word) <= RARE_WORD && !name.toLowerCase().includes(word));
}

/** The name both sides use when they agree, else its usual form: what the sentence prints. */
const shownName = (name, oldHit, newHit) => (oldHit.spelling === newHit.spelling ? newHit.spelling : name);

const evidence = (story, hit) => ({ field: hit.field, spelling: hit.spelling, text: story[hit.field] });

function sharedNames(older, newer, { mentionsOf, index, possible }) {
  const then = mentionsOf(older);
  const now = mentionsOf(newer);
  const links = [];
  for (const [name, newHit] of now) {
    const oldHit = then.get(name);
    if (!oldHit) continue;
    links.push({
      type: newHit.type,
      name,
      shown: shownName(name, oldHit, newHit),
      // The headline of one side and at least the summary of the other: a name in passing joins nothing.
      central: Math.min(FIELD_RANK[oldHit.field], FIELD_RANK[newHit.field]) >= 1 && Math.max(FIELD_RANK[oldHit.field], FIELD_RANK[newHit.field]) === 2,
      inBothHeadlines: oldHit.field === 'title' && newHit.field === 'title',
      spread: spread(index.get(name) ?? []),
      standing: standing(name, older, newer, possible),
      evidence: { old: evidence(older, oldHit), new: evidence(newer, newHit) },
    });
  }
  return links;
}

const YEARS = 'years one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');

/** The number of years the new story itself speaks of: "after 13 years", "turns 20", "20th anniversary". */
export function statedYears({ title, lead }) {
  const text = `${title}. ${lead}`.toLowerCase();
  const found = [...text.matchAll(/\b(\d{1,2}|[a-z]+)[ -]years?\b(?![ -]old)|\bturn(?:s|ed) (\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th) (?:anniversary|birthday)\b/g)];
  return found.map(([, years, turned, anniversary]) => years ?? turned ?? anniversary).map((word) => (/^\d/.test(word) ? +word : YEARS.indexOf(word))).filter((years) => years > 0);
}

/** A story an anniversary can be of: a release or a first, not a note about a song that came out the same day. */
const isLandmark = ({ milestone, significance }) => milestone || significance === 'defining';

function dateLinks(older, newer) {
  const dates = { old: { field: 'date', text: isoOf(older.date) }, new: { field: 'date', text: isoOf(newer.date) } };
  const links = [];
  const years = yearsToTheDay(older, newer);
  if (years) links.push({ type: 'same-day', years, stated: isLandmark(older) && statedYears(newer).includes(years), central: true, evidence: dates });
  const days = roundDays(older, newer);
  if (days) links.push({ type: 'round-days', days, central: true, evidence: dates });
  return links;
}

const onDay = (story, iso) => Boolean(story.date.day) && Math.abs(daysBetween(story.date, { year: +iso.slice(0, 4), month: +iso.slice(5, 7), day: +iso.slice(8, 10) })) <= CLUE_DAYS;

const tellingWords = (text) => new Set(text.toLowerCase().match(/\p{L}{5,}/gu) ?? []);
/** Words any story of the week may share with a clue note. */
const ANY_STORY = new Set(['taylor', 'swift', 'night', 'nights', 'video', 'version', 'album', 'songs', 'music']);
/** The story is the one the clue note is about, not just another from the same day or the same album. */
function tellsOf(story, { what, eraId }) {
  const words = tellingWords(`${story.title} ${story.lead}`);
  return [...tellingWords(what)].filter((word) => !ANY_STORY.has(word) && word !== eraId && words.has(word)).length >= 2;
}

function handMadeLinks(older, newer, { clues = [], threads = [] }) {
  const links = [];
  const points = (from, to) => from.relatedIds.some((name) => name === to.id || name === to.slug);
  if (points(newer, older) || points(older, newer)) {
    const from = points(newer, older) ? newer : older;
    links.push({ type: 'related', central: true, evidence: { [from === newer ? 'new' : 'old']: { field: 'relatedIds', text: from.relatedIds.join(', ') } } });
  }
  for (const clue of clues.filter(({ confirmed }) => confirmed))
    if (onDay(older, clue.plant.date) && onDay(newer, clue.payoff.date) && tellsOf(older, clue.plant) && tellsOf(newer, clue.payoff))
      links.push({ type: 'clue-pair', name: clue.title, central: true, clue, evidence: { old: { field: 'plant', text: clue.plant.what }, new: { field: 'payoff', text: clue.payoff.what } } });
  for (const thread of threads.filter(({ id }) => older.threadIds.includes(id) && newer.threadIds.includes(id)))
    links.push({ type: 'thread', name: thread.title, central: true, evidence: { old: { field: 'threadIds', text: thread.id }, new: { field: 'threadIds', text: thread.id } } });
  return links;
}

/** Links between two stories, or none when they are too close together or the older one is not older. */
export function linksBetween(older, newer, context) {
  if (older.id === newer.id || !older.date || !newer.date || daysBetween(older.date, newer.date) < MIN_CLUE_DAYS) return [];
  const handMade = handMadeLinks(older, newer, context);
  if (gapYears(older, newer) < MIN_YEARS) return handMade.some(({ type }) => type === 'clue-pair') ? handMade : [];
  return [...handMade, ...dateLinks(older, newer), ...sharedNames(older, newer, context)];
}
