// Is the planner of daily stories and carousels alive (docs/social/format-planner.md)? Read-only, no AI.
//
// Usage: node scripts/watchdog/check-format-planner.mjs --alert-body <file>
// Env: SOCIAL_FORMAT_PLANNER_ENABLED, GH_TOKEN, REPO.
// Exit: 0 = fine or switched off (caller closes the alert), 1 = it needs a look (caller opens it),
//       2 = the check itself broke (caller leaves that alert alone and opens one about the check).
import { writeFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { draftBranches, madeByRuns, runGh } from '../social/lib/piece-memory.mjs';

const DAY_MS = 86_400_000;
export const WORKFLOW = 'social-format-planner.yml';
/** What every real run leaves (formats/make.mjs `stateName`): `formats-state.story-on.carousel-off.themes-7`. */
export const STATE_PREFIX = 'formats-state.';
/** Days without a new draft of a kind. Questions come on Wednesday and Sunday at the latest, a carousel every week. */
export const QUIET_DAYS = Object.freeze({ story: 5, carousel: 9 });
/** Most themes rest at any time, so a few usable ones are normal. Below this next week may have none. */
export const MIN_THEMES = 2;
/** The cron and the clock start it daily. Also the time within which a fault has to be heard. */
const SILENT_DAYS = 2;
/** The second daily run has its own name, so that the clock can tell the two apart. */
const RUNS = { make: ['make', 'second'], reels: ['reels'] };
const FAILED = new Set(['failure', 'timed_out', 'startup_failure', 'action_required']);

/** What is wrong, as sentences; `[]` when nothing is. `runs` and `states` newest first, `states` as `{ name, date }`. */
export function formatPlannerProblems({ runs, states, branches, now }) {
  const problems = [];
  const since = (date) => (now - Date.parse(date)) / DAY_MS;
  const settled = runs.filter((r) => r.status === 'completed' && !['skipped', 'cancelled'].includes(r.conclusion));
  for (const [mode, what] of [['make', 'The run that makes stories and carousels'], ['reels', 'The run that opens the drafts of new reels']]) {
    const own = settled.filter((r) => RUNS[mode].some((name) => r.displayTitle === `social-format-planner (${name})`));
    const failed = own.filter((r) => FAILED.has(r.conclusion));
    if (own[0] && FAILED.has(own[0].conclusion)) problems.push(`${what} failed the last time: ${own[0].url}`);
    // The second run of a day can be green only because nothing was left to try.
    else if (failed.filter((r) => since(r.createdAt) <= SILENT_DAYS).length > 1) problems.push(`${what} failed more than once in ${SILENT_DAYS} days: ${failed[0].url}`);
  }
  // A run in which every job was skipped leaves no state, whatever colour GitHub gives it.
  const newest = runs.length ? since(runs[0].createdAt) : Infinity;
  const green = settled.filter((r) => /\((?:make|second)\)$/.test(r.displayTitle) && r.conclusion === 'success' && since(r.createdAt) <= SILENT_DAYS);
  if (runs.length && newest > SILENT_DAYS) problems.push(`Nothing has started it for ${Math.floor(newest)} days.`);
  else if (green.length > 1 && !states.some(({ date }) => since(date) <= SILENT_DAYS + 1)) problems.push(`It is started, but no run did anything for ${SILENT_DAYS} days.`);
  const missed = states.filter(({ name, date }) => name.includes('.missed') && since(date) <= SILENT_DAYS).at(-1);
  if (missed) problems.push(`A story or carousel was lost: the run of ${missed.date} came too late for its approval.`);
  for (const [kind, days] of Object.entries(QUIET_DAYS)) {
    // Counted from the day this kind was switched on, so neither a new planner nor a new lane owes anything yet.
    let from = null;
    for (const { name, date } of states) {
      if (!name.includes(`.${kind}-on`) || (from && Date.parse(from) - Date.parse(date) > SILENT_DAYS * DAY_MS)) break;
      from = date;
    }
    if (from && since(from) > days && !branches.some((b) => b.ref.startsWith(`tree/draft/${kind}-`) && since(b.date) <= days)) problems.push(`No ${kind} was drafted for ${days} days.`);
  }
  const themes = /\.themes-(\d+)$/.exec(states[0]?.name ?? '')?.[1];
  if (themes !== undefined && Number(themes) < MIN_THEMES && states[0].name.includes('.carousel-on')) problems.push(`The carousel themes run out: ${themes} could be used today, the others rest or have too few stories. New ones go into scripts/social/formats/themes.mjs.`);
  return problems;
}

function main() {
  const at = process.argv.indexOf('--alert-body');
  const finish = (code, text) => { console.log(text); if (at > 0) writeFileSync(process.argv[at + 1], `${text}\n`); return code; };
  if (process.env.SOCIAL_FORMAT_PLANNER_ENABLED !== 'true') return finish(0, 'The format planner is switched off.');
  try {
    const repo = process.env.REPO ?? process.env.GITHUB_REPOSITORY;
    const runs = JSON.parse(runGh(['run', 'list', '--repo', repo, '--workflow', WORKFLOW, '--limit', '60', '--json', 'displayTitle,status,conclusion,createdAt,url']));
    const problems = formatPlannerProblems({ runs, states: madeByRuns({ workflow: WORKFLOW, prefix: STATE_PREFIX, repo }), branches: draftBranches(), now: Date.now() });
    return problems.length ? finish(1, `The planner of daily stories and carousels needs a look:\n\n${problems.map((p) => `- ${p}`).join('\n')}\n\nWhat it does: docs/social/format-planner.md. This alert closes itself.`) : finish(0, 'The format planner works.');
  } catch (err) {
    console.error(`check-format-planner could not run: ${err.message}`);
    return 2;
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-format-planner' });
