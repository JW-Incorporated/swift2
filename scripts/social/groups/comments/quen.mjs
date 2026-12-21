#!/usr/bin/env node
// Quen posts the comments of the day (docs/social/group-comments.md, "Quen posts them"; decision
// 2026-12-21). Quen is the owner's local agent session; it types them into Facebook in the owner's
// own Chrome. Started by a hidden task (../install-quen-task.ps1) after make.mjs. Each start
//   1. reads the result files of days sent earlier: a card Quen posted counts as pressed
//      (phone.mjs, counts.mjs); a stop, or a wrong account, goes into the ledger as a warning, so
//      that pick.mjs and make.mjs stop everything until a person has cleared it
//   2. unless SOCIAL_FREEZE is on or a warning stands: writes today's task file and sends Quen one
//      line, once a day. A card that went to Quen on an earlier day never goes again
// Safety (decision 2026-12-21, amended): the daily cap ramps up from 3 (first week) to 6 (second) to the
// full 15, best-ranked cards first; each task first asks Quen to look at the comments of the day
// before (a removed one is a ledger "removed", so its group is out); and the task names the exact
// personal profile from <groups>/quen.json, or, without it, only asks Quen to report the name it
// sees and posts nothing.
// Nothing else ever posts. No Quen session: a code in the log and the next start tries again.
// The log says numbers and codes. No text, name or address.
import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { dataDir, readLedger, record } from '../ledger.mjs';
import { stopReasons } from '../limits.mjs';
import { OFF, switchReasons } from '../switches.mjs';
import { discordHook, readHook, readDay, writeDay } from './phone.mjs';
import { MAX_COMMENTS } from './pick.mjs';
import { readResult, taskText } from './quen-task.mjs';
import { commentsDir, writeWhole } from './store.mjs';

const BRIDGE = path.join(homedir(), '.agent-bridge', 'bin', 'agent-bridge.mjs');
const KEEP_MS = 8 * 86_400_000;
/** A day sent this long ago with no result is a stop. */
const LATE_MS = 20 * 3_600_000;
/** agent-bridge exit codes that say nothing was delivered (usage, no session, unreachable, busy). Any other code, and a timeout, count as sent: never send twice. */
const NOT_DELIVERED = new Set([2, 3, 4, 5]);

/** The first week of Quen posting gets this many a day, the second week twice as many, then the full MAX_COMMENTS. */
const WEEK_CAP = 3;
/** Long enough to outlast a 72-hour stop after a warning; the day files are kept 8 days. */
const CHECK_DAYS = 8;
const DAY_MS = 86_400_000;

/** How many comments today may hold. Counted from the first day cards went to Quen. */
export function dailyCap(state, today) {
  const first = Object.entries(state.days).filter(([, sent]) => sent.ids.length).map(([date]) => date).sort()[0];
  const age = first ? Math.max(0, Math.round((Date.parse(today) - Date.parse(first)) / DAY_MS)) : 0;
  return age < 7 ? WEEK_CAP : age < 14 ? 2 * WEEK_CAP : MAX_COMMENTS;
}

/** The exact name of the owner's personal profile, from the local file <groups>/quen.json. Never in the repo, never logged. Null when missing. */
export function expectedProfile(groupsDir) {
  try {
    const name = JSON.parse(readFileSync(path.join(groupsDir, 'quen.json'), 'utf8'))?.expectedProfileName;
    return typeof name === 'string' && name.trim() ? name.trim() : null;
  } catch { return null; }
}

const quenDir = (dir) => path.join(dir, 'quen');
const taskFile = (dir, date) => path.join(quenDir(dir), `${date}-task.md`);
const resultFile = (dir, date) => path.join(quenDir(dir), `${date}-result.json`);
/** What Quen posted that day, to look at again: kept here because counting the day (phone.mjs, after two days) empties the day file. Goes after eight days, like the task file. */
const checksFile = (dir, date) => path.join(quenDir(dir), `${date}-checks.json`);
const statePath = (dir) => path.join(quenDir(dir), 'state.json');
const readState = (dir) => (existsSync(statePath(dir)) ? JSON.parse(readFileSync(statePath(dir), 'utf8')) : { days: {} });
const writeState = (dir, state) => writeWhole(statePath(dir), `${JSON.stringify(state, null, 1)}\n`);

const run = (args) => new Promise((resolve) => {
  execFile(process.execPath, [BRIDGE, ...args], { windowsHide: true, timeout: 150_000, maxBuffer: 1024 * 1024 }, (error, stdout) => resolve({ code: error ? (typeof error.code === 'number' ? error.code : null) : 0, out: String(stdout) }));
});

