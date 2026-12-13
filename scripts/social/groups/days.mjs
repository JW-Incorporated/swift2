// Days as 'YYYY-MM-DD' on the US East Coast clock: one clock for the limits and for "Saturday".
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ZONE = 'America/New_York';
const MS = 86_400_000;

const utc = (day) => {
  const ms = DAY.test(day ?? '') ? Date.parse(`${day}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(ms)) throw new Error(`not a day: ${day}`);
  return ms;
};

export const dayOf = (instant) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date(instant));
export const utcDayOf = (instant) => new Date(instant).toISOString().slice(0, 10);
export const addDays = (day, count) => new Date(utc(day) + count * MS).toISOString().slice(0, 10);
/** Days from `from` to `to`; negative when `to` is earlier. */
export const daysApart = (from, to) => Math.round((utc(to) - utc(from)) / MS);
export const isSaturday = (day) => new Date(utc(day)).getUTCDay() === 6;
export const weekday = (day) => new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(utc(day)));

const longDay = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** "Wednesday, December 16" */
export const dayName = (day) => longDay.format(new Date(`${day}T00:00:00Z`));
