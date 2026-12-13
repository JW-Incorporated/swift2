// Keeps one bad source from failing, stalling or hiding inside a news cycle.

const STALE_SOURCE_MS = 48 * 3_600_000;
const DAY_MS = 24 * 3_600_000;
// Above the slowest legitimate fetch: a YouTube feed waits 20s and 40s between
// three 10s attempts, then tries one fallback (about 100s).
export const SOURCE_DEADLINE_MS = 180_000;

/** Whole days since the last success once it is over 48h ago, else null. No recorded success counts as -1 (unknown, down). */
export function daysDown(lastOk: string | null | undefined, now = Date.now()): number | null {
  const at = lastOk ? Date.parse(lastOk) : NaN;
  if (Number.isNaN(at)) return -1;
  return now - at < STALE_SOURCE_MS ? null : Math.floor((now - at) / DAY_MS);
}

/** Source name as a cycle-stats key ([a-z0-9_] only, so the stats sanitizer keeps it). */
export function deadSourceKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'unnamed';
}

/** Rejects when `work` outlives the deadline, so a hung adapter costs one source, not the cycle. */
export async function withDeadline<T>(work: Promise<T>, ms = SOURCE_DEADLINE_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`source timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** A one-line reason from anything thrown; a multi-line message would be cut off in the ::warning annotation. */
export function reasonOf(thrown: unknown): string {
  let text: string | undefined;
  try {
    text = thrown instanceof Error ? thrown.message : typeof thrown === 'string' ? thrown : JSON.stringify(thrown);
  } catch {
    // not serializable
  }
  return (text || 'unknown error').replace(/\s+/g, ' ').slice(0, 300);
}

// Postgres rejects a whole batch over one unreadable date, and JavaScript reads
// years Postgres will not take from an ISO string (a typo like "20261", or year 0).
export function validTimestamp(value: string | undefined): string | null {
  const at = new Date(value || NaN);
  const year = at.getUTCFullYear();
  return year >= 1 && year <= 9999 ? at.toISOString() : null;
}
