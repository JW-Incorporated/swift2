// Every date, number and distance a reel prints is tied to the record it comes
// from and worked out again here. A number nobody stands behind is refused.
import { chapterFault } from './by-hand.mjs';
import { unsettled } from './standing.mjs';
import { ERAS } from './vocabulary.mjs';

const MONTHS =
  'january february march april may june july august september october november december'.split(
    ' ',
  );
const COUNTS =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const OTHER = new Set(
  'thirty forty fifty sixty seventy eighty ninety hundred thousand million billion dozen half double triple once twice first second third fourth fifth sixth seventh eighth ninth tenth day days week weeks month months year years decade decades hour hours minute minutes monday tuesday wednesday thursday friday saturday sunday yesterday today tomorrow tonight'.split(
    ' ',
  ),
);
const DAY_MS = 86_400_000;

export const tokens = (line) =>
  line
    .toLowerCase()
    .replaceAll('*', '')
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean);
export const counts = (word) =>
  /\p{N}/u.test(word) || MONTHS.includes(word) || COUNTS.includes(word) || OTHER.has(word);
const numberIn = (words) => {
  for (const word of words) {
    if (/^\d+$/.test(word)) return Number(word);
    if (COUNTS.includes(word)) return COUNTS.indexOf(word);
  }
  return null;
};

/** Where `part` sits in `whole`, both as words; -1 when it does not. */
const indexOfWords = (whole, part) =>
  part.length === 0
    ? -1
    : whole.findIndex((_, i) => part.every((word, n) => whole[i + n] === word));

/** True when every word of "August 21, 2017", "August 2017" or "2017" fits `date`. */
export function saysDate(words, date) {
  const [year, month, day] = date.split('-').map(Number);
  return (
    words.length > 0 &&
    words.every((word) =>
      /^\d{4}$/.test(word)
        ? Number(word) === year
        : /^\d{1,2}(?:st|nd|rd|th)?$/.test(word)
          ? Number.parseInt(word, 10) === day && words.some((w) => MONTHS.includes(w))
          : word === MONTHS[month - 1],
    )
  );
}

