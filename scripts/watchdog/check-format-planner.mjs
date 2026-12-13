// Is the planner of daily stories and carousels alive (docs/social/format-planner.md)? Read-only, no AI.
//
// Usage: node scripts/watchdog/check-format-planner.mjs --alert-body <file>
// Env: SOCIAL_FORMAT_PLANNER_ENABLED, GH_TOKEN, REPO.
// Exit: 0 = fine or switched off (caller closes the alert), 1 = it needs a look (caller opens it),
//       2 = the check itself broke (caller changes nothing).
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { draftBranches } from '../social/formats/history.mjs';
import { THEME_REST_DAYS, THEMES } from '../social/formats/themes.mjs';
import { mayOpen } from '../social/lib/made-by.mjs';
import { loadStrategyParams } from '../social/lib/strategy-params.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DAY_MS = 86_400_000;
export const WORKFLOW = 'social-format-planner.yml';
const MAKE_RUN = 'social-format-planner (make)';
/** Days without a new draft of a kind. Five stories a week leave two days empty at most; a carousel comes weekly. */
export const QUIET_DAYS = Object.freeze({ story: 4, carousel: 15 });
/** Some themes have too few stories at any time, so this many rested ones means about two weeks are left. */
export const MIN_THEMES = 6;

/** What is wrong, as sentences; `[]` when nothing is. `runs` newest first, `branches` from formats/history.mjs. */
export function formatPlannerProblems({ runs, branches, params, now }) {
  const problems = [];
  const makes = runs.filter((r) => r.displayTitle === MAKE_RUN && r.status === 'completed' && !['skipped', 'cancelled'].includes(r.conclusion));
  if (makes[0] && makes[0].conclusion !== 'success') problems.push(`The last run ended with "${makes[0].conclusion}": ${makes[0].url}`);
  const since = (date) => (now - Date.parse(date)) / DAY_MS;
  for (const [kind, days] of Object.entries(QUIET_DAYS)) {
    // A planner that was switched on lately, or may not open this kind yet, owes nothing.
    if (!mayOpen(kind, params) || !makes.some((r) => since(r.createdAt) > days)) continue;
    if (!branches.some((b) => b.ref.startsWith(`tree/draft/${kind}-`) && since(b.date) <= days)) problems.push(`No ${kind} was drafted for ${days} days.`);
  }
  const rested = THEMES.filter(({ id }) => !branches.some((b) => b.ref.startsWith(`tree/draft/carousel-${id}-`) && since(b.date) < THEME_REST_DAYS));
  if (rested.length < MIN_THEMES) problems.push(`The carousel themes run out: only ${rested.length} of ${THEMES.length} were not used in the last ten weeks. New ones go into scripts/social/formats/themes.mjs.`);
  return problems;
}

function main() {
  const bodyFile = process.argv[process.argv.indexOf('--alert-body') + 1];
  const finish = (code, text) => { console.log(text); if (process.argv.includes('--alert-body')) writeFileSync(bodyFile, `${text}\n`); return code; };
  if (process.env.SOCIAL_FORMAT_PLANNER_ENABLED !== 'true') return finish(0, 'The format planner is switched off.');
  try {
    const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    const repo = process.env.REPO ? ['--repo', process.env.REPO] : [];
    const runs = JSON.parse(gh(['run', 'list', ...repo, '--workflow', WORKFLOW, '--limit', '60', '--json', 'displayTitle,status,conclusion,createdAt,url']));
    const problems = formatPlannerProblems({ runs, branches: draftBranches(), params: loadStrategyParams(ROOT), now: Date.now() });
    return problems.length ? finish(1, `The planner of daily stories and carousels needs a look:\n\n${problems.map((p) => `- ${p}`).join('\n')}\n\nWhat it does: docs/social/format-planner.md. This alert closes itself.`) : finish(0, 'The format planner works.');
  } catch (err) {
    console.error(`check-format-planner could not run: ${err.message}`);
    return 2;
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-format-planner' });
