#!/usr/bin/env node
// Quen posts the comments of the day (docs/social/group-comments.md, "Quen posts them"; decision
// 2026-12-21, amended twice). Quen is the owner's local agent session; it types them into Facebook.
// Started by a hidden task (../install-quen-task.ps1) after make.mjs. This program stays in charge
// for the whole run and hands Quen one small step at a time, never the day:
//   1. it refuses, and says so to the owner once a day, unless the Chrome profile kept for this
//      (./quen-chrome.mjs) is signed in to Facebook as a person and to nothing else
//   2. step 1 is the door: Quen must show it works in the Chrome this program opened, and say which
//      name it comments as. A name that is not the one in <groups>/quen.json is a warning; without
//      that file the run ends here and nothing is posted
//   3. then one step for each comment of earlier days to look at again (still up? answered?), and
//      one step per card: the exact words of one option, and a second look after a reload
//   4. before every card it reads SOCIAL_FREEZE, the ledger and the stop file <groups>/quen.stop
//      again, and it, not Quen, waits 4 to 8 minutes between two cards
// Every answer is a small JSON file that ./quen-result.mjs checks: a fixed shape, no free text, no
// address. One that code refuses, or that never comes for a card, ends the run with a warning in
// the ledger, like a stop Quen reports. The daily cap ramps from 3 (first week) to 6 to the full 15.
// Nothing else ever posts. The log says numbers and codes. No text, name or address.
import { execFile } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { dataDir, readLedger } from '../ledger.mjs';
import { stopReasons } from '../limits.mjs';
import { OFF, switchReasons } from '../switches.mjs';
import { discordHook, readHook, readDay, writeDay } from './phone.mjs';
import { MAX_COMMENTS } from './pick.mjs';
import { realChrome } from './quen-chrome.mjs';
import { checksDue, closeDay, closeDead, dailyCap, DEAD_MS, expectedProfile, forget, quenDir, readState, tell, writeState } from './quen-days.mjs';
import { FACEBOOK_TROUBLE, optionId, readCheck, readDoor, readPost, TROUBLE_WHY } from './quen-result.mjs';
import { checkText, doorText, postText } from './quen-task.mjs';
import { commentsDir, writeWhole } from './store.mjs';

export { dailyCap, expectedProfile };

