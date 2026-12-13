// The alert about posts that did not go out. social-poster.yml runs it after
// every run of the poster that was not frozen or skipped:
//   - something failed that the open alert does not name yet: announce it, once;
//   - nothing new failed: say nothing;
//   - the poster came to its end and nothing failed: close the alert.
//
// The alert issue is the memory: the lines "- Not published: `<file>`" on it are
// the pieces already announced. Anybody can comment on a public issue, so only
// our own comments count.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TITLE = 'Watchdog: a social post permanently failed';
const WORDS = {
  failed: 'Not published',
  unclear: 'May be live, nobody knows',
  stuck: 'Stuck for more than a day',
  aborted: 'Nothing can go out',
  crashed: 'The poster stopped early',
};
const CRASHED = { kind: 'crashed', file: 'all posts', reason: 'it ended without saying what happened' };

const keyOf = (p) => `- ${WORDS[p.kind]}: \`${p.file}\``;
const lineOf = (p) => `${keyOf(p)}${p.platform ? ` (${p.platform})` : ''} — ${p.reason.replace(/\s+/g, ' ').trim().slice(0, 300)}`;

/** `null` when the poster did not get to its end. */
function readProblems(file) {
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/** A piece that was stuck and is simply not looked at in this run (daily limit) is not solved. */
function stillStuck(announced, root) {
  const has = (folder, file) => existsSync(path.join(root, 'social', folder, file));
  return [...announced.matchAll(/^- Stuck for more than a day: `([^`]+)`/gm)].some(([, file]) => {
    if (has('posted', file) || has('failed', file)) return false;
    // A reel or carousel has one record per platform, `<piece>--<platform>.json`, and one queue file.
    return has('queue', file) || has('queue', file.replace(/--[a-z]+\.json$/, '.json')) || has('reel-state', file);
  });
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`gh ${args[0]} ${args[1]} failed: ${r.stderr || r.error}`);
  return JSON.parse(r.stdout);
}

/** What the open alert says so far, or `null` when none is open. */
export function readOpenAlert(repo, ask = gh) {
  const found = ask(['issue', 'list', '--repo', repo, '--label', 'watchdog-alert', '--state', 'open', '--search', `"${TITLE}" in:title`, '--json', 'number,title']).find((i) => i.title === TITLE);
  if (!found) return null;
  const { body, comments } = ask(['issue', 'view', String(found.number), '--repo', repo, '--json', 'body,comments']);
  return [body, ...comments.filter((c) => c.viewerDidAuthor === true).map((c) => c.body)].join('\n');
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

export function main({ env = process.env, root = ROOT, openAlert = readOpenAlert, upsert = runUpsert, log = console.log } = {}) {
  const failed = env.POST_OUTCOME === 'failure';
  const listed = readProblems(env.SOCIAL_POSTER_PROBLEMS);
  if (!listed && !failed) {
    log('post-failure-alert: the poster did not say how it went. Nothing is opened or closed.');
    return 0;
  }
  const problems = listed?.length ? listed : failed ? [CRASHED] : [];

  let announced;
  try {
    announced = openAlert(env.REPO);
  } catch (err) {
    log(`::warning::post-failure-alert: the open alert could not be read: ${err.message}`);
    if (!problems.length) return 0; // the next run closes it
    announced = ''; // saying it twice is better than not at all
  }

  const send = (action, text) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'post-failure-'));
    try {
      const file = path.join(dir, 'body.md');
      writeFileSync(file, `${text}\n\nRun: ${env.RUN_URL}\n`);
      return upsert(action, TITLE, file, { ...env, ALERT_IF_OPEN: 'announce' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  if (problems.length) {
    const lines = (announced ?? '').split(/\r?\n/);
    const fresh = problems.filter((p) => !lines.some((l) => l.startsWith(keyOf(p))));
    if (!fresh.length) {
      log('post-failure-alert: nothing new failed.');
      return 0;
    }
    return send('open', `A social post did not go out:\n\n${fresh.map(lineOf).join('\n')}\n\nAsk Claude Code to look at it. Do not post it by hand before looking at the account.`) === 0 ? 0 : 1;
  }
  if (announced === null) return 0;
  if (stillStuck(announced, root)) {
    log('post-failure-alert: a stuck post is still in the queue, so the alert stays open.');
    return 0;
  }
  if (send('close', 'The last run of the poster had no failure. A post that was "not published" stays unpublished; it is not sent again.') !== 0) log('::warning::post-failure-alert: the alert could not be closed; the next run tries again.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'post-failure-alert' });
}
