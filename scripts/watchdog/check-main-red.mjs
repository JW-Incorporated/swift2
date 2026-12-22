// Is `main` red? (2026-12-21.) Zero AI, read-only. Runs on every watchdog trigger, the hourly one included.
//
// WHY. A red build on main blocks every pull request (the required `build` check fails on each of
// them), and nothing said so: on 2026-12-21 main was red from 18:13 to 01:28 UTC, seven hours and
// seven builds, then red again at 01:59 for a second reason. The only notice was a line in the
// next morning's brief. This opens one alert and pages the owner on the first hourly look that
// finds the newest finished build on main failed; it closes itself on the first green build.
//
// "A build" here is one whole run of ci.yml for a push to main, with all its jobs: the run's own
// conclusion is read, not the single check named `build`. (That check is ci.yml's last job and
// fails whenever another job of the run did, so the two agree.) Only finished runs count. One
// still running says nothing yet, and a cancelled one was replaced by a newer push.
//
//   node scripts/watchdog/check-main-red.mjs            verdict only, opens nothing
//   node scripts/watchdog/check-main-red.mjs --alerts   also open/close through upsert-alert.sh
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { gh, runUpsert } from './check-social-silence.mjs';

export const CI_WORKFLOW = 'ci.yml';
export const TITLE = 'Watchdog: main is red';
const RED = new Set(['failure', 'timed_out', 'startup_failure']);
const SETTLED = new Set(['success', ...RED]);

/**
 * Pure. `runs`: `gh run list --workflow ci.yml --branch main --event push --json ...`, any order.
 * Null when the newest finished build is green (or none finished); else the red streak:
 * { first, newest, count }, `first` being the build that turned main red.
 */
export function redStreak(runs) {
  const settled = (runs ?? [])
    .filter((r) => r.status === 'completed' && SETTLED.has(r.conclusion))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (!settled.length || !RED.has(settled[0].conclusion)) return null;
  const firstGreen = settled.findIndex((r) => r.conclusion === 'success');
  const streak = firstGreen === -1 ? settled : settled.slice(0, firstGreen);
  return { first: streak[streak.length - 1], newest: streak[0], count: streak.length };
}

const line = (r) => `${r.url} (${String(r.displayTitle ?? '').slice(0, 80)}, started ${r.createdAt})`;

export function alertBody(streak) {
  return [
    `**main is red.** The newest finished CI run (\`ci.yml\`) of a push to main failed. Every pull request is tested merged with main, so its required \`build\` check fails for the same reason until main is green again.`,
    '',
    `- Turned red with: ${line(streak.first)}`,
    ...(streak.count > 1 ? [`- Newest red run: ${line(streak.newest)}`, `- Red CI runs in a row: ${streak.count}`] : []),
    '',
    'Open the first red run, read the failed step, and fix or revert the change that broke it. This alert closes itself on the first green run.',
    '',
  ].join('\n');
}

export function main({ env = process.env, argv = process.argv.slice(2), run = gh, upsert = runUpsert, log = console.log } = {}) {
  const repo = env.REPO || env.GITHUB_REPOSITORY;
  let streak;
  try {
    streak = redStreak(JSON.parse(run(['run', 'list', ...(repo ? ['--repo', repo] : []), '--workflow', CI_WORKFLOW, '--branch', 'main', '--event', 'push', '--limit', '30', '--json', 'databaseId,status,conclusion,createdAt,url,displayTitle'])));
  } catch (error) {
    // A lookup that failed proves nothing: the alert stays as it is.
    log(`::warning::check-main-red: could not list the CI runs on main (${error.message}); alert unchanged`);
    return 0;
  }
  log(streak ? `check-main-red: RED, ${streak.count} CI run(s) in a row since ${streak.first.createdAt}` : 'check-main-red: main is green');
  if (!argv.includes('--alerts')) return streak ? 1 : 0;
  const dir = mkdtempSync(path.join(tmpdir(), 'check-main-red-'));
  try {
    const file = path.join(dir, 'body.md');
    writeFileSync(file, streak ? alertBody(streak) : 'The newest finished CI run (`ci.yml`) of a push to main is green.\n');
    // Hourly: a standing alert is neither re-commented nor re-announced. The owner is paged when it opens.
    const status = streak ? upsert('open', TITLE, file, { ...env, ALERT_IF_OPEN: 'skip', ALERT_MENTION_FOUNDER: '1' }) : upsert('close', TITLE, file, env);
    return status === 0 ? 0 : 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-main-red' });
}
