// Is the reel engine silent, failing or unseen? (docs/social/results.md.) Zero
// AI, read-only, run once a day by watchdog.yml after the snapshot. Photos have
// their own alarm, check-posting-gap.mjs; this one looks at reels only, plus the
// Meta token, which photos need as well.
//
// Every problem has one title. A title that holds is opened, every other title is
// closed, through upsert-alert.sh, the route the photo alarms use: so there is
// one open alert per problem, and it closes by itself.
//
// While reels are switched off, or everything is frozen, silence is normal: only
// the token is watched then.
//
// Usage: node scripts/watchdog/check-social-engine.mjs           prints the verdict, changes nothing
//        node scripts/watchdog/check-social-engine.mjs --alerts  also opens and closes the alerts
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { readHealth, reelsRun } from '../social/lib/reel-health.mjs';
import { REEL_TARGETS } from '../social/lib/reel-item.mjs';
import { MIX_COPY, MIX_FILE, readMix } from '../social/lib/mix-file.mjs';
import { readPostMetrics } from '../social/lib/post-metrics.mjs';
import { readReels } from '../social/lib/reel-records.mjs';
import { isPrivateNote } from '../social/lib/platforms-youtube.mjs';
import { SETTLE_HOURS, measuredPieces } from '../social/lib/reel-results.mjs';
import { unreadNumbers } from '../social/lib/reel-unread.mjs';
import { loadStrategyParams } from '../social/lib/strategy-params.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOUR_MS = 3_600_000;
export const QUIET_HOURS = 48;
export const FAILURES = 3;
/** A failure this old with no newer try says nothing about today. */
const FAILURE_LIFE_HOURS = 14 * 24;
/** A piece that was given up stays "was due" this long. */
const GIVEN_UP_LIFE_HOURS = 7 * 24;
export const UNSEEN_POSTS = 5;
export const TOKEN_DAYS = 10;
/** growth-snapshot.yml reads the key's end every day. Three missed days are a fault. */
const TOKEN_READ_HOURS = 72;
/** The first run that can write the health file. A file that is missing is no fault until 72 hours after this. */
const FIRST_READ = Date.parse('2026-12-14T12:00:00Z');

const NAMES = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
export const TITLES = {
  quiet: 'Watchdog: no reel published for 2 days although reels were due',
  failing: (p) => `Watchdog: reels keep failing on ${NAMES[p]}`,
  unseen: (p) => `Watchdog: the last ${UNSEEN_POSTS} reels on ${NAMES[p]} reached nobody`,
  token: 'Watchdog: the Instagram and Facebook access key ends soon',
  tokenUnread: 'Watchdog: nobody knows when the Instagram and Facebook access key ends',
  unread: 'Watchdog: the numbers of our reels are not being read',
  mix: 'Watchdog: the file with the reel mix is damaged',
};
export const ALL_TITLES = [TITLES.quiet, TITLES.token, TITLES.tokenUnread, TITLES.unread, TITLES.mix, ...REEL_TARGETS.flatMap((p) => [TITLES.failing(p), TITLES.unseen(p)])];

const ms = (iso) => Date.parse(iso ?? '');
const newest = (list, at) => list.reduce((max, x) => Math.max(max, ms(x[at]) || 0), 0);
const day = (value) => new Date(value).toISOString().slice(0, 10);

/**
 * Since when silence can be a fault. The snapshot notes the moment it first saw
 * the switches on. If it has not seen that yet they were switched on after its
 * last run, so that run is the earliest possible moment. No snapshot at all: unknown, so now.
 */
function onSince(health, now) {
  return ms(health?.reelsOnSince) || ms(health?.checkedAt) || now;
}