/** The real agent-bridge: a live Quen session, and one line to it. */
export const realBridge = {
  find: async () => {
    const { out } = await run(['list']);
    return out.split(/\r?\n/).map((row) => row.split('\t')).find((cols) => cols[5]?.trim() === 'quen')?.[0] ?? null;
  },
  // True when the line may have arrived, false only when it surely did not.
  send: async (id, line) => !NOT_DELIVERED.has((await run(['send', id, line])).code),
};

/** Reads the result of every day sent and not read yet. Gives how many cards Quen posted. */
function readResults(dir, groupsDir, state, now, log) {
  const expected = expectedProfile(groupsDir);
  for (const [date, sent] of Object.entries(state.days)) {
    if (sent.read) continue;
    const there = existsSync(resultFile(dir, date));
    // No result 20 hours after the send, or one that cannot be read, is treated as a stop: nobody knows what happened on Facebook.
    const overdue = now - Date.parse(sent.at) >= LATE_MS;
    if (!there && !overdue) continue;
    let result = { statuses: new Map(), trouble: true, removed: [], answered: [] };
    if (there) {
      try { result = readResult(readFileSync(resultFile(dir, date), 'utf8'), sent.ids, { expected: sent.setup ? null : expected, named: sent.named, checkIds: (sent.checks ?? []).map(({ id }) => id) }); } catch { log(`${date}: result-unreadable`); }
    } else log(`${date}: result-missing`);
    const day = readDay(dir, date);
    if (day) {
      for (const card of day.cards) if (card.quen === 'sent') card.quen = result.statuses.get(card.id) ?? 'skipped';
      writeDay(dir, day);
      const posted = day.cards.filter((card) => card.quen === 'posted').map((card) => ({ id: card.id, url: card.url, text: card.options[0], groupId: card.groupId ?? null }));
      if (posted.length) writeWhole(checksFile(dir, date), `${JSON.stringify(posted, null, 1)}\n`);
    }
    sent.read = true;
    sent.posted = [...result.statuses.values()].filter((status) => status === 'posted').length;
    sent.trouble = result.trouble;
    sent.removed = result.removed.length;
    // An answered check is never asked again (so a removal is recorded once); the day of one that got no answer is asked again the next day, for that one only (until it is too old).
    for (const check of sent.checks ?? []) {
      const from = state.days[check.date];
      if (!from) continue;
      if (result.answered.includes(check.id)) from.answered = [...new Set([...(from.answered ?? []), check.id])];
      else if (from.checked === date) delete from.checked;
    }
    // A comment of ours that is gone is a removal, as if the owner had reported it: the group is out until a person has looked. Without a group, it is a warning.
    for (const id of result.removed) {
      const { groupId } = (sent.checks ?? []).find((check) => check.id === id);
      record(groupsDir, groupId ? { event: 'removed', at: new Date(now).toISOString(), groupId } : { event: 'warning', at: new Date(now).toISOString() });
    }
    if (result.removed.length) log(`${date}: ${result.removed.length} earlier comments found removed`);
    if (sent.setup) log(`${date}: profile-name-reported: put it in quen.json as expectedProfileName`);
    // Like a warning from Facebook: everything waits until a person has cleared it.
    if (result.trouble) { record(groupsDir, { event: 'warning', at: new Date(now).toISOString() }); log(`${date}: Quen stopped or did not answer, a warning is in the ledger`); }
    writeState(dir, state);
  }
}

/** One short line a day for the owner: no card, no ping, nothing to do. */
async function tell(dir, state, hook, log) {
  for (const [date, sent] of Object.entries(state.days)) {
    if (!sent.read || sent.told || !hook) continue;
    try { await hook.send(sent.setup ? `Quen only looked at the profile name on ${date}; nothing was posted until quen.json names the profile.` : sent.trouble ? `Quen posted ${sent.posted} of ${sent.ids.length} comments on ${date} and stopped. Group comments wait until a person clears the warning.` : `Quen posted ${sent.posted} of ${sent.ids.length} comments on ${date}.${sent.removed ? ` ${sent.removed} earlier comments were found removed.` : ''}`); sent.told = true; writeState(dir, state); } catch (error) { log(`${date}: the note to the owner failed (${error.message})`); }
  }
}

function forget(dir, now) {
  if (!existsSync(quenDir(dir))) return;
  for (const name of readdirSync(quenDir(dir))) {
    const file = path.join(quenDir(dir), name);
    if (name !== 'state.json' && now - statSync(file).mtimeMs >= KEEP_MS) rmSync(file, { force: true });
  }
}

