#!/usr/bin/env node
// Makes "Facebook comments.html" once a day: popular posts of the groups, two comments to choose
// from under each. Started by a hidden Windows task (../install-task.ps1). It reads what the
// Facebook export of this morning left on this PC, and opens no Facebook page itself.
//
//   make.mjs              the page of today, when there is none yet; opens it once
//   make.mjs --check      can everything be loaded and the list of groups be read? Writes nothing
//   make.mjs --export-slugs   the groups the export has to open daily, for ../install-task.ps1
//   make.mjs --dry --out FILE [--from DIR]   the same from the posts in DIR, without noting or opening anything
//
// The log says numbers and codes. No name of a group, no text, no address. Needs no node_modules.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { FB_GROUPS_CHECKLIST } from '../../../knowledge/fb-groups-checklist.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { dayName } from '../days.mjs';
import { dataDir, readLedger } from '../ledger.mjs';
import { stopReasons } from '../limits.mjs';
import { loadGroups } from '../registry.mjs';
import { OFF, switchReasons } from '../switches.mjs';
import { pageHtml } from './page.mjs';
import { saveCards } from './phone.mjs';
import { choose, closedReason, MAX_COMMENTS, removedThere } from './pick.mjs';
import { addOffered, commentsDir, fingerprint, forgetOldPosts, lastDay, lastExport, loadOffered, loadPosts, noteDay, writeWhole } from './store.mjs';
import { fitsToday, pickTwo, sortPosts, writeComments, writeDay } from './write.mjs';

export const PAGE = path.join(homedir(), 'Documents', 'Long Live to review', 'Facebook comments.html');
/** Some posts more than needed go to the writer, because it and the checks throw some out. */
const SPARE = 5;
const WAIT_MS = 5 * 60_000;
/** The export of the morning normally is long done. After a late start of the PC it may still run. */
const WAIT_UNTIL_MS = 3 * 3_600_000;

/** Why the export gave nothing, for a person. The code stays in it for Claude. */
const PLAIN = [
  [/extension-never-connected/, 'the Chrome window of the collector opened, but its extension did not start'],
  [/chrome-profile-open/, 'the Chrome window of the collector was still open. Close it, and tomorrow works again'],
  [/login|checkpoint|captcha/, 'Facebook asks for a new sign-in in the Chrome window of the collector'],
  [/tab-hidden|stalled|wall-budget|tab-/, 'the groups did not load in time'],
  [/not-member/, 'Facebook says we are not a member'],
];
const plainReason = (code) => `${PLAIN.find(([pattern]) => pattern.test(code))?.[1] ?? 'the collector did not finish'} (${code})`;
const codeOf = ({ status, reason }) => (status === 'failed' && reason ? reason : status);

/** What the collector calls the groups that may get comments. */
export const exportSlugs = (groups, now, checklist = FB_GROUPS_CHECKLIST) => groups.filter((group) => !closedReason(group, now))
  .flatMap(({ url }) => checklist.filter(({ groupId }) => groupId === url.split('/').at(-1)).map(({ slug }) => slug));

