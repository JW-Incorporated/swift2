// Every date, number and distance a reel prints is tied to the record it comes
// from and worked out again here. A number nobody stands behind is refused.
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

const tokens = (line) =>
  line
    .toLowerCase()
    .replaceAll('*', '')
    .split(/[^\p{L}\p{N}']+/u)
    .filter(Boolean);
const counts = (word) =>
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

function claimFault(claim, archive) {
  const words = tokens(claim.says);
  if (claim.count) return numberIn(words) === ERAS.length ? null : `there are ${ERAS.length} eras`;
  if (claim.clue) {
    const clue = archive.clues.get(claim.clue);
    if (clue?.confirmed !== true) return `${claim.clue} is not a confirmed clue`;
    const { date } = clue[claim.at];
    return saysDate(words, date) ? null : `the clue's ${claim.at} is dated ${date}`;
  }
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
  if (claim.field === 'date')
    return saysDate(words, story.date) ? null : `the story is dated ${story.date}`;
  return indexOfWords(tokens([story[claim.field]].flat().join(' ')), words) >= 0
    ? null
    : `the story's ${claim.field} does not say that`;
}

/** Findings for the dates, numbers and distances in a timeline's words. */
export function claimFindings(reel, archive) {
  const found = [];
  for (const { lines, claims = [] } of reel.text) {
    const said = lines.join(' ').replaceAll('*', '');
    const words = tokens(said);
    const backed = new Set();
    for (const claim of claims) {
      const part = tokens(claim.says);
      const at = indexOfWords(words, part);
      const fault = at < 0 ? 'the text does not say it' : claimFault(claim, archive);
      if (fault) found.push(`text "${said}" claims "${claim.says}", but ${fault}`);
      else part.forEach((_, n) => backed.add(at + n));
    }
    for (const [i, word] of words.entries())
      if (counts(word) && !backed.has(i))
        found.push(`text "${said}" says "${word}" with no claim behind it`);
  }
  return found;
}
