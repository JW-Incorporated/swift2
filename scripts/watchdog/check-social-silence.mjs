// Two outcome alarms for the social lane that the 48h-once-a-day posting-gap
// check missed (2026-12-21: nothing posted since 12-18 20:17Z, no alarm).
// Deterministic, zero AI, read-only. Run on every watchdog trigger (the hourly
// home-clock one included), because a 30h question needs an hourly look.
//
//   1. postingSilence: no Instagram / X / Facebook post for more than 30h while
//      SOCIAL_FREEZE is off. Only social/posted/ records of those three platforms
//      count: a YouTube upload Google locked to private, TikTok and the Threads
//      lane never write there, so they can neither raise nor hide this. Stories
//      are skipped (gone after a day), same as check-posting-gap.mjs.
//   2. draftingSilence: Tree's daily draft ran green on each of the last two
//      full UTC days but opened no tree/draft/* PR in them, or its own log said
//      it skipped calendar drafting (the "held N/M" line) on both days.
//
// Usage: node scripts/watchdog/check-social-silence.mjs            verdict only
//        node scripts/watchdog/check-social-silence.mjs --alerts   also open/close through upsert-alert.sh
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { isStoryItem } from '../social/lib/story-item.mjs';
import { isFrozen } from './check-posting-gap.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
export const SILENCE_HOURS = 30;
export const WATCHED_PLATFORMS = ['instagram', 'x', 'facebook'];
export const DRAFT_WORKFLOW = 'routine-tree-daily-draft.yml';
export const DRAFT_PREFIX = 'tree/draft/';
export const TITLES = {
  posting: `Watchdog: nothing posted to Instagram, X or Facebook in over ${SILENCE_HOURS}h`,
  drafting: 'Watchdog: Tree ran two days in a row and drafted nothing',
  broken: 'Watchdog: the social silence check itself fails',
};
const SKIP_LINE = /tree-inputs (\d{4}-\d{2}-\d{2}): held (\d+)\/(\d+)( \(calendar drafting skipped\))?/;
const dayOf = (value) => new Date(value).toISOString().slice(0, 10);

/** Newest `postedAt` per record of a watched platform. Throws if the folder cannot be read. */
export function readLastPost(dir = path.join(ROOT, 'social', 'posted')) {
  let newest = null;
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    let record;
    try {
      record = JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    if (isStoryItem(record) || !WATCHED_PLATFORMS.includes(record?.platform)) continue;
    const ms = Date.parse(record.postedAt ?? '');
    if (!Number.isNaN(ms) && (!newest || ms > newest.ms)) newest = { name, ms, platform: record.platform };
  }
  return newest;
}

/** Pure. A problem object, or null when posting is current, frozen or unmeasurable. */
export function postingSilence({ lastPost, freeze, freezeLiftedAt = 0, now }) {
  if (isFrozen(freeze) || !lastPost) return null;
  // A gap spent under a deliberate freeze is not silence: count from the later of the last post and the freeze's last change.
  const hours = (now.getTime() - Math.max(lastPost.ms, freezeLiftedAt || 0)) / HOUR_MS;
  if (hours <= SILENCE_HOURS) return null;
  return {
    title: TITLES.posting,
    body: `Nothing has posted to Instagram, X or Facebook for **${hours.toFixed(1)} hours** (limit ${SILENCE_HOURS}h; SOCIAL_FREEZE is off). Newest: ${new Date(lastPost.ms).toISOString()} on ${lastPost.platform}.\n\nThe daily 48h posting-gap check is too slow for this. Start at the newest social-poster.yml run, then at what Tree has open: dead or unmergeable drafts count toward Tree's "held" limit and stop it drafting. YouTube (private uploads) and Threads do not count here. This alert closes itself when a post lands.\n`,
  };
}

/**
 * Pure. `runs`: [{createdAt, conclusion, logLine}] of the daily draft workflow, `prs`: [{headRefName, createdAt}].
 * Looks at the two full UTC days before today. Today is skipped: its run may not have fired yet.
 * Returns 'unknown' when a day has no green run: the verdict is not made and an open alert stays as it is.
 */
