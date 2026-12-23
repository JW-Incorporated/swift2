// Does every format still come out? One outcome alarm per draftable format (photo, news, reel, swipe post, story):
// it drafted nothing, or published nothing, for the window it owes. Deterministic, zero AI, read-only.
//
// Why (2026-12-21): since the video formats were switched on, 11 reels, swipe posts and stories were drafted and
// one was published; no story ever went out; photo posts stopped for three days. Every lane's own check was green
// or said so only to Marjorie (the planner alerts are hers to redispatch, scripts/marjorie/lib/alert-notify.mjs),
// and the 40h alarm looks at all posts together, so one lane can die behind another. This one counts outcomes
// per format and reaches the owner's channel, by the same route as check-social-silence.mjs (upsert-alert.sh,
// Marjorie row `social-silence`). The stage checks stay: they say WHY, this says THAT.
//
//   drafted    draft PRs by branch name (tree/draft/<date> photo, <date>-event-<n> news, reel-*, carousel-*, story-*)
//   published  social/posted records of Instagram, X and Facebook by kind (main's folder plus the ledger overlay)
//
// A lane owes nothing while it is switched off, while SOCIAL_FREEZE is set, or before it has been on for the whole
// window (the switch ledger says since when). A freeze that changed inside the window leaves the alert as it is.
// News is asked of us, not planned: it owes a draft only when Tree was handed a story in the window and did not
// decline it (a decline also ends green, and leaves his fixed comment on the intake issue), and a post only when a
// news draft was opened in it.
//
// Under each funnel stand the lines of format-funnel.mjs: the pieces published per platform (TikTok and YouTube
// too, which no alarm counts), what the judge and the peer review held and on which checks, and the open drafts
// that are held. They are shown in the log every day and in an alert; they open no alert and change no verdict.
//
// Usage: node scripts/watchdog/check-format-output.mjs            verdict only, opens nothing
//        node scripts/watchdog/check-format-output.mjs --alerts   also open/close through upsert-alert.sh
// Env:   SILENCE_EXTRA_POSTED  a second social/posted folder (the social-ledger overlay of the silence step)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { isDeclineComment, runIssue } from '../social/lib/event-dispatch.mjs';
import { LANE_SWITCHES, mayOpen } from '../social/lib/made-by.mjs';
import { loadStrategyParams } from '../social/lib/strategy-params.mjs';
import { QUIET_DAYS as PLANNER_QUIET_DAYS } from './check-format-planner.mjs';
import { verdictsOfPr } from './check-judge-pass-rate.mjs';
import { isFrozen } from './check-posting-gap.mjs';
import { WATCHED_PLATFORMS, gh, readFreezeChange } from './check-social-silence.mjs';
import { funnelDetail } from './format-funnel.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DAY_MS = 86_400_000;
export const EVENT_WORKFLOW = 'routine-tree-event-draft.yml';
/** How far back the PRs and the funnel in the alert go. Longer than every window below. */
export const LOOK_BACK_DAYS = 15;
/** Exit code: the check could not read what it needs and has said so itself, under TITLES.broken. */
export const SELF_REPORTED = 3;
/** A draft this old had its chance to post (the poster's 48h rule). */
const SETTLE_DAYS = 2;
/** The planner that makes swipe posts and stories. Reels have their own: the series opens reel drafts without this one. */
const FORMAT_PLANNER = ['SOCIAL_FORMAT_PLANNER_ENABLED'];

/**
 * Per format: its plain name, the branches that are its drafts, and the days after which 0 is a fault.
 * Story and swipe-post drafting windows are the format planner's own (check-format-planner.mjs QUIET_DAYS); the
 * reel's is the reel planner's (check-reel-planner.mjs QUIET_DAYS, pinned by the test). Publishing windows follow
 * the week table (formats/week.mjs): photos daily, four or more reels and five stories a week, one swipe post a week.
 */
