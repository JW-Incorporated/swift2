#!/usr/bin/env node
// Started every day by a hidden Windows task, and with --asked by the shortcut "Long Live group
// post" (both from ./install-task.ps1). When a card is due it opens the page for it. Nothing due: a
// start by the task ends without a trace, the shortcut always shows something.
//
// This code stays as it was installed. Only the archive in the folder beside it is updated, and
// that is read without running it here (./seed-away.mjs). Needs no node_modules.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isMain } from '../../lib/is-main.mjs';
import { updateCheckout } from './checkout.mjs';
import { HAS_CARD, NO_PIECE, run, savedCard } from './cli.mjs';
import { addDays, dayOf } from './days.mjs';
import { openHealth } from './health.mjs';
import { dataDir, readLedger } from './ledger.mjs';
import { stopReasons } from './limits.mjs';
import { livePage, noteOpened } from './opened.mjs';
import { CLOSED, serveCard, stateOf } from './page-server.mjs';
import { loadGroups } from './registry.mjs';
import { storiesAway } from './seed-away.mjs';
import { FROZEN, OFF, UNREAD } from './switches.mjs';

const WAIT_MS = 5 * 60_000;
/** How often to look for the page of another start that was faster, five times a second. */
const LOOKS = 50;
/** The New York hour after which no card is made any more: too little of the day is left. */
const LAST_HOUR = 22;

const hourInNewYork = (now) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(now)));

/** Windows' own answer to "may I show something now?": 1 to 4 mean locked, full screen, a game or a presentation. */
export function isBusy(ask = () => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  "Add-Type -Namespace L -Name N -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s);'; $s=0; [void][L.N]::SHQueryUserNotificationState([ref]$s); $s"],
{ encoding: 'utf8', timeout: 60_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })) {
  try { return ['1', '2', '3', '4'].includes(ask().trim()); } catch { return false; }
}

/** The address goes through Explorer, which opens the default browser outside this task. */
const openBrowser = (log) => (url) => spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).on('error', (error) => log(`the browser did not open: ${error.message}`)).unref();

/**
 * One start. Everything that touches the world can be passed in. Gives one line for the log, and
 * throws when the tool did not work, after it has noted that and, if it is time, has said so.
 */