function quiet({ published, troubles, waiting, health }, now, failing) {
  const start = Math.max(onSince(health, now), newest(published, 'postedAt'));
  // When each piece could have gone out, at the earliest: not before its time, the switch-on or the last reel.
  // A piece that is live anywhere is no silence; the poster itself reports an outlet it still misses.
  const live = new Set(published.map((p) => p.reelId));
  const open = [
    ...waiting.map((w) => ({ ...w, on: w.targets })),
    ...troubles.filter((t) => now - ms(t.at) <= GIVEN_UP_LIFE_HOURS * HOUR_MS).map((t) => ({ ...t, on: [t.platform] })),
  ].filter((p) => !live.has(p.reelId) && now - Math.max(ms(p.scheduledAt) || 0, ms(p.approvedAt) || 0, start) > QUIET_HOURS * HOUR_MS);
  // Explained by a platform that has its own alert: one problem, one alert.
  const due = open.filter((p) => p.on.some((name) => !failing.has(name)));
  if (!due.length) return null;
  const ids = [...new Set(due.map((p) => p.reelId))];
  return {
    title: TITLES.quiet,
    body: `No reel has gone out since ${day(start)}, although ${ids.length === 1 ? 'one was' : `${ids.length} were`} due: ${ids.slice(0, 5).join(', ')}.\n\nStart at the newest run of social-poster.yml: it says for every piece why it was not sent. This alert closes itself when a reel goes out, or when nothing is due any more.`,
  };
}

function failingOn(platform, { published, troubles }, now) {
  const lastGood = newest(published.filter((p) => p.platform === platform), 'postedAt');
  const bad = troubles.filter((t) => t.platform === platform && t.tries > 0 && ms(t.at) > lastGood && now - ms(t.at) <= FAILURE_LIFE_HOURS * HOUR_MS);
  const count = bad.reduce((n, t) => n + t.tries, 0);
  if (count < FAILURES) return null;
  const last = bad.reduce((a, b) => (ms(b.at) > ms(a.at) ? b : a));
  return {
    title: TITLES.failing(platform),
    body: `The last ${count} tries to publish a reel on ${NAMES[platform]} failed, and none has worked since${lastGood ? ` ${day(lastGood)}` : ' reels were switched on'}. The other platforms go on.\n\nNewest: ${last.reelId}, ${day(ms(last.at))}\n\n> ${last.reason.slice(0, 400).replace(/\s+/g, ' ')}\n\nDo not send a piece again by hand before looking at the account: it may be live. This alert closes itself when a reel goes out there, or after 14 days without a new try.`,
  };
}

/**
 * The number that shows whether anybody saw it, if the platform gave it at the last read. TikTok's
 * reach reads 0 until it is ready, so there only views can be a real 0. Elsewhere views stand in
 * where reach is not offered. A reach that is still to come is no 0.
 */
function audience(platform, n) {
  const given = (metric) => (n?.status?.[metric] === 'ok' ? n[metric] : null);
  if (platform === 'tiktok' || n?.status?.reach === 'not_offered') return given('views');
  return given('reach');
}

function unseenOn(platform, pieces, now) {
  const seen = pieces
    .map((p) => p.on[platform])
    .filter((o) => o && now - ms(o.postedAt) >= SETTLE_HOURS * HOUR_MS)
    .sort((a, b) => ms(b.postedAt) - ms(a.postedAt))
    .slice(0, UNSEEN_POSTS)
    .map((o) => audience(platform, o.numbers));
  if (seen.length < UNSEEN_POSTS || seen.some((n) => n !== 0)) return null;
  return {
    title: TITLES.unseen(platform),
    body: `${NAMES[platform]} reports 0 people reached for each of the last ${UNSEEN_POSTS} reels that are at least ${SETTLE_HOURS / 24} days old. These are numbers the platform gave us, not missing ones.\n\nLikely: the platform does not show the account to anyone. The owner can look at Account Status in the app. This alert closes itself when a reel reaches somebody.`,
  };
}

/** A key without an end has no dates and never alarms. A date in the past still does. */
function tokenEnding(health, now) {
  const dates = [ms(health?.metaToken?.endsAt), ms(health?.metaToken?.dataEndsAt)].filter((d) => d > 0);
  if (!dates.length) return null;
  const end = Math.min(...dates);
  if (end - now > TOKEN_DAYS * 24 * HOUR_MS) return null;
  return {
    title: TITLES.token,
    body: `The access key for Instagram and Facebook ${end <= now ? 'ended' : 'ends'} on ${day(end)}. After that no photo and no reel goes out there, and no numbers come in. A new key has to be made by the owner; the steps are in docs/social/pipeline.md.\n\nThis alert closes itself when the daily snapshot sees a key with a later end.`,
  };
}

