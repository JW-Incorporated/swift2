// A tool that breaks must not look like a day without a post. Each start notes here whether it
// worked; what went wrong stays noted until a page that says so was really on the screen.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dayName, dayOf } from './days.mjs';
import { UNREAD } from './switches.mjs';

const STALE_MS = 2 * 86_400_000;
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
    const { lastGood = null, tell = null, toldOn = null } = JSON.parse(readFileSync(healthPath(home), 'utf8'));
    return { lastGood, tell, toldOn };
  } catch (error) {
    if (error.code === 'ENOENT') return { lastGood: null, tell: null, toldOn: null };
    return { lastGood: null, tell: 'The notes about earlier starts could not be read.', toldOn: null };
  }
}

export function openHealth(home, now) {
  let state = read(home);
  const save = (change) => { state = { ...state, ...change }; writeFileSync(healthPath(home), `${JSON.stringify(state)}\n`); };
  const last = Date.parse(state.lastGood);
  // The oldest trouble nobody was told about, or a silence that is too long.
  const notice = state.tell ?? (now() - last > STALE_MS ? `This tool has not worked since ${dayName(dayOf(last))}. Maybe the PC was off.` : null);
  return {
    notice,
    toldToday: state.toldOn === dayOf(now()),
    /** This start worked. A notice stays until somebody has seen it. */
    good: () => save({ lastGood: new Date(now()).toISOString(), tell: notice }),
    failed: (message) => save({ tell: `The start on ${dayName(dayOf(now()))} did not work. ${plainWhy(message)}` }),
    seen: () => save({ tell: null, toldOn: dayOf(now()) }),
  };
}
