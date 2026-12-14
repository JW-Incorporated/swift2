// Reels, carousels and stories only go out when the poster can read the emergency
// stop (SOCIAL_FREEZE) at that moment. This says so when it cannot, before a piece
// is lost. social-poster.yml runs it in every run that is not frozen.
//
// It asks the freeze reader that already runs in that job (lib/live-freeze.mjs),
// the same way the poster does, so it never holds the token.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { liveFreeze } from '../social/lib/live-freeze.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TITLE = 'Watchdog: the poster cannot read the emergency stop';
export const LANES = ['SOCIAL_VIDEO_ENABLED', 'SOCIAL_CAROUSEL_ENABLED', 'SOCIAL_STORIES_ENABLED'];
/** GitHub has short hiccups; one of those is no fault. */
const TRIES = 3;
const BETWEEN_MS = 10_000;

/** Why it cannot be read, or `null` when it can. */
async function whyUnreadable(ask, wait) {
  let reason;
  for (let i = 0; i < TRIES; i += 1) {
    if (i) await wait(BETWEEN_MS);
    try {
      await ask();
      return null;
    } catch (err) {
      reason = String(err.message ?? err);
    }
  }
  return reason;
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

export async function main({ env = process.env, ask = liveFreeze({ FREEZE_READER_DIR: env.FREEZE_READER_DIR }), wait = (ms) => new Promise((r) => setTimeout(r, ms)), upsert = runUpsert, log = console.log } = {}) {
  const on = LANES.some((name) => env[name] === 'true');
  const reason = on ? await whyUnreadable(ask, wait) : null;
  log(`freeze-read-alert: ${on ? (reason ?? 'the emergency stop can be read') : 'reels, carousels and stories are off'}.`);
  const text = reason
    ? `The poster cannot read the emergency stop, so it holds back every reel, swipe post and story. Photos still go out.\n\nGitHub key answer: ${reason}\n\nIf that says 403: open https://github.com/settings/personal-access-tokens, click \`swift2-social-poster\`, then Edit, and set "Variables" to "Read-only". Otherwise ask Claude Code to look at it.\n\nThis alert closes itself when it works again.`
    : on ? 'The poster can read the emergency stop again.' : 'Reels, swipe posts and stories are switched off, so nothing is held back.';
  const dir = mkdtempSync(path.join(tmpdir(), 'freeze-read-'));
  try {
    const file = path.join(dir, 'body.md');
    writeFileSync(file, `${text}\n`);
    if (upsert(reason ? 'open' : 'close', TITLE, file, { ...env, ALERT_IF_OPEN: 'skip' }) === 0) return 0;
    if (reason) return 1;
    log('::warning::freeze-read-alert: the alert could not be closed; the next run tries again.');
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'freeze-read-alert' });
}
