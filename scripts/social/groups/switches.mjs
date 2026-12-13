// The two repo variables that decide whether anything may go out, read fresh from GitHub each
// time. One list call, so "not set" and "could not be read" can never be mixed up: a list we
// cannot read refuses.
import { execFileSync } from 'node:child_process';
import { isSocialFrozen } from '../lib/breaking.mjs';

export const SWITCH = 'GROUP_POSTS_ENABLED';
const REPO = 'JW-Incorporated/swift2';

const ghList = () =>
  execFileSync('gh', ['variable', 'list', '-R', REPO, '--json', 'name,value'], { encoding: 'utf8', timeout: 30_000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

/** Reasons to refuse: unreadable, frozen or switched off. */
export function switchReasons(list = ghList) {
  let env;
  try {
    const rows = JSON.parse(list());
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('an empty answer');
    env = Object.fromEntries(rows.map(({ name, value }) => [name, value]));
  } catch {
    return ['SOCIAL_FREEZE could not be read, so nothing goes out'];
  }
  const reasons = [];
  if (isSocialFrozen(env)) reasons.push('SOCIAL_FREEZE is on');
  if (env[SWITCH] !== 'true') reasons.push(`${SWITCH} is not "true", so group posts are off`);
  return reasons;
}
