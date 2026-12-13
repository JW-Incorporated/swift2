// The copy of this repo that the daily page runs from. It is its own clone, so no other session
// can change its branch, and it is brought to origin/main before anything in it is used. A copy
// that could not be updated for two days is not used: a story may have been withdrawn since.
// daily.mjs loads this file before the update, so it imports nothing from this repo.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const MAX_AGE_MS = 2 * 86_400_000;
/** Beside the clone. ./install-task.ps1 makes it, so nothing here ever touches a normal checkout. */
export const stampPath = (root) => `${root}.updated`;

/** Git without a window and without questions: the repo is public and needs no sign-in. */
const gitIn = (root) => (...args) => execFileSync('git', ['-C', root, ...args], {
  encoding: 'utf8', timeout: 120_000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_LFS_SKIP_SMUDGE: '1' },
}).trim();

/** Updates the clone. Returns a word for the log, and throws when it must not be used. */
export function updateCheckout(root, { now = Date.now(), git = gitIn(root) } = {}) {
  let last;
  try {
    last = Date.parse(readFileSync(stampPath(root), 'utf8').trim());
  } catch (error) {
    throw new Error(`${root} is not the copy for the daily page`, { cause: error });
  }
  if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'HEAD') throw new Error(`${root} is on a branch, so it is not the copy for the daily page`);
  let word = 'updated';
  try {
    git('fetch', '--quiet', '--depth', '1', 'origin', 'main');
    git('checkout', '--quiet', '--detach', 'FETCH_HEAD');
    writeFileSync(stampPath(root), `${new Date(now).toISOString()}\n`);
  } catch (error) {
    const age = now - last;
    if (!(age >= 0 && age < MAX_AGE_MS)) throw new Error('the copy could not be updated, and it is older than two days', { cause: error });
    word = `not updated, the copy of ${new Date(last).toISOString()} is used`;
  }
  if (git('status', '--porcelain') !== '') throw new Error(`files in ${root} were changed by hand`);
  return word;
}
