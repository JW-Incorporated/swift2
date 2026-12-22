#!/usr/bin/env node
// The Chrome that Quen comments in: a profile folder of its own, <groups>/chrome-quen, signed in to
// the owner's personal Facebook and to nothing else (decision 2026-12-21, second amendment). Never
// the owner's everyday Chrome, which holds mail, money and the watch business: a planted
// instruction that got through could reach none of that here. Code, not Quen, decides whether the
// profile may be used, before Quen hears of the day:
//   - the folder exists and no other Chrome has it open (one left open by an earlier run is closed)
//   - its cookies say Facebook is signed in (c_user), is not acting as a Page (i_user, the same
//     sign the export uses), and Google is not signed in. Names of cookies only, never a value.
// Then it starts plain Chrome there (no debugging port: Quen drives it through its own extension,
// which the owner loads once in this profile) with a "door" tab from a server on this PC only,
// whose title ends in a word made for this run, served once. Quen must give that word back
// (./quen-result.mjs): it can only see it in the tab list of this Chrome. `--open` shows the profile for the owner's one-time sign-in.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { chromeProfileInUse, launchPlainChrome } from '../../../knowledge/fb-export-launch.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { dataDir } from '../ledger.mjs';

export const profileDir = (groupsDir) => path.join(groupsDir, 'chrome-quen');
/** Where Quen's browser tools list the Chromes their extension runs in, one file each. */
const DISCOVERY = path.join(homedir(), '.qwen', 'browser-use', 'profiles');
const FACEBOOK = ['.facebook.com', 'facebook.com', 'www.facebook.com'];
/** Chrome counts time in microseconds from 1601. */
const chromeTime = (ms) => (BigInt(Math.round(ms)) + 11_644_473_600_000n) * 1000n;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; } };

