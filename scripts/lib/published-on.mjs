// `publishedOn` (YYYY-MM-DD, UTC): the day a moment went live on the site. The
// masthead's "Updated … · N new this week" line reads it, never the event date
// (docs/decisions.md 2026-12-12). Required once an event is dated on or after
// REQUIRED_FROM; older events may omit it, because a backfilled old story never
// counts as new.

export const REQUIRED_FROM = '2026-12-16';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, '0');

/** The value when it is a real calendar date, else undefined. */
export function publishedOnFrom(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return undefined;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value ? value : undefined;
}

/** Validation errors for one seed item; `today` is the current UTC date. */
export function publishedOnErrors(item, today = new Date().toISOString().slice(0, 10)) {
  const event = `${item.year}-${pad(item.month)}-${pad(item.day ?? 1)}`;
  if (item.publishedOn === undefined || item.publishedOn === null) {
    return event >= REQUIRED_FROM
      ? [`missing publishedOn — add publishedOn: '${today}' (the day this goes live, not the event date)`]
      : [];
  }
  const value = publishedOnFrom(item.publishedOn);
  if (!value) return [`publishedOn must be a real YYYY-MM-DD date, got ${JSON.stringify(item.publishedOn)}`];
  if (value > today) return [`publishedOn ${value} is in the future (today is ${today} UTC)`];
  if (value < event) return [`publishedOn ${value} is before the event date ${event}`];
  return [];
}
