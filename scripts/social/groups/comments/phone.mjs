#!/usr/bin/env node
// The comments of the day on the owner's phone, and the counts of each day for the repo
// (docs/social/group-comments.md, "On the phone"). Started by a hidden task (../install-phone-task.ps1)
// some time after make.mjs. Each start
//   1. sends the cards of today not sent yet to a private Discord channel, through its webhook: per
//      post one message with the group and the link, then one message per comment, so that "Copy
//      Text" copies just the comment. The webhook address stays in <groups>/phone.env
//   2. reads the owner's ✅ (posted) and ❌ (skipped) on the cards of days two days old or more, and keeps the
//      counts of each such day (counts.mjs); a day whose marks cannot be read waits for the next start
//   3. sends the counts that are not on main yet, in one auto-merging pull request (counts.mjs)
// Nothing here writes on Facebook. The log says numbers and codes: no name, text or address.
//   phone.mjs           all three
//   phone.mjs --check   is there a webhook address? Writes and sends nothing
//   phone.mjs --probe   sends one test card; run again, it prints how many reactions it has
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { dataDir, readLedger } from '../ledger.mjs';
import { dayCounts, pushCounts } from './counts.mjs';
import { commentsDir, writeWhole } from './store.mjs';

const HOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
export const HOOK_KEY = 'GROUP_COMMENTS_WEBHOOK_URL';
/** Long enough for a PC that was off for some days; then a day is "no data". */
const KEEP_DAYS = 8;
/** Counts that never reached main are kept this long, then dropped. */
const LOST_DAYS = 30;
/** A ✅ often comes in the evening or the day after: a day is counted when it is this many days old. */
export const COUNT_AFTER_DAYS = 2;
const GAP_MS = 1200;
export const POSTED = '✅';
export const SKIPPED = '❌';

const phoneDir = (dir) => path.join(dir, 'phone');
const dayFile = (dir, date) => path.join(phoneDir(dir), `${date}.json`);
export const readDay = (dir, date) => (existsSync(dayFile(dir, date)) ? JSON.parse(readFileSync(dayFile(dir, date), 'utf8')) : null);
export const writeDay = (dir, day) => writeWhole(dayFile(dir, day.date), `${JSON.stringify(day, null, 1)}\n`);

/** From make.mjs, for every page it makes. A post that was there before keeps its messages. */
export function saveCards(dir, date, posts) {
  const before = readDay(dir, date) ?? { date, cards: [], counts: null, pushed: false };
  const known = new Map(before.cards.map((card) => [card.id, card]));
  const cards = posts.map(({ id, url, groupName, groupId, rank, options }) => known.get(id) ?? { id, url, groupName, groupId, rank, options, messages: [] });
  // A card that went out stays counted, even when a later page of the day no longer has it.
  const gone = before.cards.filter((card) => (card.messages.length || card.quen) && !cards.some(({ id }) => id === card.id));
  writeDay(dir, { ...before, cards: [...cards, ...gone] });
}

/** The address from <groups>/phone.env, or null. It is never logged. */
export function readHook(groupsDir) {
  const file = path.join(groupsDir, 'phone.env');
  if (!existsSync(file)) return null;
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((row) => row.startsWith(`${HOOK_KEY}=`));
  const url = line?.slice(HOOK_KEY.length + 1).trim();
  if (!url || !HOOK.test(url)) throw new Error(`${HOOK_KEY} in phone.env is not the address of a Discord webhook`);
  return url;
}