export const FORMATS = Object.freeze({
  photo: { name: 'photo posts', branch: /^tree\/draft\/\d{4}-\d{2}-\d{2}(?!-event-)(?:-[a-z0-9-]+)?$/, draftDays: 3, postDays: 3, switches: [], runs: 'routine-tree-daily-draft.yml (its "held N/M" log line)' },
  news: { name: 'news posts', branch: /^tree\/draft\/\d{4}-\d{2}-\d{2}-event-\d+$/, draftDays: 7, postDays: 7, switches: [], runs: EVENT_WORKFLOW },
  reel: { name: 'reels', branch: /^tree\/draft\/reel-/, draftDays: 4, postDays: 7, switches: ['SOCIAL_REEL_PLANNER_ENABLED', LANE_SWITCHES.reel], runs: 'social-reel-planner.yml, then social-format-planner.yml (reels)' },
  carousel: { name: 'swipe posts', branch: /^tree\/draft\/carousel-/, draftDays: PLANNER_QUIET_DAYS.carousel, postDays: 14, switches: [...FORMAT_PLANNER, LANE_SWITCHES.carousel], runs: 'social-format-planner.yml' },
  story: { name: 'stories', branch: /^tree\/draft\/story-/, draftDays: PLANNER_QUIET_DAYS.story, postDays: 7, switches: [...FORMAT_PLANNER, LANE_SWITCHES.story], runs: 'social-format-planner.yml' },
});
export const TITLES = Object.freeze({
  ...Object.fromEntries(Object.entries(FORMATS).map(([format, { name }]) => [format, `Watchdog: ${name} stopped coming out`])),
  broken: 'Watchdog: the format output check itself fails',
});

/** Which format a draft branch belongs to, or null (a branch of no lane we count). */
export const formatOfBranch = (ref) => Object.keys(FORMATS).find((f) => FORMATS[f].branch.test(ref ?? '')) ?? null;
/** Which format a posted record is. */
export const formatOfRecord = (r) => (['reel', 'carousel', 'story'].includes(r?.mediaKind) ? r.mediaKind : r?.extraSlot === 'news' ? 'news' : 'photo');

/** Pure. The newest time (ms) one of `names` was turned on in the switch ledger, or 0. */
export function switchedOnAt(ledger, names) {
  let at = 0;
  for (const line of String(ledger ?? '').split('\n')) {
    const [, when, name, change] = line.split('|').map((cell) => cell.trim());
    if (names.includes(name) && /-> true$/.test(change ?? '')) at = Math.max(at, Date.parse(when) || 0);
  }
  return at;
}

/**
 * Posted records of every platform: `{ format, piece, ms, platform }`, one per file name. Throws if `dir` cannot be
 * read. The verdict counts the watched platforms only (`watched`); the others are for the funnel's platform line.
 */
export function readPosted(dir) {
  const out = new Map();
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    let record;
    try {
      record = JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    const ms = Date.parse(record?.postedAt ?? '');
    if (Number.isNaN(ms) || typeof record?.platform !== 'string') continue;
    out.set(name, { format: formatOfRecord(record), piece: record.reelId ?? record.pieceId ?? record.campaign ?? name, ms, platform: record.platform });
  }
  return out;
}
/** A record the outcome alarm counts: of Instagram, X or Facebook. One without a platform is a test's shorthand. */
const watched = (p) => p.platform === undefined || WATCHED_PLATFORMS.includes(p.platform);

/**
 * Pure. One format's verdict: `{ format, state, lines, body }`, `state` one of
 *   'off'      switched off or frozen: owes nothing, an open alert closes
 *   'clear'    every leg it owes has at least one
 *   'problem'  a leg it owes has 0
 *   'unknown'  the freeze changed inside a window and nothing else is wrong: the alert stays as it is
 * `prs`: [{ number, headRefName, createdAt, state }], `posted`: [{ format, piece, ms, platform }], `eventRuns`: [{ createdAt, conclusion, declined }],
 * `verdicts`: the judge's last word per draft (format-funnel.mjs), for the lines under the funnel only.
 */
