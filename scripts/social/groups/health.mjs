// A tool that breaks must not look like a day without a post. Each start notes here whether it
// worked; what went wrong stays noted until a page that says so was really on the screen.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dayName, dayOf } from './days.mjs';
import { locked } from './lock.mjs';
import { UNREAD } from './switches.mjs';

const STALE_MS = 2 * 86_400_000;
/** So many days in a row with a group due and no text for it are no accident. */
const DRY_DAYS = 5;
export const healthPath = (home) => path.join(home, 'health.json');

/** A failure the person who posts can do something about, in plain words. */
const PLAIN = [
  [UNREAD.login, 'This PC is no longer signed in to GitHub, so we cannot see whether posting is allowed. Nobody has switched it off.'],
  [UNREAD.missing, 'A program that we need to ask GitHub, "gh", is missing on this PC.'],
  [UNREAD.unreachable, 'GitHub could not be reached, so we cannot see whether posting is allowed. Maybe the internet was down.'],
  ['could not be updated', 'The stories could not be brought up to date for two days. Maybe the internet was down.'],
];
export const plainWhy = (message) => PLAIN.find(([part]) => message.includes(part))?.[1] ?? `The reason, for Claude: ${message}`;

function read(home) {
  try {
    const { lastGood = null, tell = null, toldOn = null, dry = null } = JSON.parse(readFileSync(healthPath(home), 'utf8'));
    return { lastGood, tell, toldOn, dry };
  } catch (error) {
    if (error.code === 'ENOENT') return { lastGood: null, tell: null, toldOn: null };
    return { lastGood: null, tell: 'The notes about earlier starts could not be read.', toldOn: null };
  }
}

export function openHealth(home, now) {
  // Two starts at once must not read a file that is half written.
  const alone = (work) => locked(healthPath(home), work);
  const state = alone(() => read(home));
  const save = (change) => alone(() => writeFileSync(healthPath(home), `${JSON.stringify({ ...read(home), ...change })}\n`));
  const last = Date.parse(state.lastGood);
  // The oldest trouble nobody was told about, or a silence that is too long.
  const notice = state.tell ?? (now() - last > STALE_MS ? `This tool has not worked since ${dayName(dayOf(last))}. Maybe the PC was off.` : null);
  return {
    notice,
    toldToday: state.toldOn === dayOf(now()),
    /** This start worked. A notice stays until somebody has seen it. */
    good: () => save({ lastGood: new Date(now()).toISOString(), tell: notice }),
    failed: (message) => save({ tell: `The start on ${dayName(dayOf(now()))} did not work. ${plainWhy(message)}` }),
    /** A group was due today, and no text could be made. True when that has gone on for too long. */
    noText: () => {
      const today = dayOf(now());
      const { count = 0, day = null } = state.dry ?? {};
      const days = day === today ? count : count + 1;
      save({ dry: { count: days, day: today } });
      return days >= DRY_DAYS;
    },
    /** A card was made, or somebody was told: the count starts again. */
    noTextOver: () => save({ dry: { count: 0, day: dayOf(now()) } }),
    seen: () => save({ tell: null, toldOn: dayOf(now()) }),
  };
}