/** The comments Quen posted on the last days, to look at again, and the days they come from. A day older than CHECK_DAYS is let go. */
function checksDue(dir, state, today) {
  const checks = [];
  const dates = [];
  for (const [date, sent] of Object.entries(state.days).sort()) {
    if (!sent.read || sent.checked || !sent.posted || date >= today) continue;
    if (Date.parse(today) - Date.parse(date) > CHECK_DAYS * DAY_MS) { sent.checked = 'expired'; continue; }
    // A checks file that is gone leaves nothing to look at; that is not a check.
    if (!existsSync(checksFile(dir, date))) { sent.checked = 'gone'; continue; }
    const answered = new Set(sent.answered ?? []);
    let posted;
    try { posted = JSON.parse(readFileSync(checksFile(dir, date), 'utf8')).filter((card) => !answered.has(card.id)); } catch { sent.checked = 'gone'; continue; }
    if (!posted.length) { sent.checked = 'done'; continue; }
    for (const card of posted) checks.push({ ...card, date });
    dates.push(date);
  }
  return { checks, dates };
}

/** One start. Everything that touches the world can be passed in. Gives one line for the log. */
export async function quenDay({ groupsDir = dataDir(), now = Date.now, bridge = realBridge, switches = switchReasons, hook = null, log = () => {} }) {
  const dir = commentsDir(groupsDir);
  const at = now();
  const today = localDate(new Date(at));
  const state = readState(dir);
  forget(dir, at);
  readResults(dir, groupsDir, state, at, log);
  await tell(dir, state, hook, log);
  // "Off" is the switch for our own posts. A freeze, or a switch nobody can read, stops this too.
  const stop = [...stopReasons(readLedger(groupsDir), at), ...switches().filter((reason) => reason !== OFF)];
  if (stop.length) return `stopped (${stop.length})`;
  if (state.days[today]) return 'sent today already';
  const waiting = Object.entries(state.days).find(([, sent]) => !sent.read);
  if (waiting) return `waiting-for-result ${waiting[0]}`;
  const day = readDay(dir, today);
  if (!day) return 'no page today';
  const before = new Set(Object.values(state.days).flatMap(({ ids }) => ids));
  const expected = expectedProfile(groupsDir);
  // Best of each group first (rank 0), then in page order; the ramp decides how many.
  const ranked = day.cards.map((card, index) => ({ card, index })).filter(({ card }) => !before.has(card.id) && !card.quen).sort((a, b) => (a.card.rank ?? 0) - (b.card.rank ?? 0) || a.index - b.index).map(({ card }) => card);
  // Without the profile name nothing is posted: one card is only looked at, and never counts as sent.
  const cards = expected ? ranked.slice(0, dailyCap(state, today)) : ranked.slice(0, 1);
  // What Quen does not get is answered, so that counting the day never waits for it.
  for (const card of day.cards) if (!card.quen && (!expected || !cards.includes(card)) && !card.messages.length) card.quen = 'skipped';
  if (!cards.length) { writeDay(dir, day); return 'nothing new to post'; }
  const id = await bridge.find();
  if (!id) return 'no-quen-session: the next start tries again';
  const checked = expected ? checksDue(dir, state, today) : { checks: [], dates: [] };
  writeWhole(taskFile(dir, today), taskText(today, cards, resultFile(dir, today).replace(/\\/g, '/'), { expected, checks: checked.checks }));
  // Written down before sending, so that a crash or a lost answer never sends a second time.
  state.days[today] = expected ? { at: new Date(at).toISOString(), ids: cards.map((card) => card.id), named: true, checks: checked.checks.map(({ id, groupId, date }) => ({ id, groupId, date })) } : { at: new Date(at).toISOString(), ids: [], setup: true };
  for (const date of checked.dates) state.days[date].checked = today;
  writeState(dir, state);
  if (expected) { for (const card of cards) card.quen = 'sent'; writeDay(dir, day); }
  const line = `Read ${taskFile(dir, today).replace(/\\/g, '/')} and do it.`;
  if (await bridge.send(id, line)) {
    // The setup day's cards are all answered (skipped), so that its counts are made.
    if (!expected) writeDay(dir, day);
    return expected ? `${cards.length} cards sent to Quen, ${checked.checks.length} to check` : 'no-expected-profile: Quen was only asked to report the profile name; nothing is posted until quen.json has expectedProfileName';
  }
  delete state.days[today];
  for (const date of checked.dates) delete state.days[date].checked;
  writeState(dir, state);
  if (expected) { for (const card of cards) delete card.quen; writeDay(dir, day); }
  return 'not delivered: the next start tries again';
}

if (isMain(import.meta.url, process.argv[1])) {
  const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
  const log = (line) => { mkdirSync(home, { recursive: true }); appendFileSync(path.join(home, 'log.txt'), `${new Date().toISOString()} quen: ${line}\n`); };
  try {
    let hook = null;
    try { const url = readHook(dataDir()); hook = url && discordHook(url); } catch { log('phone.env could not be read: no note to the owner'); }
    log(await quenDay({ hook, log }));
  } catch (error) {
    log(`failed: ${error.message}`);
    process.exitCode = 1;
  }
}