const BRIDGE = path.join(homedir(), '.agent-bridge', 'bin', 'agent-bridge.mjs');
/** agent-bridge exit codes that say nothing was delivered (usage, no session, unreachable, busy). Any other code, and a timeout, count as sent: never send twice. */
const NOT_DELIVERED = new Set([2, 3, 4, 5]);
/** How long agent-bridge waits for Quen to finish a step (its longest), and how long we then still wait for the answer file. */
const SEND_WAIT_S = 600;
const ANSWER_MS = 5 * 60_000;
const POLL_MS = 15_000;
/** Between two cards, waited here and not by Quen. */
const GAP_MS = [4 * 60_000, 8 * 60_000];
/** Any file here stops the run before the next card: `<groups>/quen.stop`. A person or an agent makes it, and takes it away again. */
export const stopFile = (groupsDir) => path.join(groupsDir, 'quen.stop');
/** The folder of this project on the owner's PC, where its Quen window is opened: ~/Documents/Claude/Projects/Swift2. Another project's Quen, like the watch business's, is never asked, nor a folder that only ends the same. */
export const OUR_FOLDER = path.join(homedir(), 'Documents', 'Claude', 'Projects', 'Swift2');
const folderOf = (text) => String(text ?? '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
/** The most looks at earlier comments in one run; the rest are asked the next day. */
const MAX_LOOKS = MAX_COMMENTS;
/** The longest a run can last: the door, every look and every card each taking all the time agent-bridge waits, the longest wait between cards, and one answer that never comes. The task's time limit must be above it (../install-quen-task.ps1; a test holds the two together). */
export const worstRunMs = (cards = MAX_COMMENTS, looks = MAX_LOOKS) => (1 + looks + cards) * (SEND_WAIT_S + 60) * 1000 + (cards - 1) * GAP_MS[1] + ANSWER_MS;

/** Said to the owner when a day is refused before anything was posted. No name, no address. */
const REFUSALS = {
  'no-profile': 'the Chrome profile for Quen does not exist yet',
  'profile-open': 'the Chrome profile for Quen is open in another window that could not be closed',
  'profile-unreadable': 'the Chrome profile for Quen could not be read',
  'not-signed-in': 'the Chrome profile for Quen is not signed in to Facebook',
  'acting-as-page': 'the Chrome profile for Quen is acting as a Page, not as the personal profile',
  'other-sign-in': 'the Chrome profile for Quen is signed in to Google too; it must hold Facebook only',
  'extension-not-connected': 'the Qwen extension is not connected in the Chrome profile for Quen',
  'chrome-failed': 'Chrome did not start on the profile for Quen',
  'wrong-browser': 'Quen did not work in the Chrome profile kept for this',
  'wrong-account': 'the name Quen saw next to the comment box is not the expected personal profile; a warning is in the ledger',
  'door-trouble': 'Facebook showed a warning or a check; a warning is in the ledger',
  'door-failed': 'Quen did not answer the first step',
  'door-refused': 'the answer of Quen to the first step was refused by the check; a warning is in the ledger',
};

const run = (args, timeout) => new Promise((resolve) => {
  execFile(process.execPath, [BRIDGE, ...args], { windowsHide: true, timeout, maxBuffer: 1024 * 1024 }, (error, stdout) => resolve({ code: error ? (typeof error.code === 'number' ? error.code : null) : 0, out: String(stdout) }));
});

/** The real agent-bridge: the live Quen session of this project, and one line to it. What Quen replies is never read. */
export const realBridge = {
  find: async () => {
    const { out } = await run(['list'], 60_000);
    return ourSession(out);
  },
  // True when the line may have arrived, false only when it surely did not.
  send: async (id, line) => !NOT_DELIVERED.has((await run(['send', id, line, '--wait', String(SEND_WAIT_S)], (SEND_WAIT_S + 60) * 1000)).code),
};
/** From agent-bridge's list (id, pid, session, title, folder, kind): the id of the Quen session whose folder is exactly this project's, or null. */
export const ourSession = (list, folder = OUR_FOLDER) => list.split(/\r?\n/).map((row) => row.split('\t')).find((cols) => cols[5]?.trim() === 'quen' && folderOf(cols[4]) === folderOf(folder))?.[0] ?? null;

/**
 * One step: writes its file, sends Quen one line, waits for the answer file and has it checked.
 * Gives { answer }, or { fail } with 'not-delivered' (surely nothing happened), 'no-answer' or
 * 'bad-answer' (code refused it).
 */
async function ask({ dir, date, bridge, session, wait, save, log }, run, text, read) {
  const n = (run.step += 1);
  const base = path.join(quenDir(dir), `${date}-step-${n}`);
  rmSync(`${base}.json`, { force: true });
  writeWhole(`${base}.md`, text(n, `${base}.json`.replace(/\\/g, '/')));
  save();
  if (!(await bridge.send(session, `Read ${`${base}.md`.replace(/\\/g, '/')} and do it.`))) return { fail: 'not-delivered' };
  for (let waited = 0; !existsSync(`${base}.json`); waited += POLL_MS) {
    if (waited >= ANSWER_MS) return { fail: 'no-answer' };
    await wait(POLL_MS);
  }
  try { return { answer: read(readFileSync(`${base}.json`, 'utf8'), n) }; } catch (error) { log(`${date}: the answer to step ${n} was refused (${error.message})`); return { fail: 'bad-answer' }; }
}

/** One start. Everything that touches the world can be passed in. Gives one line for the log. */
export async function quenDay({ groupsDir = dataDir(), now = Date.now, bridge = realBridge, switches = switchReasons, chrome = realChrome, hook = null, log = () => {}, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), random = Math.random }) {
  const dir = commentsDir(groupsDir);
  const at = now();
  const today = localDate(new Date(at));
  const state = readState(dir);
  // Another start is in the middle of a day: it alone writes.
  if (Object.values(state.days).some((sent) => !sent.read && at - Date.parse(sent.beat ?? sent.at) < DEAD_MS)) return 'a run is still going';
  forget(dir, at);
  closeDead(dir, groupsDir, state, at, log);
  await tell(dir, state, hook, log);
  // "Off" is the switch for our own posts. A freeze, a switch nobody can read, a warning or the stop file stops this too.
  const stops = () => [...stopReasons(readLedger(groupsDir), now()), ...switches().filter((reason) => reason !== OFF), ...(existsSync(stopFile(groupsDir)) ? ['stop-file'] : [])];
  const stop = stops();
  if (stop.length) return `stopped (${stop.length})`;
  const expected = expectedProfile(groupsDir);
  // The profile name came after this morning's look at it: today may still run, with the cards that look set aside.
  const named = Boolean(state.days[today]?.setup && !state.days[today].refused && expected);
  if (state.days[today] && !named) return 'sent today already';
  const day = readDay(dir, today);
  if (!day) return 'no page today';
  if (named) for (const card of day.cards) if (card.quen === 'skipped') delete card.quen;
  const before = new Set(Object.values(state.days).flatMap(({ ids }) => ids));
  // Best of each group first (rank 0), then in page order; the ramp decides how many.
  const ranked = day.cards.map((card, index) => ({ card, index })).filter(({ card }) => !before.has(card.id) && !card.quen).sort((a, b) => (a.card.rank ?? 0) - (b.card.rank ?? 0) || a.index - b.index).map(({ card }) => card);
  // Without the profile name nothing is posted: one card is only looked at, and never counts as sent.
  const cards = expected ? ranked.slice(0, dailyCap(state, today)) : ranked.slice(0, 1);
  if (!cards.length) { for (const card of day.cards) if (!card.quen && !card.messages.length) card.quen = 'skipped'; writeDay(dir, day); return 'nothing new to post'; }
  const session = await bridge.find();
  if (!session) return 'no-quen-session: the next start tries again';

  /** Tells the owner once a day per reason. Before the door nothing is written down, so the next start tries again. */
  const refuse = async (code) => {
    if (state.refused?.date !== today || state.refused.code !== code) {
      try { await hook?.send(`Group comments did not run on ${today}: ${REFUSALS[code] ?? code}.`); state.refused = { date: today, code }; writeState(dir, state); } catch (error) { log(`the note to the owner failed (${error.message})`); }
    }
    return `refused (${code})`;
  };
  const closed = await chrome.refusal(groupsDir);
  if (closed) return refuse(closed);
  let browser;
  try { browser = await chrome.open(groupsDir); } catch (error) { return refuse(error.message in REFUSALS ? error.message : 'chrome-failed'); }
  try {
    const checked = expected ? checksDue(dir, state, today) : { checks: [], dates: [] };
    const going = { step: 0, inFlight: null, cards: {}, checks: {}, trouble: false, stop: null };
    const earlier = state.days[today];
    const sent = (state.days[today] = { at: new Date(at).toISOString(), ids: [], planned: expected ? cards.length : 0, named: Boolean(expected), setup: !expected, checks: checked.checks.map(({ id, groupId, date }) => ({ id, groupId, date })), run: going });
    for (const date of checked.dates) state.days[date].checked = today;
    const save = () => { sent.beat = new Date(now()).toISOString(); writeState(dir, state); };
    const step = { dir, date: today, bridge, session, wait, save, log };
    const common = { date: today, browser };

    const door = await ask(step, going, (n, file) => doorText({ ...common, n, file, link: cards[0].url, expected }), (text, n) => readDoor(text, { step: n, word: browser.word, expected }));
    if (door.fail === 'not-delivered') {
      if (earlier) state.days[today] = earlier; else delete state.days[today];
      for (const date of checked.dates) delete state.days[date].checked;
      writeState(dir, state);
      return 'not delivered: the next start tries again';
    }
    // What Facebook showed comes first: a warning or a check is a warning in the ledger, in whichever Chrome Quen saw it.
    const said = door.answer?.why;
    const shut = door.fail ? (door.fail === 'bad-answer' ? 'door-refused' : 'door-failed') : FACEBOOK_TROUBLE.includes(said) ? 'door-trouble' : !door.answer.door ? 'wrong-browser' : said === 'login' ? 'not-signed-in' : said === 'wrong-account' || door.answer.wrongAccount ? 'wrong-account' : said ? 'door-failed' : null;
    if (shut || !expected) {
      // The day is over before a card went out: every look of today is asked again tomorrow, and the cards count as offered, not posted.
      going.checks = {};
      going.trouble = ['wrong-account', 'door-trouble', 'door-refused'].includes(shut);
      going.stop = shut;
      if (shut) sent.refused = shut;
      closeDay(dir, groupsDir, state, today, now(), log);
      if (!shut) log(`${today}: profile-name-reported: read it in the answer file of step 1 and put it in quen.json as expectedProfileName`);
      await tell(dir, state, hook, log);
      return shut ? refuse(shut) : 'no-expected-profile: Quen was only asked to report the profile name; nothing is posted until quen.json has expectedProfileName';
    }

    for (const check of checked.checks.slice(0, MAX_LOOKS)) {
      const got = await ask(step, going, (n, file) => checkText({ ...common, n, file, check }), (text, n) => readCheck(text, { step: n, id: check.id }));
      // A look types nothing, so an answer that never comes only ends the run; one that code refuses is a warning.
      if (got.fail) { going.stop = got.fail; going.trouble = got.fail === 'bad-answer'; break; }
      going.checks[check.id] = got.answer;
    }

    const taken = new Set();
    for (const [index, card] of cards.entries()) {
      if (going.stop) break;
      if (index) { save(); await wait(GAP_MS[0] + random() * (GAP_MS[1] - GAP_MS[0])); }
      // Read again before every card: a freeze, a warning or the stop file ends the run here.
      const why = stops();
      if (why.length) { going.stop = why.includes('stop-file') ? 'stop-file' : 'frozen-or-warned'; break; }
      sent.ids.push(card.id);
      going.inFlight = card.id;
      card.quen = 'sent';
      writeDay(dir, day);
      const got = await ask(step, going, (n, file) => postText({ ...common, n, file, card, expected, stopFile: stopFile(groupsDir).replace(/\\/g, '/') }), (text, n) => readPost(text, { step: n, id: card.id, options: [optionId(card)], expected, taken }));
      going.inFlight = null;
      // Surely not delivered: this card never went out, and may go another day.
      if (got.fail === 'not-delivered') { sent.ids.pop(); delete card.quen; writeDay(dir, day); going.stop = 'session-gone'; break; }
      if (got.fail) { going.trouble = true; going.stop = got.fail; break; }
      going.cards[card.id] = got.answer;
      if (got.answer.comment) taken.add(got.answer.comment);
      // Whatever status came with it: another account, or anything Facebook shows that is not normal, ends the run with a warning.
      if (got.answer.wrongAccount || TROUBLE_WHY.includes(got.answer.why)) { going.trouble = true; going.stop = got.answer.wrongAccount ? 'wrong-account' : got.answer.why; } else if (got.answer.status === 'stopped') { going.trouble = got.answer.why !== 'stop-file'; going.stop = got.answer.why; }
    }
    save();
    closeDay(dir, groupsDir, state, today, now(), log);
    await tell(dir, state, hook, log);
    return `${sent.posted} of ${cards.length} cards posted, ${sent.readBack} read back, ${Object.keys(going.checks).length} of ${checked.checks.length} looked at${sent.stop ? `, stopped (${sent.stop})` : ''}`;
  } finally { await browser.close(); }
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
