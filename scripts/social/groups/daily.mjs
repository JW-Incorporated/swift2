#!/usr/bin/env node
// Once a day, started by a hidden Windows task (./install-task.ps1): brings its own copy of the
// repo up to date, and when a card is due, opens the page for it. Nothing due: nothing happens.
// Needs no node_modules. Only ./checkout.mjs may be imported up here: everything else is loaded
// after the update, so old code never runs on new stories. The log is beside the copy.
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { updateCheckout } from './checkout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WAIT_MS = 5 * 60_000;
/** The New York hour after which no page opens any more: too little of the day is left. */
const LAST_HOUR = 22;

const hourInNewYork = (now) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(now)));

/** Windows' own answer to "may I show something now?": 1 to 4 mean locked, full screen, a game or a presentation. */
export function isBusy(ask = () => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  "Add-Type -Namespace L -Name N -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s);'; $s=0; [void][L.N]::SHQueryUserNotificationState([ref]$s); $s"],
{ encoding: 'utf8', timeout: 60_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })) {
  try { return ['1', '2', '3', '4'].includes(ask().trim()); } catch { return false; }
}

/** The address goes through Explorer, which opens the default browser outside this task. */
const openBrowser = (url) => spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** The day's work. Everything that touches the world can be passed in. Gives one line for the log. */
export async function daily({ env = process.env, now = Date.now, refresh, busy = isBusy, open = openBrowser, wait = () => sleep(WAIT_MS), world = {}, serve = {} }) {
  const [{ run, savedCard }, { addDays, dayOf }, ledger, { serveCard, stateOf }, { loadGroups }] = await Promise.all([import('./cli.mjs'), import('./days.mjs'), import('./ledger.mjs'), import('./page-server.mjs'), import('./registry.mjs')]);
  const dir = ledger.dataDir(env);
  const command = async (args) => {
    const lines = [];
    try {
      return { code: await run(args, { env, now: now(), log: (line) => lines.push(...String(line).split('\n')), ...world }), lines };
    } catch (error) {
      return { code: 1, lines: [`- ${error.message}`] };
    }
  };
  const offers = () => ledger.readLedger(dir).filter(({ event }) => event === 'offered');
  const noteSilence = async (before) => {
    const events = ledger.readLedger(dir);
    for (const offer of offers()) if (offer.day < before && ['open', 'pressing'].includes(stateOf(events, offer))) await command(['record', 'unanswered', '--card', offer.postId]);
  };

  const today = dayOf(now());
  await noteSilence(today);
  while (busy()) {
    await wait();
    if (dayOf(now()) !== today) return 'the day was over before the screen was free';
  }
  if (hourInNewYork(now()) >= LAST_HOUR) return 'too late for a card today';
  const offerToday = () => offers().find(({ day }) => day === today);
  if (!offerToday()) {
    const { code, lines } = await command(['card']);
    if (code !== 0) return `no card: ${lines.join(' ')}`;
  }
  const offer = offerToday();
  if (stateOf(ledger.readLedger(dir), offer) !== 'open') return 'the card of today has its answer';
  const { post } = savedCard(dir, offer);
  // Written before the browser opens, and 'wx' fails when it is there: never a second page for one card.
  try {
    writeFileSync(path.join(ledger.cardsDir(dir), `${today}.opened`), new Date(now()).toISOString(), { flag: 'wx' });
  } catch {
    return 'the page of today was opened before';
  }
  const { url, done } = await serveCard({ dir, post, groups: world.groups ?? loadGroups(dir), command, refresh, now, ...serve });
  open(url);
  const why = await done;
  await noteSilence(addDays(today, 1));
  return `the page was shown, and closed: ${why}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const log = (line) => appendFileSync(`${ROOT}.log`, `${new Date().toISOString()} ${line}\n`);
  try {
    log(updateCheckout(ROOT));
    log(await daily({ refresh: () => log(updateCheckout(ROOT)) }));
  } catch (error) {
    log(`nothing shown: ${error.message}`);
    process.exitCode = 1;
  }
}
