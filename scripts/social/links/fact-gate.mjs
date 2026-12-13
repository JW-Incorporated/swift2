// The fact gate: the last look at a sentence before it leaves. It knows the few things this engine
// may say and refuses everything else, so the list of what is allowed is closed: the two
// headlines word for word with their dates, the distance worked out again from the dates, the name
// the link rests on, and the fixed words in FRAMES. Nothing may be added, left out or reworded;
// a caption written from a pair is a different text, and needs its own check.
// An empty list means the sentence may be used.
import { dateLabel, escapeRe, gapLabel, gapYears, plain, quotable, roundDays, yearsToTheDay } from './text.mjs';

/** Two headlines and the words around them are a few hundred characters. */
const MAX_LENGTH = 1200;

const BY_NAME = ['{It} links two stories {gap} apart: {old} and {new}.'];
const FIRST = 'The first {it} story in our archive is {old}; {gap} later comes {new}.';
const LAST = 'Before {new}, the last {it} story in our archive was {old}, {gap} earlier.';
const FRAMES = {
  'same-day': ['{years} to the day after {old} came {new}.'],
  'round-days': ['Exactly {days} days lie between {old} and {new}.'],
  'clue-pair': ['“{clue}” is a clue in our archive: planted with {old} and paid off with {new}.'],
  thread: ['Our “{clue}” thread runs from {old} to {new}, {gap} later.'],
  related: ['Our archive links {old} with {new}, {gap} later.'],
};

const has = (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(word)}(?![\\p{L}\\p{N}])`, 'u').test(text);
const told = (story) => `“${quotable(story.title)}” (${dateLabel(story)})`;

/** The name must stand where the link says it stands, on both sides, and be printed as one of them has it. */
function checkName(link, older, newer) {
  const problems = [];
  for (const [side, story] of [['old', older], ['new', newer]]) {
    const { field, spelling } = link.evidence?.[side] ?? {};
    if (!['title', 'lead', 'body'].includes(field) || !spelling || !has(plain(story[field]), plain(spelling))) problems.push(`"${link.name}" is not in the ${side} story's ${field}`);
  }
  const both = [older, newer].map(({ title, lead, body }) => plain(`${title} \n ${lead} \n ${body}`)).join(' \n ');
  if (!link.shown || !has(both, link.shown)) problems.push(`"${link.shown}" is in neither story as written`);
  return problems;
}

function framesFor(link, older, newer) {
  if (link.type === 'same-day' && !yearsToTheDay(older, newer)) return [];
  if (link.type === 'round-days' && !roundDays(older, newer)) return [];
  if (Object.hasOwn(FRAMES, link.type)) return FRAMES[link.type];
  return [...BY_NAME, ...(link.standing?.first === true ? [FIRST] : []), ...(link.standing?.last === true && gapYears(older, newer) > 1 ? [LAST] : [])];
}

/** Problems with `sentence` as a statement about this pair; [] when it says only what the pair allows. */
export function factGate({ sentence, link, older, newer }) {
  if (typeof sentence !== 'string' || !sentence) return ['there is no sentence'];
  if (sentence.length > MAX_LENGTH) return [`the sentence is ${sentence.length} characters long; ${MAX_LENGTH} is the most that is read`];
  if (!link || !older?.date || !newer?.date) return ['the pair is not complete'];
  const problems = [older, newer].some(({ hold }) => hold !== null) ? ['a story in the pair may not be used'] : [];
  if (!Object.hasOwn(FRAMES, link.type)) problems.push(...checkName(link, older, newer));

  const name = String(link.shown ?? '').replace(/'/g, '’');
  const it = link.type === 'song' ? `“${name}”` : name;
  const years = yearsToTheDay(older, newer);
  const slots = {
    old: told(older),
    new: told(newer),
    gap: gapLabel(older, newer),
    it,
    It: it && it[0].toUpperCase() + it.slice(1),
    clue: quotable(link.name ?? ''),
    years: `${years} ${years === 1 ? 'year' : 'years'}`,
    days: String(roundDays(older, newer)?.toLocaleString('en-US')),
  };
  for (const part of ['old', 'new']) if (!sentence.includes(slots[part])) problems.push(`the ${part} story is not told as ${slots[part]}`);
  const allowed = framesFor(link, older, newer).map((frame) => frame.replace(/\{(\w+)\}/g, (_slot, key) => slots[key]));
  if (!allowed.includes(sentence)) problems.push('the sentence holds words, numbers or an order that this pair does not allow');
  return problems;
}