export async function daily({ home, asked = false, env = process.env, now = Date.now, log = () => {}, refresh = () => {}, busy = isBusy, open = openBrowser(log), wait = () => sleep(WAIT_MS), protect, world = {}, serve = {} }) {
  const dir = dataDir(env);
  const today = dayOf(now());
  const health = openHealth(home, now);
  /** Somebody asked, or there is something to say that nobody was told today. */
  const mustShow = asked || (health.notice !== null && !health.toldToday);

  const command = async (args) => {
    const lines = [];
    try {
      return { code: await run(args, { env, now: now(), log: (line) => lines.push(...String(line).split('\n')), ...world }), lines };
    } catch (error) {
      return { code: 1, lines: [`- ${error.message}`], broken: error };
    }
  };
  const offers = () => readLedger(dir).filter(({ event }) => event === 'offered');
  const offerToday = () => offers().find(({ day }) => day === today);
  /** A card whose page was never on a screen is free again. Any other silence counts as posted. */
  const noteSilence = async (before) => {
    const events = readLedger(dir);
    for (const offer of offers()) {
      if (offer.day >= before || !['open', 'pressing'].includes(stateOf(events, offer))) continue;
      const unseen = offer.page && !events.some(({ event, postId }) => postId === offer.postId && ['seen', 'pressing'].includes(event));
      await command(['record', unseen ? 'unseen' : 'unanswered', '--card', offer.postId]);
    }
  };
  const free = async () => {
    while (!asked && busy()) {
      await wait();
      if (dayOf(now()) !== today) return false;
    }
    return true;
  };
  const groupList = () => world.groups ?? loadGroups(dir);
  const show = async (what) => {
    const page = await serveCard({ dir, day: today, command, refresh, now, log, onSeen: () => { if (what.notice) health.seen(); if (what.none === 'dry') health.noTextOver(); }, ...what, ...serve });
    try {
      if (what.post) noteOpened(home, { postId: what.post.postId, url: page.url }, protect);
      if (what.none !== 'trouble') health.good();
      open(page.url);
    } catch (error) {
      page.close('it could not be opened');
      throw error;
    }
    return page.done;
  };

  /** Another start was faster with the card of today. Its page comes up in a moment, and it opens it. */
  const otherShows = async () => {
    for (let look = 0; look < LOOKS; look += 1) {
      const offer = offerToday();
      if (offer && await livePage(home, offer.postId)) return true;
      await sleep(200);
    }
    return false;
  };

  const work = async () => {
    const before = offerToday();
    const live = before && await livePage(home, before.postId);
    if (live && (asked || !CLOSED.has(stateOf(readLedger(dir), before)))) {
      open(live);
      return 'the page of today was opened again';
    }
    await refresh();
    await noteSilence(today);
    if (!await free()) return 'the day was over before the screen was free';

    const late = hourInNewYork(now()) >= LAST_HOUR;
    let none = late ? 'late' : null;
    let word = 'too late for a card today';
    if (!offerToday() && !late) {
      const { code, lines, broken } = await command(['card', '--page']);
      if (broken) throw broken;
      const unread = Object.values(UNREAD).find((reason) => lines.includes(`- ${reason}`));
      if (unread) throw new Error(unread);
      if (lines.some((line) => line.includes(HAS_CARD)) && await otherShows()) return 'another start shows the card of today';
      if (code === 0) health.noTextOver();
      else {
        word = `no card: ${lines.join(' ')}`;
        none = 'none';
        if ([FROZEN, OFF].some((reason) => lines.includes(`- ${reason}`))) none = 'off';
        else if (stopReasons(readLedger(dir), now()).length) none = 'stopped';
        else if (lines.includes(`- ${NO_PIECE}`) && health.noText()) none = 'dry';
      }
    }
    const offer = offerToday();
    if (offer && CLOSED.has(stateOf(readLedger(dir), offer))) word = 'the card of today has its answer';
    else if (offer && !late) word = null;
    if (word && !mustShow && none !== 'dry') {
      health.good();
      return word;
    }
    const why = await show({ groups: groupList(), notice: health.notice, ...(offer ? { post: savedCard(dir, offer).post } : { none }) });
    await noteSilence(addDays(today, 1));
    return `the page was shown${offer ? '' : ` without a card (${word})`}, and closed: ${why}`;
  };

  try {
    return await work();
  } catch (error) {
    log(`it did not work: ${error.message}`);
    health.failed(error.message);
    // The first failure is only noted, because the next start may work. The second one is shown.
    let groups = [];
    // The list itself may be what is broken. Then the page does without the names.
    try { groups = groupList(); } catch { /* noted above */ }
    if (mustShow && await free()) await show({ groups, none: 'trouble', notice: openHealth(home, now).notice });
    throw error;
  }
}

if (isMain(import.meta.url, process.argv[1])) {
  // <home>/code is the clone this file runs from, <home>/data the one that is updated.
  const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
  const data = path.join(home, 'data');
  const log = (line) => appendFileSync(path.join(home, 'log.txt'), `${new Date().toISOString()} ${line}\n`);
  const stories = () => storiesAway(path.join(data, 'supabase', 'seed'));
  try {
    if (process.argv.includes('--check')) {
      updateCheckout(data);
      process.stdout.write(`${(await stories()).size} stories can be read.\n`);
    } else log(await daily({ home, asked: process.argv.includes('--asked'), log, refresh: () => log(updateCheckout(data)), world: { stories } }));
  } catch (error) {
    log(`failed: ${error.message}`);
    if (process.argv.includes('--check')) process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
