// The alert about posts that did not go out. social-poster.yml runs it after
// every run of the poster that was not frozen or skipped:
//   - something failed that the owner was not told yet: announce it, once;
//   - nothing new failed: say nothing;
//   - the poster came to its end and nothing failed: close the alert.
//
// The alert issue is the memory. upsert-alert.sh writes a failure on it first and
// tells the owner after that, so a line "- Announced: ..." is added only once
// Discord or mail took the message. Without that line the next run says it again,
// from the issue, because most failures are reported by one run of the poster only.
// Anybody can comment on a public issue, so only our own comments count.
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

const keyOf = (p) => `${WORDS[p.kind]}: \`${p.file}\`${p.platform ? ` (${p.platform})` : ''}`;
const lineOf = (p) => `- ${keyOf(p)} — ${p.reason.replace(/\s+/g, ' ').trim().slice(0, 300)}`;
const announcedLine = (key) => `- Announced: ${key}`;
/** Finds the lines of `lineOf` on the issue again; group 1 is the key. */
const FAILURE_LINE = new RegExp(`^- ((?:${Object.values(WORDS).join('|')}): \`[^\`]+\`(?: \\([^)]*\\))?) — `);

/** `null` when the poster did not get to its end. */
function readProblems(file) {
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/** A Map from key to line: what an earlier run could not tell the owner, and what failed now. */
function notAnnounced(onIssue, problems) {
  const lines = onIssue.split(/\r?\n/);
  const all = [
    ...lines.map((l) => [FAILURE_LINE.exec(l)?.[1], l]).filter(([key]) => key),
    ...problems.map((p) => [keyOf(p), lineOf(p)]),
  ];
  return new Map(all.filter(([key]) => !lines.includes(announcedLine(key))));
}

/** A piece that was stuck and is simply not looked at in this run (daily limit) is not solved. */
function stillStuck(onIssue, root) {
  const has = (folder, file) => existsSync(path.join(root, 'social', folder, file));
  return [...onIssue.matchAll(/^- Stuck for more than a day: `([^`]+)`/gm)].some(([, file]) => {
    if (has('posted', file) || has('failed', file)) return false;
    // A reel, carousel or story has one record per platform, `<piece>--<platform>.json`, and one queue file.
    return has('queue', file) || has('queue', file.replace(/--[a-z]+\.json$/, '.json')) || has('reel-state', file);
  });
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`gh ${args[0]} ${args[1]} failed: ${r.stderr || r.error}`);
  return r.stdout;
}

/** Without --search: GitHub's search can miss an issue that was opened a moment ago. */
function findOpenAlert(repo, ask) {
  return JSON.parse(ask(['issue', 'list', '--repo', repo, '--label', 'watchdog-alert', '--state', 'open', '--limit', '500', '--json', 'number,title'])).find((i) => i.title === TITLE)?.number;
}

/** What the open alert says so far, or `null` when none is open. */
export function readOpenAlert(repo, ask = gh) {
  const number = findOpenAlert(repo, ask);
  if (!number) return null;
  const { body, comments } = JSON.parse(ask(['issue', 'view', String(number), '--repo', repo, '--json', 'body,comments']));
  return [body, ...comments.filter((c) => c.viewerDidAuthor === true).map((c) => c.body)].join('\n');
}

export function rememberAnnounced(repo, text, ask = gh) {
  const number = findOpenAlert(repo, ask);
  if (!number) throw new Error('the alert was not found');
  ask(['issue', 'comment', String(number), '--repo', repo, '--body', text]);
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

export function main({ env = process.env, root = ROOT, openAlert = readOpenAlert, remember = rememberAnnounced, upsert = runUpsert, log = console.log } = {}) {
  const failed = env.POST_OUTCOME === 'failure';
  const listed = readProblems(env.SOCIAL_POSTER_PROBLEMS);
  if (!listed && !failed) {
    log('post-failure-alert: the poster did not say how it went. Nothing is opened or closed.');
    return 0;
  }
  const problems = listed?.length ? listed : failed ? [CRASHED] : [];

  let onIssue;
  try {
    onIssue = openAlert(env.REPO);
  } catch (err) {
    log(`::warning::post-failure-alert: the open alert could not be read: ${err.message}`);
    if (!problems.length) return 0; // the next run closes it
    onIssue = ''; // saying it twice is better than not at all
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

  const fresh = notAnnounced(onIssue ?? '', problems);
  if (fresh.size) {
    if (send('open', `A social post did not go out:\n\n${[...fresh.values()].join('\n')}\n\nAsk Claude Code to look at it. Do not post it by hand before looking at the account.`) !== 0) {
      log('::warning::post-failure-alert: the owner could not be told; the next run tries again.');
      return 1;
    }
    try {
      remember(env.REPO, [...fresh.keys()].map(announcedLine).join('\n'));
    } catch (err) {
      log(`::warning::post-failure-alert: announced, but that could not be noted, so the next run says it again: ${err.message}`);
    }
    return 0;
  }
  if (problems.length) {
    log('post-failure-alert: nothing new failed.');
    return 0;
  }
  if (onIssue === null) return 0;
  if (stillStuck(onIssue, root)) {
    log('post-failure-alert: a stuck post is still in the queue, so the alert stays open.');
    return 0;
  }
  if (send('close', 'The last run of the poster had no failure. A post that was "not published" stays unpublished; it is not sent again.') !== 0) log('::warning::post-failure-alert: the alert could not be closed; the next run tries again.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'post-failure-alert' });
}
