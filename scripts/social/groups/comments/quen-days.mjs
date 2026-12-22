// What ./quen.mjs remembers between starts, in <groups>/comments/quen/state.json, and what the end
// of a day's run does with it: the cards get their answer (so the day can be counted), what was
// posted is kept for the look of the next days, removals and stops go into the ledger, and the
// owner gets one line. All of it comes from answers that ./quen-result.mjs has checked.
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { record } from '../ledger.mjs';
import { readDay, writeDay } from './phone.mjs';
import { MAX_COMMENTS } from './pick.mjs';
import { writeWhole } from './store.mjs';

const KEEP_MS = 8 * 86_400_000;
/** The first week of Quen posting gets this many a day, the second week twice as many, then the full MAX_COMMENTS. */
const WEEK_CAP = 3;
/** Long enough to outlast a 72-hour stop after a warning; the day files are kept 8 days. */
const CHECK_DAYS = 8;
const DAY_MS = 86_400_000;
/** A run writes its state before every step and every wait, and neither lasts this long: an open day this quiet has died. */
export const DEAD_MS = 30 * 60_000;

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

export const quenDir = (dir) => path.join(dir, 'quen');
/** What Quen posted that day, to look at again: kept here because counting the day (phone.mjs, after two days) empties the day file. Goes after eight days, like the step files. */
const checksFile = (dir, date) => path.join(quenDir(dir), `${date}-checks.json`);
const statePath = (dir) => path.join(quenDir(dir), 'state.json');
export const readState = (dir) => (existsSync(statePath(dir)) ? JSON.parse(readFileSync(statePath(dir), 'utf8')) : { days: {} });
export const writeState = (dir, state) => writeWhole(statePath(dir), `${JSON.stringify(state, null, 1)}\n`);

export function forget(dir, now) {
  if (!existsSync(quenDir(dir))) return;
  for (const name of readdirSync(quenDir(dir))) {
    const file = path.join(quenDir(dir), name);
    if (name !== 'state.json' && now - statSync(file).mtimeMs >= KEEP_MS) rmSync(file, { force: true });
  }
}

/** The comments Quen posted on the last days, to look at again, and the days they come from. A day older than CHECK_DAYS is let go. */
export function checksDue(dir, state, today) {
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

/** Adds to what a day's comments were worth (./counts.mjs, VALUE_KEYS), as long as that day is not counted yet. */
function addValue(dir, date, more) {
  const day = readDay(dir, date);
  if (!day || day.counts) return;
  day.value = { ...day.value };
  for (const [key, n] of Object.entries(more)) day.value[key] = (day.value[key] ?? 0) + n;
  writeDay(dir, day);
}

/**
 * Ends a day's run, finished or died: `sent.run` holds every checked answer so far. A step that was
 * out when the run died, like a stop Quen reported or an answer code refused, is a warning in the
 * ledger: nobody knows what happened on Facebook, so everything waits until a person has cleared it.
 */
export function closeDay(dir, groupsDir, state, date, now, log) {
  const sent = state.days[date];
  const run = sent.run ?? { cards: {}, checks: {} };
  const at = new Date(now).toISOString();
  const trouble = Boolean(run.trouble || run.inFlight);
  const posted = sent.ids.filter((id) => run.cards[id]?.status === 'posted');
  const day = readDay(dir, date);
  if (day) {
    // Every card gets its answer, also the ones a stop kept from Quen, so that counting the day never waits.
    for (const card of day.cards) if (card.quen === 'sent' || (!card.quen && !card.messages.length)) card.quen = posted.includes(card.id) ? 'posted' : 'skipped';
    writeDay(dir, day);
    const kept = day.cards.filter((card) => posted.includes(card.id)).map((card) => ({ id: card.id, url: card.url, text: card.options[0], groupId: card.groupId ?? null, comment: run.cards[card.id].comment ?? null }));
    if (kept.length) writeWhole(checksFile(dir, date), `${JSON.stringify(kept, null, 1)}\n`);
  }
  sent.read = true;
  sent.posted = posted.length;
  sent.confirmed = posted.filter((id) => run.cards[id].confirmed).length;
  sent.trouble = trouble;
  sent.stop = run.stop ?? (run.inFlight ? 'died' : null);
  if (!sent.setup && !sent.refused) addValue(dir, date, { confirmed: sent.confirmed });
  // An answered look is never asked again (so a removal is recorded once); one without an answer is asked again at the next run, alone, until its day is too old.
  const removed = [];
  for (const check of sent.checks ?? []) {
    const from = state.days[check.date];
    const got = run.checks[check.id];
    if (!from) continue;
    if (!got) { if (from.checked === date) delete from.checked; continue; }
    from.answered = [...new Set([...(from.answered ?? []), check.id])];
    if (got.status === 'removed') removed.push(check);
    if (got.status === 'still-up') addValue(dir, check.date, { stillUp: 1, reactions: got.reactions, replies: got.replies });
  }
  // A comment of ours that is gone is a removal, as if the owner had reported it: the group is out until a person has looked. Without a group, it is a warning.
  for (const { groupId } of removed) record(groupsDir, groupId ? { event: 'removed', at, groupId } : { event: 'warning', at });
  sent.removed = removed.length;
  if (removed.length) log(`${date}: ${removed.length} earlier comments found removed`);
  if (trouble) { record(groupsDir, { event: 'warning', at }); log(`${date}: stopped (${sent.stop}), a warning is in the ledger`); }
  delete sent.run;
  writeState(dir, state);
}

/** Ends every earlier run that died: a PC that went off, a task that was stopped. */
export function closeDead(dir, groupsDir, state, now, log) {
  for (const [date, sent] of Object.entries(state.days)) if (!sent.read && now - Date.parse(sent.beat ?? sent.at) >= DEAD_MS) closeDay(dir, groupsDir, state, date, now, log);
}

const lineOf = (date, sent) => (sent.setup ? `Quen only looked at the profile name on ${date}; nothing was posted until quen.json names the profile.`
  : sent.trouble ? `Quen posted ${sent.posted} of ${sent.planned} comments on ${date} and stopped (${sent.stop}). Group comments wait until a person clears the warning.`
    : `Quen posted ${sent.posted} of ${sent.planned} comments on ${date}, ${sent.confirmed} read back on the page.${sent.stop ? ` It stopped early (${sent.stop}).` : ''}${sent.removed ? ` ${sent.removed} earlier comments were found removed.` : ''}`);

/** One short line a day for the owner: no card, no ping, nothing to do. A refused day was told when it was refused. */
export async function tell(dir, state, hook, log) {
  for (const [date, sent] of Object.entries(state.days)) {
    if (!sent.read || sent.told || sent.refused || !hook) continue;
    try { await hook.send(lineOf(date, sent)); sent.told = true; writeState(dir, state); } catch (error) { log(`${date}: the note to the owner failed (${error.message})`); }
  }
}