export function draftingSilence({ runs, prs, freeze, now }) {
  if (isFrozen(freeze)) return null;
  const days = [1, 2].map((n) => dayOf(now.getTime() - n * DAY_MS));
  const greenRuns = days.map((d) => runs.find((r) => r.conclusion === 'success' && dayOf(r.createdAt) === d));
  if (greenRuns.some((r) => !r)) return 'unknown'; // a missing or red run has its own alarms; this is the green-but-empty case
  const drafted = prs.filter((p) => p.headRefName?.startsWith(DRAFT_PREFIX) && days.includes(dayOf(p.createdAt)));
  const skipped = greenRuns.map((r) => SKIP_LINE.exec(r.logLine ?? '')).map((m) => Boolean(m?.[4]));
  const noDrafts = drafted.length === 0;
  const skippedBoth = skipped.every(Boolean);
  if (!noDrafts && !skippedBoth) return null;
  const why = [
    noDrafts ? `no tree/draft PR was opened on ${days[1]} or ${days[0]}` : null,
    skippedBoth ? `its own log said "calendar drafting skipped" on both days (${greenRuns.map((r) => (SKIP_LINE.exec(r.logLine)?.[0] ?? '').replace('tree-inputs ', '')).join('; ')})` : null,
  ].filter(Boolean).join(', and ');
  return {
    title: TITLES.drafting,
    body: `Tree's daily draft ran green on ${days[1]} and ${days[0]}, but ${why}. Green runs that write nothing look healthy to every other alarm.\n\nUsual cause: the backlog count ("held N/M") includes failed, expired or unmergeable drafts, so Tree stops drafting. Look at open tree/draft PRs and close the dead ones. This alert closes itself when a day goes by with a draft opened and no skip.\n`,
  };
}

function gh(args) {
  let r;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status === 0) return r.stdout;
  }
  throw new Error(`gh ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || '').slice(0, 200)}`);
}

/** When SOCIAL_FREEZE last changed (ms), or 0 if the token may not read variables. */
export function freezeChangedAt(run = gh, repo = process.env.GITHUB_REPOSITORY) {
  try {
    return Date.parse(JSON.parse(run(['api', `repos/${repo}/actions/variables/SOCIAL_FREEZE`])).updated_at) || 0;
  } catch {
    return 0;
  }
}

/** The one `tree-inputs` line of a run's log. A log that cannot be read is no line, never a failure. */
export function fetchLogLine(id, run = gh) {
  try {
    return SKIP_LINE.exec(run(['run', 'view', String(id), '--log']))?.[0] ?? '';
  } catch {
    return '';
  }
}

export function fetchDraftState({ run = gh, now = new Date() } = {}) {
  const days = [1, 2].map((n) => dayOf(now.getTime() - n * DAY_MS));
  const listed = JSON.parse(run(['run', 'list', '--workflow', DRAFT_WORKFLOW, '--limit', '10', '--json', 'databaseId,createdAt,conclusion']));
  const runs = listed.map((r) => ({ ...r, logLine: days.includes(dayOf(r.createdAt)) && r.conclusion === 'success' ? fetchLogLine(r.databaseId, run) : '' }));
  const since = dayOf(now.getTime() - 2 * DAY_MS);
  const prs = JSON.parse(run(['pr', 'list', '--state', 'all', '--limit', '200', '--search', `head:${DRAFT_PREFIX} created:>=${since}`, '--json', 'headRefName,createdAt']));
  return { runs, prs };
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

/** Opens what holds, closes the rest. A leg that cannot be read leaves its alert untouched and fails the step. */
export function main({ root = ROOT, env = process.env, now = new Date(), alerts = process.argv.includes('--alerts'), upsert = runUpsert, log = console.log, drafts = () => fetchDraftState({ now }), freezeAt = () => freezeChangedAt() } = {}) {
  const verdicts = new Map();
  let broken = 0;
  try {
    verdicts.set(TITLES.posting, postingSilence({ lastPost: readLastPost(path.join(root, 'social', 'posted')), freeze: env.SOCIAL_FREEZE, freezeLiftedAt: freezeAt(), now }));
  } catch (error) {
    log(`social-silence: posting check could not run (${error.message})`);
    broken += 1;
  }
  try {
    const drafting = draftingSilence({ ...drafts(), freeze: env.SOCIAL_FREEZE, now });
    if (drafting !== 'unknown') verdicts.set(TITLES.drafting, drafting);
  } catch (error) {
    log(`social-silence: drafting check could not run (${error.message})`);
    broken += 1;
  }
  for (const [title, problem] of verdicts) log(problem ? `social-silence: ${title}` : `social-silence: clear (${title})`);
  if (alerts) {
    const dir = mkdtempSync(path.join(tmpdir(), 'social-silence-'));
    try {
      const file = path.join(dir, 'body.md');
      // A leg that broke leaves its own alert as it is; one about the check itself opens instead.
      const self = broken ? { body: 'check-social-silence.mjs could not read part of its input (see the newest watchdog run). Until it runs again nobody notices when posting or Tree goes quiet.\n' } : null;
      for (const [title, problem] of [...verdicts, [TITLES.broken, self]]) {
        writeFileSync(file, problem?.body ?? `This no longer holds, checked ${now.toISOString()}.\n`);
        // Hourly runs: a standing alert is neither re-commented nor re-announced.
        if (upsert(problem ? 'open' : 'close', title, file, { ...env, ALERT_IF_OPEN: 'skip', ...(problem ? { ALERT_MENTION_FOUNDER: '1' } : {}) }) !== 0) broken += 1;
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return broken ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-social-silence' });
}
