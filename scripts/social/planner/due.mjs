// Asks, before anything is installed, whether a reel can be due at all: somebody takes it (receiver.mjs), none was made
// today, and today or tomorrow still has room. Prints the answer, writes `due` for the workflow, and leaves what it read
// for the steps after it.
//   node scripts/social/planner/due.mjs --memory <file> [--today 2026-12-14] [--always]
//   --always: a rehearsal, which is due on any day and only uploaded
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { DRAFT_LABEL } from '../lib/draft-prs.mjs';
import { DRAFT_PREFIX, runGh } from '../lib/piece-memory.mjs';
import { replacedOn } from '../lib/rescue-marker.mjs';
import { readMemory } from './memory.mjs';
import { noReceiver } from './receiver.mjs';

const DAY_MS = 86_400_000;
const PARAMS = new URL('../../../social/strategy-params.json', import.meta.url);

export const addDays = (date, n) => new Date(Date.parse(date) + n * DAY_MS).toISOString().slice(0, 10);
export const weekday = (date) => new Date(Date.parse(date)).getUTCDay();
export const weekOf = (date) => addDays(date, -((weekday(date) + 6) % 7));

/** The day a command was given, or today. A day that is none stops it, before anything is read for the wrong one. */
export function dayFrom(given, now = new Date()) {
  const day = given || now.toISOString().slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(Date.parse(day)) || addDays(day, 0) !== day) throw new Error(`--today wants a day like 2026-12-06, not "${day}"`);
  return day;
}

/** Reels a week and a day, the numbers of social/strategy-params.json: four a week and one a day when it names none. */
export function limits(file = PARAMS) {
  const { maxPerPlatformPerWeek: week, maxPerPlatformPerDay: day } = JSON.parse(readFileSync(file, 'utf8')).reels ?? {};
  return { perWeek: Number.isInteger(week) && week >= 0 ? week : 4, perDay: Number.isInteger(day) && day >= 1 ? Math.min(2, day) : 1 };
}

/** Pieces a day at most, the replacement of a held one included (docs/decisions.md 2026-12-23). */
export const MADE_A_DAY = 2;

/**
 * Of today's pieces, those whose draft the judge workflow's same-day rescue closed for another piece: its trusted
 * `replaced:` comment of today (lib/rescue-marker.mjs). A draft a person closed is not one of them. GitHub is asked
 * only when a piece of today no longer counts, and an answer that cannot be read stops the run like the rest of the memory.
 */
export function replacedToday({ entries, madeToday }, { today, repo = process.env.GITHUB_REPOSITORY, gh = runGh }) {
  if (!madeToday.some((id) => entries.find((e) => e.id === id)?.counts === false)) return [];
  const closed = JSON.parse(gh(['pr', 'list', ...(repo ? ['--repo', repo] : []), '--state', 'closed', '--label', DRAFT_LABEL, '--search', `is:unmerged closed:>=${today}`, '--limit', '30', '--json', 'number,headRefName,comments']));
  const ids = new Set(replacedOn(closed, today).map((pr) => pr.headRefName.slice(`${DRAFT_PREFIX}reel-`.length).replace(/-retry$/, '')));
  return madeToday.filter((id) => ids.has(id));
}

/**
 * Why nothing can be due, or null. Cheap and one-sided: null still leaves the plan free to find nothing.
 * `replaced` (replacedToday): a piece of today that the same-day rescue closed does not stand in the way of ONE more.
 */
export function nothingDue({ entries, madeToday, replaced = [] }, { today, perWeek, perDay }) {
  const stands = madeToday.filter((id) => !replaced.includes(id));
  if (stands.length) return `one was made today: ${stands.join(', ')}`;
  if (madeToday.length >= MADE_A_DAY) return `${madeToday.length} were made today, and a day gets one replacement at most: ${madeToday.join(', ')}`;
  const counting = entries.filter((e) => e.counts);
  const free = [today, addDays(today, 1)].filter((day) =>
    counting.filter((e) => e.date === day).length < perDay && counting.filter((e) => weekOf(e.date) === weekOf(day)).length < perWeek);
  return free.length ? null : `today and tomorrow are taken, or their week has its ${perWeek}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({ options: { memory: { type: 'string' }, today: { type: 'string' }, always: { type: 'boolean', default: false } } });
  if (!values.memory) throw new Error('--memory <file> is required');
  const today = dayFrom(values.today);
  let why = values.always ? null : noReceiver();
  if (!why) {
    const found = readMemory({ today });
    writeFileSync(values.memory, JSON.stringify(found));
    why = values.always ? null : nothingDue({ ...found, replaced: replacedToday(found, { today }) }, { today, ...limits() });
    console.log(`${found.entries.length} earlier reels read.`);
  }
  console.log(why ? `Nothing is due: ${why}.` : 'One may be due.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${!why}\n`);
}
