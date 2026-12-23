#!/usr/bin/env node
// Runs the test suite with the clock moved forward, to find the test that is green only because of
// today's date. Such a test turns main red on a later day with no change to blame, and every pull
// request with it. That happened three times in the four days to 2026-12-23:
//
//   2026-12-20  reader-extensions-equivalence.test   (#7944)
//   2026-12-21  tiktok-rollout.test.ts, reel-lane-harness.ts (#7989)
//   2026-12-22  carousel-approval.test.ts, reel-approval.test.ts: a draft "valid until
//               2026-12-22 18:00" met `now = new Date()`; nine red main runs, 21 hours (#8031)
//
// The first run of this check found seven more waiting: five for 2027-03-13, two for 2027-09-24
// (and, 3000 days ahead, one for 2030).
// scripts/ops/wall-clock.test.ts counts reads of the clock in the text of three folders. This one
// runs the tests, all of them, so it also sees a library default (`now = new Date()`) that a test
// forgot to replace.
//
//   node scripts/check-time-bombs.mjs                     the whole suite, 400 days ahead
//   node scripts/check-time-bombs.mjs --days 90           another distance
//   node scripts/check-time-bombs.mjs -- scripts/social   extra vitest arguments (files, --shard=1/2)
//
// A test that fails here and passes in `npm run test` reads the real clock next to a date written
// in its fixture. The cure is to hand the code the clock (`now`), or to build the fixture's dates
// from the same clock the code reads. Never to leave the test out.
//
// Do not start two vitest runs in one checkout at the same time: the suite's global setup moves
// node_modules/react while it runs (scripts/lib/test/sync-web-react-globalSetup.ts).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DAY_MS = 86_400_000;

/** More than a year, so a count of years and a yearly date both move, and a leap day is crossed. */
export const DEFAULT_DAYS = 400;
export const PRELOAD = join(ROOT, 'scripts', 'lib', 'test', 'clock-shift.mjs');

/** `{ days, vitest }` from this script's own arguments; everything after `--` goes to vitest. */
export function parseArgs(argv) {
  const split = argv.indexOf('--');
  const own = split === -1 ? argv : argv.slice(0, split);
  let days = DEFAULT_DAYS;
  for (let i = 0; i < own.length; i += 1) {
    if (own[i] === '--days') days = Number(own[(i += 1)]);
    else throw new Error(`unknown argument "${own[i]}" (vitest arguments go after --)`);
  }
  if (!Number.isFinite(days) || days <= 0) throw new Error('--days takes a number of days above 0');
  return { days, vitest: split === -1 ? [] : argv.slice(split + 1) };
}

/** The environment that moves the clock of a node process and of every node process it starts. */
export function movedEnv(env, days, preload = PRELOAD) {
  const flag = `--import=${pathToFileURL(preload).href}`;
  const options = [env.NODE_OPTIONS, flag].filter(Boolean).join(' ');
  return { ...env, TEST_CLOCK_SHIFT_DAYS: String(days), NODE_OPTIONS: options };
}

/**
 * How far a fresh node process's clock is from the real one, in days, under `env`. `performance`
 * does not go through `Date`, so it still tells the real time. Null when the process did not answer.
 */
export function measuredShiftDays(env, spawn = spawnSync) {
  const probe = 'console.log(Date.now() - (performance.timeOrigin + performance.now()))';
  const { status, stdout } = spawn(process.execPath, ['-e', probe], { env, encoding: 'utf8' });
  const ms = Number(String(stdout ?? '').trim());
  return status === 0 && Number.isFinite(ms) ? ms / DAY_MS : null;
}

export function failureText(days, vitestArgs) {
  const again = ['node scripts/check-time-bombs.mjs', ...(days === DEFAULT_DAYS ? [] : [`--days ${days}`]), '-- <test file>'].join(' ');
  return [
    `check-time-bombs: the suite fails with the clock moved ${days} days ahead${vitestArgs.length ? ` (vitest ${vitestArgs.join(' ')})` : ''}.`,
    'A test named above that passes in `npm run test` is green only because of today\'s date, and will turn main red on a later day.',
    'It reads the real clock next to a date written in its fixture. Hand the code the clock (`now`), or build the fixture\'s dates from the clock the code reads.',
    `Run it here: ${again}`,
  ];
}

function main() {
  const { days, vitest } = parseArgs(process.argv.slice(2));
  const env = movedEnv(process.env, days);
  const moved = measuredShiftDays(env);
  // A check that runs on the real clock by mistake is green and proves nothing.
  if (moved === null || Math.abs(moved - days) > 0.01) {
    console.error(`::error title=Time-bomb check::the clock did not move: asked for ${days} days, a node process started with this environment is ${moved ?? 'not answering'} days off. Nothing was tested.`);
    return 1;
  }
  console.log(`check-time-bombs: clock moved ${days} days ahead, to ${new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10)}`);
  const bin = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
  const { status } = spawnSync(process.execPath, [bin, 'run', ...vitest], { cwd: ROOT, stdio: 'inherit', env });
  if (status === 0) return 0;
  const text = failureText(days, vitest);
  console.error(`\n::error title=Time-bomb check::${text[0]} ${text[1]}`);
  for (const line of text.slice(2)) console.error(line);
  return status ?? 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(main());