/** The names of the sign-in cookies in a Chrome cookie file that have not run out. Read from a copy, which goes at once; never a value. */
export async function signInCookies(cookieFile, now = Date.now()) {
  const { DatabaseSync } = await import('node:sqlite');
  const folder = mkdtempSync(path.join(tmpdir(), 'quen-cookies-'));
  try {
    const copy = path.join(folder, 'copy');
    copyFileSync(cookieFile, copy);
    const db = new DatabaseSync(copy, { readOnly: true });
    try {
      const marks = FACEBOOK.map(() => '?').join(', ');
      const rows = db.prepare(`SELECT name FROM cookies WHERE (expires_utc = 0 OR expires_utc > ?) AND ((host_key IN (${marks}) AND name IN ('c_user', 'i_user')) OR (host_key = '.google.com' AND name = 'SID'))`).all(chromeTime(now), ...FACEBOOK);
      return [...new Set(rows.map(({ name }) => name))];
    } finally { db.close(); }
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

/** Why the cookies say no, as a code, or null. */
export const cookieRefusal = (names) => (!names.includes('c_user') ? 'not-signed-in' : names.includes('i_user') ? 'acting-as-page' : names.includes('SID') ? 'other-sign-in' : null);

/** Stops every Chrome that runs on this profile folder, and only those: exactly this folder must be in their command line. */
const CLOSE = String.raw`Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine -match ('--user-data-dir="?' + [regex]::Escape($env:QUEN_CHROME_PROFILE) + '("|\s|$)') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
export const closeLeftover = (dir) => new Promise((resolve) => {
  // Encoded, so that no quote of the script meets a shell.
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(CLOSE, 'utf16le').toString('base64')], { windowsHide: true, timeout: 30_000, env: { ...process.env, QUEN_CHROME_PROFILE: dir } }, () => resolve());
});

/** The id under which Quen's browser tools know the Chrome of this profile, or null while its extension is not connected: the instance id of a live entry is in the extension's own storage in this profile. */
export function browserIdOf(dir, { discovery = DISCOVERY, isAlive = alive } = {}) {
  const stores = path.join(dir, 'Default', 'Local Extension Settings');
  if (!existsSync(discovery) || !existsSync(stores)) return null;
  const files = readdirSync(stores).flatMap((extension) => readdirSync(path.join(stores, extension)).filter((name) => /\.(log|ldb)$/.test(name)).map((name) => path.join(stores, extension, name)));
  for (const name of readdirSync(discovery).filter((entry) => entry.endsWith('.json'))) {
    let entry;
    try { entry = JSON.parse(readFileSync(path.join(discovery, name), 'utf8')); } catch { continue; }
    if (typeof entry?.extensionInstanceId !== 'string' || !/^[\w-]{8,128}$/.test(entry.extensionInstanceId) || !isAlive(entry.pid)) continue;
    if (files.some((file) => { try { return readFileSync(file).includes(entry.extensionInstanceId); } catch { return false; } })) return `chrome:${entry.extensionInstanceId}`;
  }
  return null;
}

/**
 * A page on this PC only, whose title ends in the word of this run, for the first one who asks and
 * for nobody after: that first one is the Chrome we start on the profile, a moment later. Anyone who
 * opens the address afterwards, in whatever browser, gets the page without the word, so the word
 * can only be read in the tab that our Chrome opened. A reload of that tab loses it: then the day is
 * refused, which is the safe side.
 */
async function door(word) {
  let served = false;
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== '/door') { response.writeHead(404); response.end(); return; }
    const title = served ? 'Long Live door' : `Long Live door ${word}`;
    served = true;
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(`<!doctype html><title>${title}</title><p>This tab belongs to the Long Live group comments. It closes by itself.</p>`);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { url: `http://127.0.0.1:${server.address().port}/door`, close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve()); }) };
}

/** Everything of the real Chrome that ./quen.mjs uses; the tests pass their own. */
export const realChrome = {
  /** Why this profile may not be used today, as a code, or null. */
  async refusal(groupsDir, { inUse = chromeProfileInUse, close = closeLeftover, cookies = signInCookies, wait = sleep } = {}) {
    const dir = profileDir(groupsDir);
    const cookieFile = path.join(dir, 'Default', 'Network', 'Cookies');
    if (!existsSync(cookieFile)) return 'no-profile';
    if (inUse(dir)) {
      await close(dir);
      for (let waited = 0; inUse(dir); waited += 1000) { if (waited >= 15_000) return 'profile-open'; await wait(1000); }
    }
    try { return cookieRefusal(await cookies(cookieFile)); } catch { return 'profile-unreadable'; }
  },
  /** Starts Chrome on the profile with the door tab, and waits for Quen's extension in it. Throws a code. */
  async open(groupsDir, { launch = launchPlainChrome, idOf = browserIdOf, wait = sleep, waitMs = 60_000 } = {}) {
    const dir = profileDir(groupsDir);
    const word = randomBytes(6).toString('hex');
    const page = await door(word);
    let chrome = null;
    const close = async () => { await chrome?.close(); await page.close(); };
    try {
      chrome = await launch({ url: page.url, profileDir: dir });
      for (let waited = 0; ; waited += 2000) {
        const browserId = idOf(dir);
        if (browserId) return { browserId, word, url: page.url, close };
        if (waited >= waitMs) throw new Error('extension-not-connected');
        await wait(2000);
      }
    } catch (error) { await close(); throw error; }
  },
};

if (isMain(import.meta.url, process.argv[1])) {
  // The owner's one-time sign-in: a window on the profile, at Facebook's sign-in page and the extensions page.
  if (process.argv[2] !== '--open') { console.error('Only --open: shows the Quen Chrome profile for the one-time sign-in (docs/social/group-comments.md).'); process.exitCode = 1; } else {
    await launchPlainChrome({ url: 'https://www.facebook.com/', profileDir: profileDir(dataDir()) });
    console.log('The Quen Chrome profile is open. Sign in to Facebook there, load the Qwen extension, then close the window.');
  }
}