const openOnScreen = (file) => spawn('explorer.exe', [file], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();

/** The first page was made by hand, so nothing noted its posts. They must not come back either. */
function rememberPage(dir, page, now) {
  if (!existsSync(page)) return;
  const known = new Set(loadOffered(dir).map(({ post }) => post));
  const shown = new Set([...readFileSync(page, 'utf8').matchAll(/https:\/\/www\.facebook\.com\/groups\/[\w.-]+\/posts\/[\w.-]+/g)].map(([url]) => fingerprint(url)));
  const unknown = [...shown].filter((post) => !known.has(post));
  if (unknown.length) addOffered(dir, unknown.map((post) => ({ at: new Date(now).toISOString(), post, comments: [] })), now);
}

/** The comments of one day. Returns the posts for the page, and notes on groups that gave none. */
async function collect({ groups, events, dir, now, ask, claude, log }) {
  const offered = loadOffered(dir);
  const had = new Set(offered.map(({ post }) => post));
  const earlier = offered.flatMap(({ comments }) => comments);
  const rows = new Map((lastExport(dir)?.results ?? []).map((row) => [row.groupId, row]));
  const open = groups.filter((group) => !closedReason(group, now) && !removedThere(group, groups, events));
  const posts = [];
  const notes = [];
  const broken = [];
  const chosen = [];
  for (const [index, group] of open.entries()) {
    const label = `group ${index + 1}`;
    const saved = loadPosts(dir, group.id);
    if (!saved || localDate(new Date(saved.collectedAt)) !== localDate(new Date(now))) {
      const row = rows.get(group.id);
      const why = row ? plainReason(codeOf(row)) : 'nothing was collected there today';
      notes.push(`${group.name}: ${why}.`);
      broken.push(why);
      log(`${label}: no posts of today (${row ? codeOf(row) : 'not collected'})`);
      continue;
    }
    const { want, skipped, posts: choice } = choose(saved.posts, { now, big: saved.big, isOffered: (url) => had.has(fingerprint(url)) });
    try {
      const sorted = await sortPosts(choice, ask);
      chosen.push({ group, label, want, posts: sorted.slice(0, want + SPARE).map((post) => ({ ...post, groupId: group.id })) });
      log(`${label}: ${saved.posts.length} posts, ${choice.length} to choose from, ${sorted.length} kept by the local model; skipped ${JSON.stringify(skipped)}`);
    } catch (error) {
      // A model that is down costs this group, not the day: it may be back for the next one.
      notes.push(`${group.name}: ${error.message}.`);
      broken.push(error.message);
      log(`${label}: ${error.message}`);
    }
  }

  const all = chosen.flatMap((one) => one.posts);
  let notice = null;
  let byClaude = null;
  if (all.length) {
    try {
      byClaude = await writeDay(all, { earlier }, claude);
    } catch (error) {
      log(`Claude: ${error.message}`);
      notice = `Claude did not write today: ${error.message}. These are from the model on this PC, which is weaker, so read them twice.`;
    }
  }
  const today = [];
  for (const { group, label, want, posts: candidates } of chosen) {
    const refused = {};
    let written = 0;
    let skips = 0;
    const local = byClaude ? null : await Promise.allSettled(candidates.map((post) => writeComments(post, { earlier }, ask)));
    for (const [index, post] of candidates.entries()) {
      if (written === want || posts.length === MAX_COMMENTS) break;
      const comments = byClaude?.[all.indexOf(post)];
      if (byClaude && !comments) skips += 1;
      const options = byClaude ? comments && pickTwo(post, comments, { earlier, today }, refused) : local[index].value;
      if (!options || !fitsToday(options, today)) continue;
      today.push(...options);
      posts.push({ ...post, id: fingerprint(post.url).slice(0, 16), groupName: group.name, rank: written, options });
      written += 1;
    }
    const failed = local?.length && local.every(({ status }) => status === 'rejected') ? local[0].reason.message : null;
    if (failed) broken.push(failed);
    if (!written) notes.push(`${group.name}: ${failed ?? 'nothing that was good enough today'}.`);
    log(`${label}: ${written} of ${want} on the page, ${candidates.length} sent to the writer, ${skips} skipped by it; comments refused ${JSON.stringify(refused)}`);
  }
  const why = !open.length ? 'No group may get comments right now: look at the list of groups.'
    : broken.length === open.length ? `Nothing could be made: ${[...new Set(broken)].join('; ')}.`
      : 'The groups were collected, but no post was good enough.';
  return { posts, notes, why, notice: posts.length ? notice : null };
}

/** One start. Everything that touches the world can be passed in. Gives one line for the log. */
export async function makeDay({ groupsDir = dataDir(), page = PAGE, now = Date.now, ask, claude, switches = switchReasons, open = openOnScreen, wait = () => sleep(WAIT_MS), log = () => {}, dry = false }) {
  const dir = commentsDir(groupsDir);
  const started = now();
  const today = localDate(new Date(started));
  // Neither may stop the day: then the page of yesterday would stay without a word.
  const attempt = (what, step) => { try { return step(); } catch (error) { log(`${what} did not work (${error.code ?? error.message})`); return null; } };
  if (!dry) {
    attempt('noting the posts of the last page', () => rememberPage(dir, page, started));
    attempt('deleting old posts', () => forgetOldPosts(dir, started, page));
  }
  const before = dry ? null : attempt('reading the last day', () => lastDay(dir));
  if (before?.day === today && before.posts > 0) return 'the page of today is there already';

  const show = ({ posts, why, notes, notice }) => {
    const at = new Date(now()).toISOString();
    writeWhole(page, pageHtml({ posts, why, notes, notice, now: now(), day: dayName(today), date: today }));
    if (dry) return;
    const rows = posts.map(({ url, groupId, options }) => ({ at, groupId, post: fingerprint(url), comments: options }));
    if (rows.length) addOffered(dir, rows, now());
    noteDay(dir, { day: today, posts: posts.length, at });
    attempt('keeping the cards for the phone', () => saveCards(dir, today, posts));
    // A day without comments is shown once, however often it is tried.
    if (posts.length || before?.day !== today) open(page);
  };

  try {
    const groups = loadGroups(groupsDir);
    const events = readLedger(groupsDir);
    // "Off" is the switch for our own posts. A freeze, or a switch nobody can read, stops comments too.
    const stop = [...stopReasons(events, started), ...(dry ? [] : switches().filter((reason) => reason !== OFF))];
    if (stop.length) {
      show({ posts: [], notes: [], why: `They are stopped: ${stop.join('; ')}.` });
      return `stopped (${stop.length})`;
    }
    const isToday = () => localDate(new Date(lastExport(dir)?.at ?? 0)) === today;
    while (!dry && !isToday() && now() - started < WAIT_UNTIL_MS) await wait();
    const note = lastExport(dir);
    if (!dry && (!isToday() || note.stopped)) {
      show({ posts: [], notes: [], why: note?.stopped && isToday() ? `The collector did not start: ${note.stopped}` : 'The collector has not run this morning. Maybe the PC was off.' });
      return 'no export of today';
    }
    const found = await collect({ groups, events, dir, now: now(), ask, claude, log });
    show(found);
    return `${found.posts.length} posts on the page`;
  } catch (error) {
    show({ posts: [], notes: [], why: `It did not work: ${error.message}.` });
    throw error;
  }
}

if (isMain(import.meta.url, process.argv[1])) {
  const after = (flag) => { const index = process.argv.indexOf(flag); return index < 0 ? null : process.argv[index + 1]; };
  const dry = process.argv.includes('--dry');
  // <home>/code is the clone this file runs from.
  const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
  const log = dry ? (line) => console.log(line) : (line) => { mkdirSync(home, { recursive: true }); appendFileSync(path.join(home, 'log.txt'), `${new Date().toISOString()} ${line}\n`); };
  if (process.argv.includes('--check')) {
    console.log(`${loadGroups(dataDir()).filter((group) => !closedReason(group, Date.now())).length} groups may get comments.`);
    process.exit(0);
  }
  if (process.argv.includes('--export-slugs')) {
    console.log(exportSlugs(loadGroups(dataDir()), Date.now()).join('\n'));
    process.exit(0);
  }
  if (dry && !after('--out')) throw new Error('--dry needs --out FILE');
  try {
    log(await makeDay({ dry, log, ...(dry ? { page: path.resolve(after('--out')) } : {}), ...(after('--from') ? { groupsDir: path.resolve(after('--from')) } : {}) }));
  } catch (error) {
    log(`failed: ${error.message}`);
    process.exitCode = 1;
  }
}
