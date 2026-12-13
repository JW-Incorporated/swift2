// The two repo variables that decide whether anything may go out, read fresh from GitHub each
// time. One list call, so "not set" and "could not be read" can never be mixed up: a list we
// cannot read refuses, and says whether the sign-in, the program or the connection is the problem.
import { execFileSync } from 'node:child_process';
import { isSocialFrozen } from '../lib/breaking.mjs';

export const SWITCH = 'GROUP_POSTS_ENABLED';
export const FROZEN = 'SOCIAL_FREEZE is on';
export const OFF = `${SWITCH} is not "true", so group posts are off`;
/** Not a switch that says no, but a switch that nobody could read. */
export const UNREAD = {
  login: 'the sign-in of the program "gh" to GitHub no longer works, so the switches could not be read',
  missing: 'the program "gh" was not found, so the switches could not be read',
  unreachable: 'GitHub did not give the switches, so they could not be read',
};
const REPO = 'JW-Incorporated/swift2';

const ghList = () =>
  execFileSync('gh', ['variable', 'list', '-R', REPO, '--json', 'name,value'], { encoding: 'utf8', timeout: 30_000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

function whyUnread({ code, stderr = '', message = '' }) {
  if (code === 'ENOENT') return UNREAD.missing;
  return /gh auth|HTTP 401|bad credentials|not logged in/i.test(`${stderr} ${message}`) ? UNREAD.login : UNREAD.unreachable;
}

/** Reasons to refuse: unreadable, frozen or switched off. */
export function switchReasons(list = ghList) {
  let env;
  try {
    const rows = JSON.parse(list());
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('an empty answer');
    env = Object.fromEntries(rows.map(({ name, value }) => [name, value]));
  } catch (error) {
    return [whyUnread(error)];
  }
  const reasons = [];
  if (isSocialFrozen(env)) reasons.push(FROZEN);
  if (env[SWITCH] !== 'true') reasons.push(OFF);
  return reasons;
}
