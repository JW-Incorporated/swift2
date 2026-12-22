// Two outcome alarms for the social lane that the old once-a-day 48h
// posting-gap check missed (2026-12-21: nothing posted since 12-18 20:17Z, no
// alarm). Deterministic, zero AI, read-only. Run on every watchdog trigger (the
// hourly home-clock one included), because a 40h question needs an hourly look.
// It replaces the 48h step in watchdog.yml, so one outage pages once.
//
//   1. postingSilence: no Instagram / X / Facebook post for more than 40h while
//      SOCIAL_FREEZE is off. Only social/posted/ records of those three platforms
//      count: a YouTube upload Google locked to private, TikTok and the Threads
//      lane never write there, so they can neither raise nor hide this. Stories
//      are skipped (gone after a day), same as check-posting-gap.mjs. 40h, not
//      less: the record holds ordinary 47-48h gaps on six dates.
//   2. draftingSilence: Tree's daily draft ran green on each of the last two
//      full UTC days but opened no tree/draft/* PR in them, or its own log said
//      it skipped calendar drafting (the "held N/M" line) on both days.
//
// A freeze lifted inside a window is not silence: both legs need the time
// SOCIAL_FREEZE last changed. The switch ledger (docs/ops/switch-ledger.md)
// holds every agent change without a token, but only the owner lifts a freeze,
// in the GitHub UI, so the lift time comes from the variables API, which the
// job token may not read: FREEZE_READ_TOKEN (the poster's PAT) is given to that
// one call only. When it cannot be read the check says so loudly.
//
// Usage: node scripts/watchdog/check-social-silence.mjs            verdict only, opens nothing
//        node scripts/watchdog/check-social-silence.mjs --alerts   also open/close through upsert-alert.sh
// Env:   SILENCE_EXTRA_POSTED  a second social/posted folder (the social-ledger overlay), read additively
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
export const SILENCE_HOURS = 40;
export const WATCHED_PLATFORMS = ['instagram', 'x', 'facebook'];
export const DRAFT_WORKFLOW = 'routine-tree-daily-draft.yml';
export const DRAFT_PREFIX = 'tree/draft/';
// Only the daily calendar draft's branch (tree/draft/<date>): reel, story and carousel drafts come from other lanes
// and must not hide a daily run that drafted nothing.
export const DAILY_DRAFT = /^tree\/draft\/\d{4}-\d{2}-\d{2}$/;
// An owner lift by deleting the variable leaves no time anywhere; after this long an agent freeze is surely over.
export const DELETED_LIFT_UNKNOWN_DAYS = 14;
export const RETRY_PAUSES_MS = [5_000, 15_000];
export const TITLES = {
  posting: `Watchdog: nothing posted to Instagram, X or Facebook in over ${SILENCE_HOURS}h`,
  drafting: 'Watchdog: Tree ran two days in a row and drafted nothing',
  broken: 'Watchdog: the social silence check itself fails',
};
const SKIP_LINE = /tree-inputs (\d{4}-\d{2}-\d{2}): held (\d+)\/(\d+)( \(calendar drafting skipped\))?/;
const dayOf = (value) => new Date(value).toISOString().slice(0, 10);
// The poster's PAT is for the one variables read below; nothing else (gh children, upsert-alert.sh) gets it.
const withoutToken = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => k !== 'FREEZE_READ_TOKEN'));
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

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

/** The newer of two readLastPost results. */
export const newer = (a, b) => (!a ? b : !b ? a : b.ms > a.ms ? b : a);

