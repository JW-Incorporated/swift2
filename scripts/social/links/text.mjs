// Small text and date rules shared by the link engine, its sentences and its fact gate.

export const DAY_MS = 86_400_000;
const YEAR_DAYS = 365.2425;
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** One spelling for quotes, dashes and spaces, so a name matches however it was typed. Lengths change only where spaces run together. */
export const plain = (text) => String(text ?? '').normalize('NFC').replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** A headline made ready to stand inside curly double quotes. */
export const quotable = (title) =>
  plain(title).replace(/(^|[\s([—–-])"/g, '$1‘').replace(/"/g, '’').replace(/(^|[\s([—–-])'(?=\S)/g, '$1‘').replace(/'/g, '’').replace(/\.$/, '');

const utc = ({ year, month, day }) => Date.UTC(year, (month ?? 1) - 1, day ?? 1);
export const daysBetween = (older, newer) => Math.round((utc(newer) - utc(older)) / DAY_MS);

/** "November 13, 2013", or "November 2013" when the day is not known. A live item carries the day it was seen, so it says so, and names the outlet when the news is reported and not confirmed. */
export function dateLabel({ date, kind, outlet }) {
  const day = date.day ? ` ${date.day},` : '';
  const seen = outlet ? `reported by ${plain(outlet)}, ` : 'reported ';
  return `${kind === 'live' ? seen : ''}${MONTHS[date.month - 1]}${day} ${date.year}`;
}

/** Whole years when both dates are exact and fall on the same calendar day, else null. A live item's date is when it was seen, so it never counts. */
export function yearsToTheDay(older, newer) {
  if (older.kind === 'live' || newer.kind === 'live' || !older.date.day || !newer.date.day) return null;
  const same = older.date.month === newer.date.month && older.date.day === newer.date.day;
  return same && newer.date.year > older.date.year ? newer.date.year - older.date.year : null;
}

/** The exact number of days when it is a multiple of 1,000, else null. */
export function roundDays(older, newer) {
  if (older.kind === 'live' || newer.kind === 'live' || !older.date.day || !newer.date.day) return null;
  const days = daysBetween(older.date, newer.date);
  return days > 0 && days % 1000 === 0 ? days : null;
}

export const gapYears = (older, newer) => daysBetween(older.date, newer.date) / YEAR_DAYS;

/** "about 13 years" within three months of a whole year, else "more than 16 years". Never exact: the day-exact wording belongs to `yearsToTheDay`. */
export function gapLabel(older, newer) {
  const gap = gapYears(older, newer);
  const near = Math.abs(gap - Math.round(gap)) <= 0.25 || gap < 1;
  const years = Math.max(1, near ? Math.round(gap) : Math.floor(gap));
  return `${near ? 'about' : 'more than'} ${years === 1 ? 'a year' : `${years} years`}`;
}

export const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