/** Whole `unit`s from one date to another; null when days or weeks do not come out even. */
export function distance(from, to, unit) {
  const [a, b] = [new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`)];
  const days = Math.round((b - a) / DAY_MS);
  if (unit === 'days') return days;
  if (unit === 'weeks') return days % 7 === 0 ? days / 7 : null;
  const months =
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    (b.getUTCMonth() - a.getUTCMonth()) -
    (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
  return unit === 'months' ? months : Math.floor(months / 12);
}

/** "19 years ago today" and "on this day in 2007", on the day the reel goes out. */
function anniversaryFault(words, date, on) {
  if (date.slice(5) !== on.slice(5)) return `the story is dated ${date}, not ${on.slice(5)}`;
  const years = Number(on.slice(0, 4)) - Number(date.slice(0, 4));
  const said = words.join(' ');
  return years > 0 && [`${years} years ago today`, `day in ${date.slice(0, 4)}`].includes(said)
    ? null
    : `${date} is ${years} years before ${on}`;
}

/** "This week", or "week to December 6": every story shown is from the seven days up to `to`. */
function weekFault(words, to, shown, archive) {
  const [week, upTo, ...day] = words;
  if (week !== 'week' || (upTo && !(upTo === 'to' && saysDate(day, to))))
    return `it does not say week, or the week to ${to}`;
  if (shown.length === 0) return 'the reel shows no story';
  const late = shown.find((id) => {
    const days = distance(archive.stories.get(id)?.date ?? '1900-01-01', to, 'days');
    return !(days >= 0 && days < 7);
  });
  return late ? `${late} is not from that week` : null;
}

/** She was on her own when the story happened: its day lies inside a solo chapter the archive has sources for. */
function soloFault(id, { date }, archive, words) {
  const chapter = archive.chapters?.get(id);
  const fault = chapterFault(chapter);
  if (fault) return `${id} ${fault}`;
  const years = [chapter.start, chapter.end].map((day) => day.slice(0, 4));
  const said = words.filter(counts);
  if (said.length && said.join() !== years.join()) return `${id} runs from ${years.join(' to ')}`;
  return date >= chapter.start && date < chapter.end
    ? null
    : `${date} is not between ${chapter.start} and ${chapter.end}`;
}

/** What can be counted about a chapter of "Blank Spaces", from the site's own dates, songs and eras. */
const CHAPTER_FACTS = {
  months: { unit: /^months?$/, count: ({ start, end }) => distance(start, end, 'months') },
  // As the site's own label counts: June to September is 3.
  calendar: {
    unit: /^months?$/,
    count: ({ start, end }) =>
      distance(`${start.slice(0, 7)}-01`, `${end.slice(0, 7)}-01`, 'months'),
  },
  years: { unit: /^years?$/, count: ({ start, end }) => distance(start, end, 'years') },
  songs: { unit: /^songs?$/, count: ({ songs }) => songs.length },
  // Each era is one new album; her re-recordings are not eras.
  albums: {
    unit: /^albums?$/,
    count: ({ start, end }, { eras }) =>
      eras.filter((era) => era.start >= start && era.start <= end).length,
  },
};

/** What can be counted over the whole of "Blank Spaces": the men she was with, the stretches on her own, and the songs filed in either. */
const MAP_COUNTS = {
  relationships: { unit: 'relationships', count: (all) => all.filter(({ name }) => name).length },
  solo: { unit: 'single stretches', count: (all) => all.filter(({ name }) => !name).length },
  songs: { unit: 'songs', count: (all) => all.flatMap(({ songs }) => songs).length },
};
function mapCount(words, { count: what }, { chapters }) {
  const { unit, count } = MAP_COUNTS[what];
  const real = count([...(chapters?.values() ?? [])]);
  return numberIn(words) === real && words.slice(1).join(' ') === unit
    ? null
    : `there are ${real} ${unit}`;
}

/** A number said of a chapter, counted again. "This one" is no number: it points at the chapter. */
function chapterFact({ chapter: id, fact }, words, archive) {
  const known = archive.chapters?.get(id);
  const fault = chapterFault(known, { open: true });
  // One that has not ended is counted to the day the film is made.
  const chapter = known && { ...known, end: known.end ?? archive.today ?? new Date().toISOString().slice(0, 10) };
  if (fault) return `${id} ${fault}`;
  if (fact === 'itself')
    return words.join(' ') === 'this one' ? null : 'only "this one" points at a chapter';
  const { unit, count } = CHAPTER_FACTS[fact];
  if (!unit.test(words.at(-1))) return `it does not say ${fact === 'calendar' ? 'months' : fact}`;
  const real = count(chapter, archive);
  return numberIn(words) === real && words.filter(counts).length <= (counts(words.at(-1)) ? 2 : 1)
    ? null
    : `${id} has ${real} ${fact === 'calendar' ? 'months' : fact}`;
}

function claimFault(claim, archive, shown) {
  const words = tokens(claim.says);
  if (claim.fact) return chapterFact(claim, words, archive);
  if (claim.count === 'eras')
    return numberIn(words) === ERAS.length ? null : `there are ${ERAS.length} eras`;
  if (claim.count) return mapCount(words, claim, archive);
  if (claim.clue) {
    const clue = archive.clues.get(claim.clue);
    if (clue?.confirmed !== true) return `${claim.clue} is not a confirmed clue`;
    if (claim.at === 'gap') {
      const real = distance(clue.plant.date, clue.payoff.date, 'days');
      const said = words.join(' ');
      return said === `${real} days` || (real === 1 && said === 'one day')
        ? null
        : `the clue ran ${real} days`;
    }
    if (claim.at === 'words')
      return indexOfWords(tokens(`${clue.title} ${clue.plant.what} ${clue.payoff.what}`), words) >=
        0
        ? null
        : 'the clue does not say that';
    const { date } = clue[claim.at];
    return saysDate(words, date) ? null : `the clue's ${claim.at} is dated ${date}`;
  }
  if (claim.weekTo) return weekFault(words, claim.weekTo, shown, archive);
  const ids = claim.from ? [claim.from, claim.to] : [claim.story];
  const records = ids.map((id) => archive.stories.get(id));
  const bad = records.findIndex((story) => unsettled(story));
  if (bad >= 0) return `${ids[bad]} ${unsettled(records[bad])}`;
  if (claim.from) {
    const real = distance(records[0].date, records[1].date, claim.unit);
    const unit = claim.unit.slice(0, -1);
    if (!words.includes(unit) && !words.includes(claim.unit))
      return `it does not say ${claim.unit}`;
    return numberIn(words) === real
      ? null
      : `${records[0].date} to ${records[1].date} is ${real ?? 'not a whole number of'} ${claim.unit}`;
  }
  const [story] = records;
  if (claim.on) return anniversaryFault(words, story.date, claim.on);
  if (claim.chapter) return soloFault(claim.chapter, story, archive, words);
  if (claim.field === 'date')
    return saysDate(words, story.date) ? null : `the story is dated ${story.date}`;
  return indexOfWords(tokens([story[claim.field]].flat().join(' ')), words) >= 0
    ? null
    : `the story's ${claim.field} does not say that`;
}

/** Findings for the dates, numbers and distances in a timeline's words. */
export function claimFindings(reel, archive) {
  const found = [];
  const shown = Object.values(reel.scenes).flatMap(({ item }) => item ?? []);
  for (const { lines, claims = [] } of reel.text) {
    const said = lines.join(' ').replaceAll('*', '');
    const words = tokens(said);
    const backed = new Set();
    for (const claim of claims) {
      const part = tokens(claim.says);
      const at = indexOfWords(words, part);
      const fault = at < 0 ? 'the text does not say it' : claimFault(claim, archive, shown);
      if (fault) found.push(`text "${said}" claims "${claim.says}", but ${fault}`);
      else part.forEach((_, n) => backed.add(at + n));
    }
    for (const [i, word] of words.entries())
      if (counts(word) && !backed.has(i))
        found.push(`text "${said}" says "${word}" with no claim behind it`);
  }
  return found;
}
