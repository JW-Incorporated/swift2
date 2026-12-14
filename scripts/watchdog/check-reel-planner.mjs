// Is the planner of short videos alive, and does it have enough to tell (docs/social/reel-planner.md)? Read-only, no AI.
//
// Usage: node scripts/watchdog/check-reel-planner.mjs --alert-body <file>
// Env: SOCIAL_REEL_PLANNER_ENABLED, SOCIAL_FORMAT_PLANNER_ENABLED, SOCIAL_VIDEO_ENABLED, GH_TOKEN, REPO.
// Exit: 0 = fine or switched off (caller closes the alert), 1 = it needs a look (caller opens it),
//       2 = the check itself broke (caller leaves that alert alone and opens one about the check).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { madeByRuns } from '../social/lib/piece-memory.mjs';
import { ARTIFACT, REST_DAYS, WORKFLOW, familyOf, readMemory } from '../social/planner/memory.mjs';
import { RECEIVER_SWITCHES, noReceiver } from '../social/planner/receiver.mjs';
import { CLUE_SCRIPTS } from '../social/planner/written/clues.mjs';
import { DAY_SCRIPTS } from '../social/planner/written/on-this-day.mjs';

const DAY_MS = 86_400_000;
const SWITCH = 'SOCIAL_REEL_PLANNER_ENABLED';
const LEDGER = new URL('../../docs/ops/switch-ledger.md', import.meta.url);
const MAKE_RUN = 'social-reel-planner (make)';
/** Four reels a week leave two empty days in a row now and then, never four. */
export const QUIET_DAYS = 4;
/** Scripts are written by hand, so there has to be time to write more. */
export const LEAST_DAYS = 30;
/** Written dates lie a few weeks apart. A wider hole means nobody wrote the next ones. */
const HOLE_DAYS = 45;

/** Days until the written dates stop, seen from `today`. */
export function datesLast(today, scripts = DAY_SCRIPTS) {
  const year = Number(today.slice(0, 4));
  const ahead = Object.values(scripts).flatMap(({ day }) => [year, year + 1].map((y) => (Date.parse(`${y}-${day}`) - Date.parse(today)) / DAY_MS)).filter((days) => days >= 0 && days < 365).sort((a, b) => a - b);
  let last = 0;
  for (const days of ahead) {
    if (days - last > HOLE_DAYS) break;
    last = days;
  }
  return last;
}

/** Clues with a script that are not resting; the plan tells one a week. */
export const cluesLeft = (entries, now, scripts = CLUE_SCRIPTS) =>
  Object.keys(scripts).filter((id) => !entries.some((e) => familyOf(e.id) === id && now - Date.parse(e.date) < REST_DAYS.clue * DAY_MS)).length;

/**
 * Since when it can make reels, as far as anything shows it: the last time its switch, or one of those of whoever takes
 * the reels, was turned on in the switch ledger, or the last daily run that GitHub skipped because it was off, whichever
 * is later. 0 when nothing shows it.
 */
export function onSince(runs, ledger = '') {
  const flips = ledger.split('\n').map((l) => l.split('|').map((cell) => cell.trim())).filter(([, , name, change]) => [SWITCH, ...RECEIVER_SWITCHES].includes(name) && /-> true$/.test(change));
  const skipped = runs.filter((r) => r.displayTitle === MAKE_RUN && r.conclusion === 'skipped');
  return Math.max(0, ...flips.map(([, at]) => Date.parse(at)), ...skipped.map((r) => Date.parse(r.createdAt)));
}

/** What is wrong, as sentences; `[]` when nothing is. `runs` newest first, `made` the pieces of those runs, `entries` every earlier reel, `ledger` the text of the switch ledger, `nobody` why no finished reel can become a draft (receiver.mjs), or null. */
export function reelPlannerProblems({ runs, made, entries, now, ledger, nobody = null }) {
  const problems = [];
  const makes = runs.filter((r) => r.displayTitle === MAKE_RUN && r.status === 'completed' && !['skipped', 'cancelled'].includes(r.conclusion));
  const since = (date) => (now - Date.parse(date)) / DAY_MS;
  if (makes[0] && makes[0].conclusion !== 'success') problems.push(`The last run ended with "${makes[0].conclusion}": ${makes[0].url}`);
  // Then it makes nothing on purpose, and that is the one thing to say about its silence.
  if (nobody) problems.push(`It is switched on, but nothing takes its reels, so it makes none: ${nobody}. Finish the order in docs/social/switching-on.md, or switch ${SWITCH} off.`);
  // A planner that was switched on lately, for the first time or again, owes nothing yet.
  const on = onSince(runs, ledger);
  if (!nobody && makes.some((r) => Date.parse(r.createdAt) >= on && since(r.createdAt) > QUIET_DAYS) && !made.some(({ date }) => since(date) <= QUIET_DAYS)) problems.push(`No reel was made for ${QUIET_DAYS} days.`);
  const clues = cluesLeft(entries, now);
  if (clues * 7 < LEAST_DAYS) problems.push(`Only ${clues} written clues are left, one a week. New ones go into scripts/social/planner/written/clues.mjs.`);
  const days = datesLast(new Date(now).toISOString().slice(0, 10));
  if (days < LEAST_DAYS) problems.push(`The written dates stop in ${days} days. New ones go into scripts/social/planner/written/on-this-day.mjs.`);
  return problems;
}

function main() {
  const at = process.argv.indexOf('--alert-body');
  const finish = (code, text) => { console.log(text); if (at > 0) writeFileSync(process.argv[at + 1], `${text}\n`); return code; };
  if (process.env[SWITCH] !== 'true') return finish(0, 'The reel planner is switched off.');
  try {
    const repo = process.env.REPO ?? process.env.GITHUB_REPOSITORY;
    const now = Date.now();
    const runs = JSON.parse(execFileSync('gh', ['run', 'list', '--repo', repo, '--workflow', WORKFLOW, '--limit', '60', '--json', 'displayTitle,status,conclusion,createdAt,url'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }));
    const { entries } = readMemory({ repo, today: new Date(now).toISOString().slice(0, 10) });
    const problems = reelPlannerProblems({ runs, made: madeByRuns({ workflow: WORKFLOW, prefix: ARTIFACT, repo }), entries, now, ledger: readFileSync(LEDGER, 'utf8'), nobody: noReceiver() });
    return problems.length ? finish(1, `The planner of short videos needs a look:\n\n${problems.map((p) => `- ${p}`).join('\n')}\n\nWhat it does: docs/social/reel-planner.md. This alert closes itself.`) : finish(0, 'The reel planner works.');
  } catch (err) {
    console.error(`check-reel-planner could not run: ${err.message}`);
    return 2;
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-reel-planner' });