/** Pure. `freezeChange`: {ms, known}. A problem object, or null when posting is current, frozen or unmeasurable. */
export function postingSilence({ lastPost, freeze, freezeChange = { ms: 0, known: true }, now }) {
  if (isFrozen(freeze) || !lastPost) return null;
  // A gap spent under a deliberate freeze is not silence: count from the later of the last post and the freeze's last change.
  const hours = (now.getTime() - Math.max(lastPost.ms, freezeChange.ms || 0)) / HOUR_MS;
  if (hours <= SILENCE_HOURS) return null;
  const unsure = freezeChange.known ? '' : `\n\nThe time SOCIAL_FREEZE was last lifted could not be read. If the owner lifted a freeze less than ${SILENCE_HOURS}h ago, this alert came too early.\n`;
  return {
    title: TITLES.posting,
    body: `Nothing has posted to Instagram, X or Facebook for **${hours.toFixed(1)} hours** (limit ${SILENCE_HOURS}h; SOCIAL_FREEZE is off). Newest: ${new Date(lastPost.ms).toISOString()} on ${lastPost.platform}.\n\nStart at the newest social-poster.yml run, then at what Tree has open: dead or unmergeable drafts count toward Tree's "held" limit and stop it drafting. YouTube (private uploads) and Threads do not count here. This alert closes itself when a post lands.\n${unsure}`,
  };
}

/**
 * Pure. `runs`: [{createdAt, conclusion, logLine}] of the daily draft workflow, `prs`: [{headRefName, createdAt}].
 * Looks at the two full UTC days before today. Today is skipped: its run may not have fired yet.
 * Returns 'unknown' when a day has no green run, or the freeze changed (or may have) inside the window:
 * the verdict is not made and an open alert stays as it is.
 */