export function formatVerdict(format, { prs, posted, eventRuns = [], verdicts, env, params, ledger = '', freezeChange = { ms: 0, known: true }, now }) {
  const spec = FORMATS[format];
  const nowMs = now.getTime();
  const within = (ms, days) => ms <= nowMs && nowMs - ms <= days * DAY_MS;
  const laneOff = spec.switches.some((name) => env[name] !== 'true') || (LANE_SWITCHES[format] && !mayOpen(format, params, env));
  if (isFrozen(env.SOCIAL_FREEZE) || laneOff) return { format, state: 'off', lines: [], body: '' };
  const mine = prs.filter((p) => formatOfBranch(p.headRefName) === format).map((p) => ({ ...p, ms: Date.parse(p.createdAt) }));
  const everywhere = posted.filter((p) => p.format === format);
  const out = everywhere.filter(watched);
  const count = (list, days) => new Set(list.filter((x) => within(x.ms, days)).map((x) => x.piece ?? x.headRefName)).size;
  const onSince = switchedOnAt(ledger, spec.switches);
  const lines = [];
  let unsure = false;
  const leg = (what, days, owed, list, where) => {
    if (!owed || nowMs - onSince < days * DAY_MS) return; // not asked, or not on for a whole window yet
    if ((freezeChange.ms || 0) > nowMs - days * DAY_MS) { unsure = true; return; }
    if (count(list, days) === 0) lines.push(`0 ${what} in the last ${days} days. ${where}`);
  };
  // News is asked of us: a story handed over at least a day ago and not declined owes a draft, a draft that had its two days owes a post.
  const asked = format !== 'news' || eventRuns.some((r) => r.conclusion === 'success' && !r.declined && within(Date.parse(r.createdAt), spec.draftDays) && nowMs - Date.parse(r.createdAt) >= DAY_MS);
  const due = format !== 'news' || mine.some((p) => within(p.ms, spec.postDays) && nowMs - p.ms >= SETTLE_DAYS * DAY_MS);
  leg('drafted', spec.draftDays, asked, mine, `Nothing opened a draft: start at the newest run of ${spec.runs}.`);
  leg('published', spec.postDays, due, out, 'Drafts die between the draft and the post: read the judge\'s comment on the newest draft PRs of this kind, then the newest social-tree-approve.yml and social-poster.yml runs.');
  const recent = mine.filter((p) => within(p.ms, LOOK_BACK_DAYS));
  const by = (state) => recent.filter((p) => p.state === state).length;
  const funnel = `The last ${LOOK_BACK_DAYS} days: ${recent.length} drafted (${by('MERGED')} merged, ${by('CLOSED')} closed unmerged, ${by('OPEN')} open), ${count(out, LOOK_BACK_DAYS)} published.`;
  const detail = funnelDetail(format, { prs: recent, posted: everywhere.filter((p) => within(p.ms, LOOK_BACK_DAYS)), verdicts });
  const early = freezeChange.known ? '' : '\n\nThe time SOCIAL_FREEZE was last lifted could not be read. If the owner lifted a freeze inside the window, this alert came too early.';
  const body = lines.length ? `**${spec.name[0].toUpperCase()}${spec.name.slice(1)}** (SOCIAL_FREEZE is off, the lane is switched on):\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\n${funnel}\n\n${detail.map((l) => `- ${l}`).join('\n')}\n\nThis alert closes itself when the count is above 0 again.${early}\n` : '';
  return { format, state: lines.length ? 'problem' : unsure ? 'unknown' : 'clear', lines, body, funnel, detail };
}

/**
 * Draft PRs and event-draft runs of the look-back, read through `gh` (three tries, as the silence check). A green
 * run is `declined` when the intake issue it was for carries Tree's decline comment from after the run began: the
 * dispatcher's own reading (lib/event-dispatch.mjs). A run without a readable issue number counts as not declined.
 * `verdicts` is the judge's last word per draft, for the funnel's lines only: null when it cannot be read, and the
 * outcome alarm goes on without it (`log` says so).
 */
