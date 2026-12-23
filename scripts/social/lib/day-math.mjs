// Day Math (docs/social/day-math.md): a carousel that counts days. One story and the day the post goes
// out ("3,000 days ago today"), or two stories of the archive ("632 days apart"). The count is the one
// thing on it that no story says, so nobody writes it: this file makes it from the stored dates, and the
// fact check (lib/carousel-facts.mjs) makes it again when the piece is built, in the draft gates and right
// before it is sent. A story whose date was corrected meanwhile stops the piece.
//
// Leaf module: no archive loader, no queue, nothing with types. The poster loads it.
import { DAY_MS, MONTHS, dateLabel, daysBetween } from '../links/text.mjs';

/** The name of the format on its cover, and of its place in a piece id: `carousel-daymath-<day>`. */
export const DAY_MATH = 'daymath';
export const DAY_MATH_LABEL = 'Day Math';
export const COUNT_KIND = 'count';
/** A count slide stands right before the last slide, once. With it a piece may be this short: cover, story, count, end. */
export const DAY_MATH_SLIDES = { min: 4 };
const ISO_DAY = /^(\d{4})-(\d\d)-(\d\d)$/;

export const isDayMath = (item) => Array.isArray(item?.slides) && item.slides.some((s) => s?.kind === COUNT_KIND);
export const countSlide = (item) => item.slides.find((s) => s.kind === COUNT_KIND);

const dateOf = (iso) => {
  const [, year, month, day] = ISO_DAY.exec(iso ?? '') ?? [];
  const date = { year: Number(year), month: Number(month), day: Number(day) };
  // "2027-02-30" is no day: Date.UTC would quietly make it March 2.
  return year && new Date(Date.UTC(date.year, date.month - 1, date.day)).toISOString().slice(0, 10) === iso ? date : null;
};
const utc = ({ year, month, day }) => Date.UTC(year, month - 1, day);
const lastDay = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
/** `a` moved on by `n` months, or null when that month has no such day: there is no February 30. */
function plusMonths({ year, month, day }, n) {
  const months = year * 12 + (month - 1) + n;
  const [y, m] = [Math.floor(months / 12), (months % 12) + 1];
  return day <= lastDay(y, m) ? { year: y, month: m, day } : null;
}
/**
 * Whole years and months from `a`, then the days left. A month or a year is whole only when it ends on the same
 * day of the month, so nothing is rounded up: February 29 to February 28 of the next year is 11 months and 30 days,
 * and January 31 to February 28 is 28 days.
 */
export function spanOf(a, b) {
  let months = Math.max(0, (b.year - a.year) * 12 + (b.month - a.month));
  const reached = (n) => { const at = plusMonths(a, n); return at !== null && utc(at) <= utc(b); };
  while (months > 0 && !reached(months)) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(plusMonths(a, months), b) };
}

const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const list = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]);
const spanWords = ({ years, months, days }) => list([[years, 'year'], [months, 'month'], [days, 'day']].filter(([n]) => n > 0).map(([n, word]) => some(n, word)));

/** Thirteen is the fandom's number. When it divides the count, the slide says so, as plain arithmetic. */
const thirteens = (days) => (days % 13 === 0 && days > 13 ? ` And ${grouped(days)} is 13 × ${grouped(days / 13)}.` : '');

/**
 * The count between a story and `to`: another story, or the ISO day the post goes out. Null when a day is not
 * exact or the count is not positive. `{ days, from, to, today, words }`; `words` is everything a slide may say of it.
 */
export function countOf(from, to) {
  const today = typeof to === 'string';
  const [a, b] = [from?.date, today ? dateOf(to) : to?.date];
  if (!a?.day || !b?.day || from.kind === 'live' || (!today && to.kind === 'live')) return null;
  const days = daysBetween(a, b);
  if (!(days > 0)) return null;
  const until = today ? `${MONTHS[b.month - 1]} ${b.day}, ${b.year}` : dateLabel(to);
  const total = `${grouped(days)} day${days === 1 ? '' : 's'}`;
  return {
    days, today, from: from.id, to: today ? to : to.id,
    words: {
      cover: `${total} ${today ? 'ago today' : 'apart'}`,
      kicker: `${dateLabel(from)} to ${until}`,
      title: total,
      note: `That is ${spanWords(spanOf(a, b))}. Counted day by day from the ${today ? 'date' : 'dates'} in our archive.${thirteens(days)}`,
    },
  };
}

/**
 * What a cover or a caption may say of the count: the days and the two dates, and no more. The span in years,
 * months and days and the line about thirteen stay on the slide, where code wrote them. Given to a caption they
 * would allow "101 weeks" on a piece of 1,313 days, or "13 years ago" on one of three years.
 */
export const countText = (item) => (isDayMath(item) ? [countSlide(item).kicker, countSlide(item).title].filter(Boolean).join('. ') : '');

/** One line for whoever writes the caption: the count is a fact of this piece, made by code. The same two things as `countText`. */
export const countLine = (item) => (isDayMath(item) ? `Day count (made by code from the stored dates, not by a person): ${countSlide(item).title}, from ${countSlide(item).kicker.replace(' to ', ' until ')}.` : '');

/**
 * What is wrong with the count of a Day Math piece; `[]` when it stands, or when the item is no Day Math piece.
 * `stories` = the archive stories of its fact slides, in order. Everything is made again and compared, so a
 * count nobody computed cannot pass.
 */
export function dayMathIssues(item, stories) {
  if (!isDayMath(item)) return [];
  const slide = countSlide(item);
  const at = `slide ${item.slides.indexOf(slide) + 1}`;
  const [first, second] = stories;
  if (stories.length < 1 || stories.length > 2 || stories.length !== item.slides.filter((s) => s.kind === 'fact').length) return [`${at}: a count needs one or two stories that may be used`];
  const day = String(item.scheduledAt ?? '').slice(0, 10);
  const count = countOf(first, second ?? day);
  if (!count) return [`${at}: no count can be made: both days have to be exact, and the second one later`];
  const cover = item.slides[0];
  const issues = [
    (slide.from !== count.from || slide.to !== count.to) && `the count must run from ${count.from} to ${count.to}`,
    slide.days !== count.days && `the count is ${count.days} days, not ${slide.days}`,
    ...['kicker', 'title', 'note'].map((key) => slide[key] !== count.words[key] && `its ${key} must read "${count.words[key]}"`),
    slide.eraId !== (second ?? first).eraId && `the count stands in the era ${(second ?? first).eraId}`,
  ].filter(Boolean).map((issue) => `${at}: ${issue}`);
  if (cover.kicker !== DAY_MATH_LABEL || cover.title !== count.words.cover || cover.note !== undefined) issues.push(`the cover: it must read "${DAY_MATH_LABEL}" and "${count.words.cover}", and nothing else`);
  // "Today" is only true on its day. A dated piece is never sent late, and its end is signed.
  if (count.today) {
    const end = Date.parse(`${day}T00:00:00Z`) + DAY_MS;
    if (item.timing !== 'dated' || !(Date.parse(item.expiresAt) <= end)) issues.push(`a count that says "today" must be dated and end by ${new Date(end).toISOString()}`);
  }
  return issues;
}
