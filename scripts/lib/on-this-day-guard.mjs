// The build's check that the date ledger and the vault's stories do not date
// one event two ways (docs/specs/2026-12-23-on-this-day.md §11). Run by
// scripts/sync-longlive-on-this-day.mjs, so `prebuild` fails, and with it the
// `build` check on the pull request that brought the disagreement in.
//
// It exists because the release seed once dated Midnights (3am Edition)
// October 22, 2022 while the vault story about that release said October 21:
// /on-this-day/october-22 and /on-this-day/october-21 each claimed it.
//
// What "the same event" means here, so the check is exact and repeatable:
//   release  a story filed as a release (`category: 'release'`) whose title
//            names the release, within three days of the ledger date. The
//            longest release title in the story title wins, so a story about
//            "Red (Taylor's Version)" is never read as one about "Red".
//   tour     a story filed as a tour story (`category: 'tour'`) whose title
//            names a city or venue the tour played within two days, when the
//            tour has no night there on the story's own day.
// Announcements sit weeks before a release and are outside the window. A
// story inside it that really is another event (an announcement the night
// before, a rehearsal) goes in the exceptions file with the reason:
// supabase/seed/releases/_on-this-day-exceptions.mjs. It is a seed file, so
// clearing a story is a content change, not a change to this code.
//
// What it cannot see: a story that does not name the release or city in its
// title, a story filed under another category, and two sources that are both
// wrong the same way. Those stay with the source check recorded in the spec.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const RELEASE_WINDOW_DAYS = 3;
export const TOUR_WINDOW_DAYS = 2;

/** Where a story that is a different event from the ledger row beside it is listed, with the reason. */
export const EXCEPTIONS_FILE = 'supabase/seed/releases/_on-this-day-exceptions.mjs';

/** The exceptions that count, slug -> reason: an entry with no reason in words clears nothing. */
export function exceptionMap(exceptions) {
  const entries = exceptions instanceof Map ? [...exceptions] : Object.entries(exceptions ?? {});
  return new Map(entries.filter(([slug, reason]) => slug && typeof reason === 'string' && reason.trim()));
}

const DAY_MS = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');

/** Lower-case words with a space each side, so `includes` matches whole words only. A possessive ("evermore's") is a different word. */
export function words(text) {
  const plain = String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['‘’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

/** The day a story is filed on, `YYYY-MM-DD`, or null when it has no day or an impossible one. */
export function storyDay(story) {
  const { year, month, day } = story ?? {};
  if (![year, month, day].every(Number.isInteger)) return null;
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

const gapDays = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS);

/**
 * Release stories dated near, but not on, the day the ledger gives the release
 * they name. `releases` is every release `{ title, date }`; `date` is null for
 * one kept off the date pages, which still claims its own title.
 */
export function releaseConflicts(releases, stories, exceptions) {
  const allowed = exceptionMap(exceptions);
  const named = (Array.isArray(releases) ? releases : [])
    .filter((r) => words(r?.title).trim())
    .map((r) => ({ ...r, key: words(r.title) }))
    .sort((a, b) => b.key.length - a.key.length);
  const out = [];
  for (const story of Array.isArray(stories) ? stories : []) {
    const day = storyDay(story);
    if (!day || story.category !== 'release' || allowed.has(story.slug)) continue;
    const title = words(story.title);
    const longest = named.find((r) => title.includes(r.key));
    if (!longest) continue;
    for (const release of named.filter((r) => r.key.length === longest.key.length && title.includes(r.key))) {
      if (!release.date) continue;
      const gap = Math.abs(gapDays(day, release.date));
      if (gap === 0 || gap > RELEASE_WINDOW_DAYS) continue;
      out.push({ kind: 'release', slug: story.slug, title: story.title, storyDay: day, ledger: release.title, ledgerDay: release.date });
    }
  }
  return out;
}

/** Tour stories that name a city or venue the ledger has the tour in within two days, but not on the story's day. */
export function tourConflicts(nights, stories, exceptions) {
  const allowed = exceptionMap(exceptions);
  const rows = (Array.isArray(nights) ? nights : []).map((n) => ({ ...n, cityKey: words(n.city), venueKey: words(n.venue) }));
  const out = [];
  for (const story of Array.isArray(stories) ? stories : []) {
    const day = storyDay(story);
    if (!day || story.category !== 'tour' || allowed.has(story.slug)) continue;
    const title = words(story.title);
    const near = rows.filter(
      (n) => Math.abs(gapDays(day, n.date)) <= TOUR_WINDOW_DAYS && (title.includes(n.cityKey) || title.includes(n.venueKey)),
    );
    if (near.length === 0 || near.some((n) => n.date === day)) continue;
    const closest = near.sort((a, b) => Math.abs(gapDays(day, a.date)) - Math.abs(gapDays(day, b.date)))[0];
    out.push({
      kind: 'tour',
      slug: story.slug,
      title: story.title,
      storyDay: day,
      ledger: `${closest.tour}, ${closest.city} (${closest.venue})`,
      ledgerDay: closest.date,
    });
  }
  return out;
}

/** One conflict as a line a person can act on. */
export function describeConflict(c) {
  return `story "${c.slug}" (${c.title}) is filed on ${c.storyDay}, but the ${c.kind} ledger dates ${c.ledger} ${c.ledgerDay}`;
}

/** Throws when the ledger and the stories disagree. The message says what to do. */
export function assertLedgerAgreesWithStories({ releases, nights, stories, exceptions }) {
  const conflicts = [...releaseConflicts(releases, stories, exceptions), ...tourConflicts(nights, stories, exceptions)];
  if (conflicts.length === 0) return;
  throw new Error(
    [
      `On This Day: the vault dates ${conflicts.length === 1 ? 'one event' : `${conflicts.length} events`} two ways.`,
      ...conflicts.map((c) => `  - ${describeConflict(c)}`),
      'Check the cited sources and fix whichever date is wrong (supabase/seed/releases, supabase/seed/tours or the story).',
      `If they are two different events, add the story slug and the reason to ${EXCEPTIONS_FILE}.`,
    ].join('\n'),
  );
}

/** The exceptions file's entries, as written. */
export async function loadExceptions(file) {
  return (await import(pathToFileURL(file).href)).default ?? {};
}

/** Every story row in supabase/seed/content, the fields this check reads. */
export async function loadStories(dir) {
  const files = (await readdir(dir)).filter((name) => name.endsWith('.mjs') && !name.startsWith('_')).sort();
  const stories = [];
  for (const file of files) {
    const items = (await import(pathToFileURL(path.join(dir, file)).href)).default?.items;
    for (const item of Array.isArray(items) ? items : []) {
      stories.push({
        slug: item.slug,
        title: item.title,
        category: item.category,
        year: item.year,
        month: item.month,
        day: item.day,
      });
    }
  }
  return stories;
}
