import { MONTH_NAMES, isRealDay } from './on-this-day-paths';

// "Your Taylor day" (docs/specs/2026-12-23-on-this-day.md §4): the two personal
// facts a saved birthday unlocks, and where the birthday is kept. Everything
// here runs in the visitor's browser. The birthday is never sent anywhere: it
// lives in localStorage and the facts are plain date arithmetic over her birth
// date and the era windows, both already in the vault.
//
// Pure and dependency-free: the clock is always passed in.

/** Her birth date, as the vault records it (`packages/experience/src/love-story.ts`). */
export const TAYLOR_BIRTH: Ymd = { year: 1989, month: 12, day: 13 };

export interface Ymd {
  year: number;
  month: number;
  day: number;
}

/** A saved birthday. The year is optional: the date page needs only month and day. */
export interface Birthday {
  month: number;
  day: number;
  year?: number;
}

/** The slice of an era these facts need. `phrase` reads after "her": "Fearless era", "debut era". */
export interface EraWindow {
  id: string;
  phrase: string;
  /** YYYY-MM-DD, inclusive. Windows are in career order and the first is the debut. */
  start: string;
}

const DAY_MS = 86_400_000;
const toDays = ({ year, month, day }: Ymd): number => Date.UTC(year, month - 1, day) / DAY_MS;
const fromDays = (days: number): Ymd => {
  const date = new Date(days * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};
const parseIso = (iso: string): Ymd => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
};

/** A date that exists: February 29 only in a leap year. */
export function isRealDate({ year, month, day }: Ymd): boolean {
  if (!Number.isInteger(year) || !isRealDay(month, day)) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Completed years from `from` to `to`. */
function wholeYears(from: Ymd, to: Ymd): number {
  const before = to.month < from.month || (to.month === from.month && to.day < from.day);
  return to.year - from.year - (before ? 1 : 0);
}

/** Completed calendar months from `from` to `to`. */
function wholeMonths(from: Ymd, to: Ymd): number {
  return (to.year - from.year) * 12 + (to.month - from.month) - (to.day < from.day ? 1 : 0);
}

/** The era whose window holds the date: the last one that had started by then. */
function eraOn(date: Ymd, eras: EraWindow[]): EraWindow | undefined {
  const days = toDays(date);
  return [...eras].reverse().find((era) => toDays(parseIso(era.start)) <= days);
}

/** The birth date, when the birthday has a year that makes a real date no later than today. */
export function birthDate(birthday: Birthday, today: Ymd): Ymd | undefined {
  if (birthday.year === undefined) return undefined;
  const date = { year: birthday.year, month: birthday.month, day: birthday.day };
  if (!isRealDate(date) || birthday.year < 1900 || toDays(date) > toDays(today)) return undefined;
  return date;
}

export type BornFact =
  /** Born once the debut era had begun. */
  | { kind: 'era'; era: EraWindow }
  /** Born after her and before the debut: how old she was. */
  | { kind: 'taylor-was'; age: number }
  /** Born before her: how old the fan was when she was born. */
  | { kind: 'you-were'; age: number };

export function bornFact(birth: Ymd, eras: EraWindow[]): BornFact {
  const era = eraOn(birth, eras);
  if (era) return { kind: 'era', era };
  if (toDays(birth) >= toDays(TAYLOR_BIRTH)) {
    return { kind: 'taylor-was', age: wholeYears(TAYLOR_BIRTH, birth) };
  }
  return { kind: 'you-were', age: wholeYears(birth, TAYLOR_BIRTH) };
}

export type AtYourAgeFact =
  /** She was this age inside an era. `when` is the month it was: "March 2013". */
  | { kind: 'era'; era: EraWindow; when: string }
  /** She was this age before the debut album: how long until it came out. */
  | { kind: 'before-debut'; years: number; months: number }
  /** The fan is older than she is. */
  | { kind: 'not-yet' };

/** What Taylor was doing when she was exactly as old, to the day, as the fan is today. */
export function atYourAgeFact(birth: Ymd, today: Ymd, eras: EraWindow[]): AtYourAgeFact {
  const then = toDays(TAYLOR_BIRTH) + (toDays(today) - toDays(birth));
  if (then > toDays(today)) return { kind: 'not-yet' };
  const date = fromDays(then);
  const era = eraOn(date, eras);
  if (era) return { kind: 'era', era, when: `${MONTH_NAMES[date.month - 1]} ${date.year}` };
  const months = Math.max(0, wholeMonths(date, parseIso(eras[0].start)));
  return { kind: 'before-debut', years: Math.floor(months / 12), months: months % 12 };
}

export const sharesHerBirthday = (birthday: Birthday): boolean =>
  birthday.month === TAYLOR_BIRTH.month && birthday.day === TAYLOR_BIRTH.day;

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const ageWords = (age: number) => (age < 1 ? 'not yet 1' : String(age));

export function bornLine(fact: BornFact): string {
  if (fact.kind === 'era') return `You were born in her ${fact.era.phrase}.`;
  if (fact.kind === 'taylor-was') return `Taylor was ${ageWords(fact.age)} when you were born.`;
  return `You were ${ageWords(fact.age)} when Taylor was born.`;
}

export function atYourAgeLine(fact: AtYourAgeFact): string {
  if (fact.kind === 'not-yet') return 'Taylor has not been your age yet.';
  if (fact.kind === 'era') {
    return `At your age, Taylor was in her ${fact.era.phrase}. It was ${fact.when}.`;
  }
  const parts = [
    fact.years > 0 ? count(fact.years, 'year') : '',
    fact.months > 0 ? count(fact.months, 'month') : '',
  ].filter(Boolean);
  const span = parts.length > 0 ? parts.join(' and ') : 'less than a month';
  return `At your age, Taylor’s debut album was still ${span} away.`;
}

/** The one line a share carries beside the date page's link. Never the birth year. */
export function shareLine(dayLabel: string, atAge?: AtYourAgeFact): string {
  const base = `My birthday in Taylor Swift history: ${dayLabel}.`;
  return atAge?.kind === 'era' ? `${base} At my age she was in her ${atAge.era.phrase}.` : base;
}

export const BIRTHDAY_STORAGE_KEY = 'longlive.birthday';

/** A stored value back into a birthday, or undefined for anything that is not one. */
export function parseBirthday(raw: string | null | undefined): Birthday | undefined {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return undefined;
    const { month, day, year } = value as Record<string, unknown>;
    if (typeof month !== 'number' || typeof day !== 'number' || !isRealDay(month, day)) {
      return undefined;
    }
    return typeof year === 'number' && Number.isInteger(year) ? { month, day, year } : { month, day };
  } catch {
    return undefined;
  }
}

export function serializeBirthday({ month, day, year }: Birthday): string {
  return JSON.stringify(year === undefined ? { month, day } : { month, day, year });
}
