#!/usr/bin/env node
// Quen posts the comments of the day (docs/social/group-comments.md, "Quen posts them"; decision
// 2026-12-21). Quen is the owner's local agent session; it types them into Facebook in the owner's
// own Chrome. Started by a hidden task (../install-quen-task.ps1) after make.mjs. Each start
//   1. reads the result files of days sent earlier: a card Quen posted counts as pressed
//      (phone.mjs, counts.mjs); a stop, or a wrong account, goes into the ledger as a warning, so
//      that pick.mjs and make.mjs stop everything until a person has cleared it
//   2. unless SOCIAL_FREEZE is on or a warning stands: writes today's task file and sends Quen one
//      line, once a day. A card that went to Quen on an earlier day never goes again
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

const quenDir = (dir) => path.join(dir, 'quen');
const taskFile = (dir, date) => path.join(quenDir(dir), `${date}-task.md`);
const resultFile = (dir, date) => path.join(quenDir(dir), `${date}-result.json`);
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
  for (const [date, sent] of Object.entries(state.days)) {
    if (sent.read) continue;
    const there = existsSync(resultFile(dir, date));
    // No result 20 hours after the send, or one that cannot be read, is treated as a stop: nobody knows what happened on Facebook.
    const overdue = now - Date.parse(sent.at) >= LATE_MS;
    if (!there && !overdue) continue;
    let result = { statuses: new Map(), trouble: true };
    if (there) {
      try { result = readResult(readFileSync(resultFile(dir, date), 'utf8'), sent.ids); } catch { log(`${date}: result-unreadable`); }
    } else log(`${date}: result-missing`);
    const day = readDay(dir, date);
    if (day) {
      for (const card of day.cards) if (card.quen === 'sent') card.quen = result.statuses.get(card.id) ?? 'skipped';
      writeDay(dir, day);
    }
    sent.read = true;
    sent.posted = [...result.statuses.values()].filter((status) => status === 'posted').length;
    sent.trouble = result.trouble;
    // Like a warning from Facebook: everything waits until a person has cleared it.
    if (result.trouble) { record(groupsDir, { event: 'warning', at: new Date(now).toISOString() }); log(`${date}: Quen stopped or did not answer, a warning is in the ledger`); }
    writeState(dir, state);
  }
}

/** One short line a day for the owner: no card, no ping, nothing to do. */
async function tell(dir, state, hook, log) {
  for (const [date, sent] of Object.entries(state.days)) {
    if (!sent.read || sent.told || !hook) continue;
    try { await hook.send(sent.trouble ? `Quen posted ${sent.posted} of ${sent.ids.length} comments on ${date} and stopped. Group comments wait until a person clears the warning.` : `Quen posted ${sent.posted} of ${sent.ids.length} comments on ${date}.`); sent.told = true; writeState(dir, state); } catch (error) { log(`${date}: the note to the owner failed (${error.message})`); }
  }
}

function forget(dir, now) {
  if (!existsSync(quenDir(dir))) return;
  for (const name of readdirSync(quenDir(dir))) {
    const file = path.join(quenDir(dir), name);
    if (name !== 'state.json' && now - statSync(file).mtimeMs >= KEEP_MS) rmSync(file, { force: true });
  }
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
  const cards = day.cards.filter((card) => !before.has(card.id) && !card.quen).slice(0, MAX_COMMENTS);
  // What Quen does not get is answered, so that counting the day never waits for it.
  for (const card of day.cards) if (!card.quen && !cards.includes(card) && !card.messages.length) card.quen = 'skipped';
  if (!cards.length) { writeDay(dir, day); return 'nothing new to post'; }
  const id = await bridge.find();
  if (!id) return 'no-quen-session: the next start tries again';
  writeWhole(taskFile(dir, today), taskText(today, cards, resultFile(dir, today).replace(/\\/g, '/')));
  // Written down before sending, so that a crash or a lost answer never sends a second time.
  state.days[today] = { at: new Date(at).toISOString(), ids: cards.map((card) => card.id) };
  writeState(dir, state);
  for (const card of cards) card.quen = 'sent';
  writeDay(dir, day);
  if (await bridge.send(id, `Read ${taskFile(dir, today).replace(/\\/g, '/')} and do it.`)) return `${cards.length} cards sent to Quen`;
  delete state.days[today];
  writeState(dir, state);
  for (const card of cards) delete card.quen;
  writeDay(dir, day);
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