/**
 * Without a fresh date `tokenEnding` would stay silent for ever. `readAt` is when Meta last
 * told us about the key. `checkedAt` is no proof: it moves on when Meta says nothing.
 */
function tokenUnread(health, now) {
  const read = ms(health?.metaToken?.readAt) || 0;
  if (now - Math.max(read, FIRST_READ) <= TOKEN_READ_HOURS * HOUR_MS) return null;
  return {
    title: TITLES.tokenUnread,
    body: `The end date of the access key for Instagram and Facebook ${read ? `was last read on ${day(read)}` : 'has never been read'}. It should be read every day. Until then nobody gets a warning before the key ends and posting stops there.\n\nAsk Claude Code to look at the newest run of growth-snapshot.yml, and whether its pull request was merged. This alert closes itself when the date is read again.`,
  };
}

function unread(state, now) {
  const found = unreadNumbers({ ...state, now });
  return found.length ? {
    title: TITLES.unread,
    body: `${found.map((line) => `- ${line}`).join('\n')}\n\nUntil this is solved the weekly summary and the mix miss these numbers. Look at the newest run of growth-snapshot.yml, and whether its pull request was merged; the names of the numbers are in docs/social/results.md. This alert closes itself when they come in again.`,
  } : null;
}

const damagedMix = {
  title: TITLES.mix,
  body: `${MIX_FILE} cannot be read. It is kept as it is, the planner uses the last good mix, and no new mix is decided.\n\nCompare it with ${MIX_COPY} and the git history, then repair it or copy the last good one over it. This alert closes itself after that.`,
};

/** Pure. The problems that hold now, at most one per title. */
export function findProblems({ reels, records, health, mixDamaged = false, env, params, now }) {
  const at = now.getTime();
  const problems = [tokenEnding(health, at), tokenUnread(health, at)];
  if (reelsRun(env, params)) {
    const state = { ...reels, records, health };
    const failing = new Map(REEL_TARGETS.map((p) => [p, failingOn(p, state, at)]).filter(([, problem]) => problem));
    // A YouTube upload Google locked to private (unaudited API project) reads 0 views for everybody: no verdict on reach.
    const pieces = measuredPieces(reels.published.filter((p) => !isPrivateNote(p.note)), records);
    problems.push(...failing.values(), ...REEL_TARGETS.map((p) => unseenOn(p, pieces, at)), quiet(state, at, failing), unread(state, at), mixDamaged ? damagedMix : null);
  }
  return problems.filter(Boolean);
}

function runUpsert(action, title, file, env) {
  return spawnSync('bash', [path.join(ROOT, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: ROOT, env, stdio: 'inherit' }).status ?? 1;
}

/**
 * Opens what holds and closes the rest. An unreadable folder throws before the
 * first alert is touched, so a broken check never closes a real one. The workflow
 * step then opens an alert about the check itself.
 */
export function main({ root = ROOT, env = process.env, now = new Date(), alerts = process.argv.includes('--alerts'), upsert = runUpsert, log = console.log } = {}) {
  const problems = findProblems({
    reels: readReels(root),
    records: readPostMetrics(path.join(root, 'social', 'metrics', 'posts')),
    health: readHealth(root),
    mixDamaged: readMix(root).damaged,
    env,
    params: loadStrategyParams(root),
    now,
  });
  for (const p of problems) log(`social-engine: ${p.title}`);
  if (!problems.length) log('social-engine: no problem found.');
  if (!alerts) return 0;
  const dir = mkdtempSync(path.join(tmpdir(), 'social-engine-'));
  try {
    const file = path.join(dir, 'body.md');
    let failed = 0;
    for (const title of ALL_TITLES) {
      const problem = problems.find((p) => p.title === title);
      writeFileSync(file, `${problem?.body ?? `This no longer holds, checked ${now.toISOString()}.`}\n`);
      if (upsert(problem ? 'open' : 'close', title, file, env) !== 0) failed += 1;
    }
    return failed ? 1 : 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'check-social-engine' });
}
