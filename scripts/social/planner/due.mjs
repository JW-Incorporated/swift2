// Asks, before anything is installed, whether a reel can be due at all: somebody takes it (receiver.mjs), none was made
// today, and today or tomorrow still has room. Prints the answer, writes `due` for the workflow, and leaves what it read
// for the steps after it.
//   node scripts/social/planner/due.mjs --memory <file> [--today 2026-12-14] [--always]
//   --always: a rehearsal, which is due on any day and only uploaded
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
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

/** Why nothing can be due, or null. Cheap and one-sided: null still leaves the plan free to find nothing. */
export function nothingDue({ entries, madeToday }, { today, perWeek, perDay }) {
  if (madeToday.length) return `one was made today: ${madeToday.join(', ')}`;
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
    // With it, what every other lane already shows: make.mjs has no way to GitHub of its own (taken.mjs).
    const { takenOrNone } = await import('./taken.mjs');
    const taken = takenOrNone();
    writeFileSync(values.memory, JSON.stringify({ ...found, taken }));
    console.log(`${Object.keys(taken).length} sources are shown by other pieces already and are left alone.`);
    why = values.always ? null : nothingDue(found, { today, ...limits() });
    console.log(`${found.entries.length} earlier reels read.`);
  }
  console.log(why ? `Nothing is due: ${why}.` : 'One may be due.');
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${!why}\n`);
}