export function draftingSilence({ runs, prs, freeze, freezeChange = { ms: 0, known: true }, now }) {
  if (isFrozen(freeze)) return null;
  const days = [1, 2].map((n) => dayOf(now.getTime() - n * DAY_MS));
  // Tree drafts nothing while frozen, so a freeze that ended inside the two days explains an empty day.
  if (!freezeChange.known || (freezeChange.ms || 0) >= Date.parse(`${days[1]}T00:00:00Z`)) return 'unknown';
  const greenRuns = days.map((d) => runs.find((r) => r.conclusion === 'success' && dayOf(r.createdAt) === d));
  if (greenRuns.some((r) => !r)) return 'unknown'; // a missing or red run has its own alarms; this is the green-but-empty case
  const drafted = prs.filter((p) => DAILY_DRAFT.test(p.headRefName ?? '') && days.includes(dayOf(p.createdAt)));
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

/** `gh` with up to 3 attempts and a pause between them (5s, 15s, as gh-retry.sh). */
export function gh(args, { env = withoutToken(process.env), spawn = spawnSync, pause = sleep, pauses = RETRY_PAUSES_MS } = {}) {
  let r;
  for (let attempt = 0; attempt <= pauses.length; attempt += 1) {
    if (attempt > 0) pause(pauses[attempt - 1]);
    r = spawn('gh', args, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
    if (r.status === 0) return r.stdout;
    if (/HTTP 404/.test(r.stderr || '')) break; // a missing thing stays missing: no retry
  }
  throw new Error(`gh ${args.slice(0, 2).join(' ')} failed: ${(r.stderr || '').slice(0, 200)}`);
}

/** Pure. Newest time (ms) a SOCIAL_FREEZE row was written to the switch ledger, or 0. */
export function ledgerFreezeChange(text) {
  let newest = 0;
  for (const m of String(text ?? '').matchAll(/^\|\s*(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s*\|\s*SOCIAL_FREEZE\s*\|/gm)) {
    newest = Math.max(newest, Date.parse(m[1]) || 0);
  }
  return newest;
}

/**
 * When SOCIAL_FREEZE last changed: {ms, known}. The ledger always counts; the API (the owner's lifts) only
 * with FREEZE_READ_TOKEN. A variable that does not exist (404) has never been set: known, nothing to add.
 */
export function readFreezeChange({ env = process.env, root = ROOT, run = gh } = {}) {
  let ms = 0;
  try {
    ms = ledgerFreezeChange(readFileSync(path.join(root, 'docs', 'ops', 'switch-ledger.md'), 'utf8'));
  } catch {
    // No ledger is no agent change; the API below still answers for the owner's.
  }
  const token = env.FREEZE_READ_TOKEN;
  if (!token) return { ms, known: false };
  try {
    const out = run(['api', `repos/${env.GITHUB_REPOSITORY}/actions/variables/SOCIAL_FREEZE`], { env: { ...env, GH_TOKEN: token } });
    return { ms: Math.max(ms, Date.parse(JSON.parse(out).updated_at) || 0), known: true };
  } catch (error) {
    // 404: unset. Never set, or the owner lifted a freeze by deleting it, which leaves no time. Unknown while an
    // agent freeze from the ledger may still have been in force recently; else nothing to add.
    if (/HTTP 404/.test(error.message)) return { ms, known: !ms || Date.now() - ms > DELETED_LIFT_UNKNOWN_DAYS * DAY_MS };
    return { ms, known: false };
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

export function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

/** The newest watched post across main's social/posted and the optional overlay. Only main's folder may throw. */
function lastPostOf(root, extraDir, log) {
  let last = readLastPost(path.join(root, 'social', 'posted'));
  if (extraDir) {
    try {
      last = newer(last, readLastPost(extraDir));
    } catch (error) {
      log(`social-silence: overlay ${extraDir} not read (${error.message}); main's social/posted only`);
    }
  }
  return last;
}

/** Opens what holds, closes the rest. A leg that cannot be read leaves its alert untouched and opens the self alert. */
export function main({ root = ROOT, env = process.env, now = new Date(), alerts = process.argv.includes('--alerts'), upsert = runUpsert, log = console.log, drafts = () => fetchDraftState({ now }), freezeChange = () => readFreezeChange({ env, root }) } = {}) {
  const verdicts = new Map();
  const broken = [];
  const change = freezeChange();
  if (!change.known && !isFrozen(env.SOCIAL_FREEZE)) broken.push('the time SOCIAL_FREEZE last changed (FREEZE_READ_TOKEN missing or refused)');
  try {
    verdicts.set(TITLES.posting, postingSilence({ lastPost: lastPostOf(root, env.SILENCE_EXTRA_POSTED, log), freeze: env.SOCIAL_FREEZE, freezeChange: change, now }));
  } catch (error) {
    broken.push(`social/posted (${error.message})`);
  }
  try {
    const drafting = draftingSilence({ ...drafts(), freeze: env.SOCIAL_FREEZE, freezeChange: change, now });
    if (drafting !== 'unknown') verdicts.set(TITLES.drafting, drafting);
  } catch (error) {
    broken.push(`Tree's runs and draft PRs (${error.message})`);
  }
  for (const reason of broken) log(`social-silence: could not read ${reason}`);
  for (const [title, problem] of verdicts) log(problem ? `social-silence: ${title}` : `social-silence: clear (${title})`);
  let failed = broken.length;
  if (alerts) {
    const dir = mkdtempSync(path.join(tmpdir(), 'social-silence-'));
    try {
      const file = path.join(dir, 'body.md');
      // A leg that broke leaves its own alert as it is; one about the check itself opens instead.
      const self = broken.length ? { body: `check-social-silence.mjs could not read: ${broken.join('; ')}. See the newest watchdog run. Until it reads them again, posting or Tree going quiet may not be noticed.\n` } : null;
      for (const [title, problem] of [...verdicts, [TITLES.broken, self]]) {
        writeFileSync(file, problem?.body ?? `This no longer holds, checked ${now.toISOString()}.\n`);
        // Hourly runs: a standing alert is neither re-commented nor re-announced.
        if (upsert(problem ? 'open' : 'close', title, file, { ...withoutToken(env), ALERT_IF_OPEN: 'skip', ...(problem ? { ALERT_MENTION_FOUNDER: '1' } : {}) }) !== 0) failed += 1;
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-social-silence' });
}