export function fetchState({ run = gh, now = new Date(), repo = process.env.REPO || process.env.GITHUB_REPOSITORY, log = console.log } = {}) {
  const since = new Date(now.getTime() - LOOK_BACK_DAYS * DAY_MS).toISOString().slice(0, 10);
  const prs = JSON.parse(run(['pr', 'list', '--state', 'all', '--limit', '400', '--search', `head:tree/draft/ created:>=${since}`, '--json', 'number,headRefName,createdAt,state']));
  const runs = JSON.parse(run(['run', 'list', '--workflow', EVENT_WORKFLOW, '--limit', '60', '--json', 'createdAt,conclusion,displayTitle']));
  if (!Array.isArray(prs) || !Array.isArray(runs)) throw new Error('GitHub gave no list');
  const declines = new Map();
  const declinesOf = (issue) => {
    if (!declines.has(issue)) {
      const comments = JSON.parse(run(['api', `repos/${repo || '{owner}/{repo}'}/issues/${issue}/comments?per_page=100`]));
      if (!Array.isArray(comments)) throw new Error(`GitHub gave no comments for intake #${issue}`);
      declines.set(issue, comments.filter(isDeclineComment).map((c) => Date.parse(c.created_at)));
    }
    return declines.get(issue);
  };
  const eventRuns = runs.map((r) => {
    const issue = runIssue(r);
    const asks = r.conclusion === 'success' && issue !== null && now.getTime() - Date.parse(r.createdAt) <= LOOK_BACK_DAYS * DAY_MS;
    return { createdAt: r.createdAt, conclusion: r.conclusion, declined: asks && declinesOf(issue).some((at) => at >= Date.parse(r.createdAt)) };
  });
  let verdicts = null;
  try {
    if (!repo) throw new Error('no repository is named (REPO)');
    const api = (route) => JSON.parse(run(['api', route]));
    verdicts = prs.filter((p) => Number.isInteger(p.number) && formatOfBranch(p.headRefName)).flatMap((p) => verdictsOfPr({ repo, number: p.number, api }));
  } catch (error) {
    log(`format-output: the judge's verdicts were not read (${String(error.message).split('\n')[0]}); the funnel goes without them`);
  }
  return { prs, eventRuns, verdicts };
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

/** Main's posted records, with the overlay's laid over them when it can be read. Only main's folder may throw. */
function postedOf(root, extraDir, log) {
  const all = readPosted(path.join(root, 'social', 'posted'));
  if (extraDir) {
    try {
      for (const [name, record] of readPosted(extraDir)) all.set(name, record);
    } catch (error) {
      log(`format-output: overlay ${extraDir} not read (${error.message}); main's social/posted only`);
    }
  }
  return [...all.values()];
}

/** Opens what holds and closes the rest, one title per format. What cannot be read touches no format alert and opens the one about the check. */
export function main({ root = ROOT, env = process.env, now = new Date(), alerts = process.argv.includes('--alerts'), upsert = runUpsert, log = console.log, state = () => fetchState({ now, log }), freezeChange = () => readFreezeChange({ env, root }) } = {}) {
  let verdicts = [];
  let broken = null;
  try {
    const read = { ...state(), posted: postedOf(root, env.SILENCE_EXTRA_POSTED, log), params: loadStrategyParams(root), ledger: readFileSync(path.join(root, 'docs', 'ops', 'switch-ledger.md'), 'utf8'), freezeChange: freezeChange(), env, now };
    verdicts = Object.keys(FORMATS).map((format) => formatVerdict(format, read));
  } catch (error) {
    broken = error.message;
    log(`format-output: could not read what it needs (${broken})`);
  }
  for (const v of verdicts) log(`format-output: ${v.format} ${v.state}${v.lines.length ? `: ${v.lines.map((l) => l.split('. ')[0]).join('; ')}` : ''}${v.funnel ? ` | ${[v.funnel, ...v.detail].join(' ')}` : ''}`);
  let failed = broken ? 1 : 0;
  let told = false;
  if (alerts) {
    const dir = mkdtempSync(path.join(tmpdir(), 'format-output-'));
    try {
      const file = path.join(dir, 'body.md');
      const plain = Object.fromEntries(Object.entries(env).filter(([name]) => name !== 'FREEZE_READ_TOKEN')); // the poster's PAT is for the one variables read only
      const send = (open, title, body) => {
        writeFileSync(file, body);
        const ok = upsert(open ? 'open' : 'close', title, file, { ...plain, ALERT_IF_OPEN: 'skip', ...(open ? { ALERT_MENTION_FOUNDER: '1' } : {}) }) === 0;
        if (!ok) failed += 1;
        return ok;
      };
      for (const v of verdicts.filter((x) => x.state !== 'unknown')) send(v.state === 'problem', TITLES[v.format], v.body || `This no longer holds, checked ${now.toISOString()}.\n`);
      told = send(Boolean(broken), TITLES.broken, broken ? `check-format-output.mjs could not read what it needs: ${broken}. See the newest watchdog run. Until it runs again, a format that stops coming out may not be noticed.\n` : `The format output check ran, ${now.toISOString()}.\n`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  // SELF_REPORTED: its own alert about itself is up already, so the workflow step must not open that title again.
  return broken && told && failed === 1 ? SELF_REPORTED : failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-format-output' });
}