/** Sends and reads messages of one webhook. Errors name a status, never the address. */
export function discordHook(url, { fetchImpl = fetch, wait = (ms) => sleep(ms) } = {}) {
  const call = async (method, suffix, body) => {
    for (let tries = 0; tries < 4; tries += 1) {
      let response;
      try {
        response = await fetchImpl(`${url}${suffix}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      } catch { throw new Error('Discord could not be reached'); }
      if (response.status === 429) { await wait(Math.ceil(Number((await response.json().catch(() => ({}))).retry_after ?? 1) * 1000) + 100); continue; }
      if (!response.ok) throw new Error(`Discord answered ${response.status}`);
      return response.json();
    }
    throw new Error('Discord kept asking to slow down');
  };
  return {
    // No pings, and no preview of the Facebook post.
    send: async (content) => (await call('POST', '?wait=true', { content: content.slice(0, 2000), allowed_mentions: { parse: [] }, flags: 4 })).id,
    marks: async (id) => ((await call('GET', `/messages/${id}`)).reactions ?? []).filter(({ count }) => count > 0).map(({ emoji }) => emoji?.name),
    wait,
  };
}

export const header = (card, n, all) => `**${n} of ${all} · ${card.groupName}**\n<${card.url}>\nCopy a comment below, paste it under the post and press Post. Then react ${POSTED} here, or ${SKIPPED} to skip it.`;

/** The cards of the day that are not out yet. Saved after each card, so a stop halfway sends nothing twice. */
export async function sendDay(dir, date, hook) {
  const day = readDay(dir, date);
  if (!day) return 0;
  let sent = 0;
  for (const [index, card] of day.cards.entries()) {
    if (card.messages.length || card.quen) continue;
    const messages = [];
    for (const text of [header(card, index + 1, day.cards.length), ...card.options]) {
      if (messages.length || sent) await hook.wait(GAP_MS);
      messages.push(await hook.send(text));
    }
    card.messages = messages;
    writeDay(dir, day);
    sent += 1;
  }
  return sent;
}

const markOf = (names) => (names.includes(POSTED) ? 'posted' : names.includes(SKIPPED) ? 'skipped' : null);

/** What Quen reported for a card (quen.mjs), as a mark. 'sent' is not an answer yet. */
const quenMark = (status) => (status === 'posted' ? 'posted' : 'skipped');

/** The counts of a day that is over, or null while one of its cards has no answer. Then the texts go. */
export async function countDay(dir, date, { hook, events }) {
  const day = readDay(dir, date);
  if (!day || day.counts) return day?.counts ?? null;
  // A card Quen took is answered by its result file; any other card by the owner's mark on its message.
  if (day.cards.some((card) => card.quen === 'sent' || (!card.quen && !card.messages.length))) return null;
  if (day.cards.some((card) => !card.quen) && !hook) return null;
  const marks = [];
  for (const card of day.cards) marks.push(card.quen ? quenMark(card.quen) : markOf(await hook.marks(card.messages[0])));
  writeDay(dir, { date, cards: [], counts: dayCounts({ date, marks, events, value: day.value }), pushed: false });
  return readDay(dir, date).counts;
}

const daysOf = (dir) => (existsSync(phoneDir(dir)) ? readdirSync(phoneDir(dir)).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).map((name) => name.slice(0, 10)).sort() : []);

/** One start. Everything that touches the world can be passed in. Gives one line for the log. */
export async function phoneDay({ groupsDir = dataDir(), now = Date.now, hook, gh, log = () => {}, cards = true }) {
  const dir = commentsDir(groupsDir);
  const today = localDate(new Date(now()));
  const ripe = localDate(new Date(now() - COUNT_AFTER_DAYS * 86_400_000));
  const oldest = localDate(new Date(now() - KEEP_DAYS * 86_400_000));
  const lost = localDate(new Date(now() - LOST_DAYS * 86_400_000));
  for (const date of daysOf(dir)) {
    if (date >= oldest) continue;
    const day = readDay(dir, date);
    // Counts that are not on main yet stay until they land; only after LOST_DAYS are they given up.
    if (day?.counts && day.pushed !== true) {
      if (date >= lost) continue;
      log(`dropped ${date}: counts never landed`);
    }
    rmSync(dayFile(dir, date), { force: true });
  }
  const sent = hook && cards ? await sendDay(dir, today, hook) : 0;
  if (!hook && cards) log('no webhook in phone.env: the cards stay on the page only, and no day is counted');
  let events = null;
  const counted = [];
  for (const date of daysOf(dir).filter((date) => date <= ripe)) {
    try {
      events ??= readLedger(groupsDir);
      if (await countDay(dir, date, { hook, events })) counted.push(date);
    } catch (error) { log(`${date}: not counted yet (${error.message})`); }
  }
  const waiting = counted.map((date) => readDay(dir, date)).filter((day) => !day.pushed);
  let pr = null;
  if (waiting.length) {
    const pushed = await pushCounts(waiting.map(({ counts }) => counts), gh ? { gh } : {});
    for (const day of waiting) if (pushed.dates.includes(day.date)) writeDay(dir, { ...day, pushed: true });
    // Not done: the next start arms the same pull request again.
    if (!pushed.armed) log(`failed: auto-merge could not be set on ${pushed.pr}; the next start tries again`);
    pr = pushed.pr ? `${pushed.pr}${pushed.armed ? '' : ' (auto-merge could not be set)'}` : 'none needed';
  }
  return `${sent} cards sent, ${counted.length} days counted, ${waiting.length} sent to the repo${pr ? `: ${pr}` : ''}`;
}

/** --probe: the first start sends one test card, each later one reads it back. Says only how many reactions it has. */
export async function probe(dir, hook) {
  const file = path.join(phoneDir(dir), 'probe.json');
  if (!existsSync(file)) {
    const id = await hook.send('Test card from the PC, nothing to post. React to it with anything, then run --probe again.');
    writeWhole(file, `${JSON.stringify({ id })}\n`);
    return 'Sent a test card. React to it, then run --probe again.';
  }
  return `Reactions found: ${(await hook.marks(JSON.parse(readFileSync(file, 'utf8')).id)).length}`;
}

if (isMain(import.meta.url, process.argv[1])) {
  const home = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..');
  const log = (line) => { mkdirSync(home, { recursive: true }); appendFileSync(path.join(home, 'log.txt'), `${new Date().toISOString()} phone: ${line}\n`); };
  try {
    const url = readHook(dataDir());
    if (process.argv.includes('--check')) {
      console.log(url ? 'The webhook address is there.' : 'There is no webhook address in phone.env yet.');
      process.exit(0);
    }
    if (process.argv.includes('--probe')) {
      if (!url) throw new Error('There is no webhook address in phone.env yet.');
      console.log(await probe(commentsDir(dataDir()), discordHook(url)));
    } // Quen posts the comments now (quen.mjs): the owner gets no cards, only the counts go on.
    else log(await phoneDay({ hook: url && discordHook(url), log, cards: false }));
  } catch (error) {
    if (process.argv.includes('--check') || process.argv.includes('--probe')) console.error(error.message);
    else log(`failed: ${error.message}`);
    process.exitCode = 1;
  }
}
