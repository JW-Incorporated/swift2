// What was offered, posted, skipped, removed or warned about, one JSON line each. It stays on the
// PC of the person who posts and out of this public repo. Without a ledger that can be trusted no
// limit can be checked, so anything odd about it stops everything:
//   - each line carries the fingerprint of the line before it, so an edited line shows
//   - `ledger.head` holds the number of lines and the last fingerprint, so a cut-off file shows
//   - a mark outside the folder remembers that a ledger was started, so a lost folder shows
// This catches accidents and quick edits. It does not stop someone who rebuilds all three files.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { locked } from './lock.mjs';

export const EVENTS = ['started', 'offered', 'seen', 'pressing', 'posted', 'pending', 'skipped', 'unused', 'unanswered', 'unseen', 'removed', 'warning', 'cleared', 'resumed'];
const NEEDS_POST = new Set(['offered', 'seen', 'pressing', 'posted', 'pending', 'skipped', 'unused', 'unanswered', 'unseen']);
const NEEDS_GROUP = new Set(['offered', 'removed', 'resumed']);

export const dataDir = (env = process.env) => env.GROUP_POSTS_DIR || path.join(homedir(), '.longlive', 'groups');
export const ledgerPath = (dir) => path.join(dir, 'ledger.jsonl');
export const headPath = (dir) => path.join(dir, 'ledger.head');
export const cardsDir = (dir) => path.join(dir, 'cards');
/** Next to the folder, not in it. */
export const markPath = (dir) => `${path.resolve(dir)}.started`;

function checked(event) {
  const name = event?.event;
  if (!EVENTS.includes(name)) throw new Error(`unknown ledger event "${name}"`);
  if (Number.isNaN(Date.parse(event.at))) throw new Error('a ledger event needs a time');
  if (NEEDS_POST.has(name) && !event.postId) throw new Error(`"${name}" needs a card`);
  if (NEEDS_GROUP.has(name) && !event.groupId) throw new Error(`"${name}" needs a group`);
  if (name === 'offered' && !(event.day && event.pieceId)) throw new Error('"offered" needs a day and a piece');
  return event;
}

const fingerprint = (before, event) => createHash('sha256').update(`${before}\n${JSON.stringify(event)}`).digest('hex');
const START = 'start';

/** Every event, oldest first, and the last fingerprint. Throws at the first thing that is not right. */
function open(dir) {
  let last = START;
  const events = readFileSync(ledgerPath(dir), 'utf8').split('\n').filter(Boolean).map((line, index) => {
    try {
      const { print, ...event } = JSON.parse(line);
      checked(event);
      if (print !== fingerprint(last, event)) throw new Error('was changed by hand, or a line before it is gone');
      last = print;
      return event;
    } catch (error) {
      throw new Error(`ledger line ${index + 1}: ${error.message}`, { cause: error });
    }
  });
  if (events[0]?.event !== 'started') throw new Error('the ledger is empty or has lost its first line');
  const head = existsSync(headPath(dir)) ? readFileSync(headPath(dir), 'utf8').trim() : '';
  if (head !== `${events.length} ${last}`) throw new Error('the ledger is shorter or longer than it should be');
  return { events, last };
}

const ready = (dir) => { if (!existsSync(ledgerPath(dir))) throw new Error(`there is no ledger at ${ledgerPath(dir)}`); };

export function readLedger(dir) {
  ready(dir);
  return locked(dir, () => open(dir).events);
}

function append(dir, event, count, last) {
  const print = fingerprint(last, event);
  appendFileSync(ledgerPath(dir), `${JSON.stringify({ ...event, print })}\n`);
  writeFileSync(headPath(dir), `${count + 1} ${print}\n`);
  return print;
}

export function record(dir, event) {
  checked(event);
  ready(dir);
  locked(dir, () => {
    const { events, last } = open(dir);
    if (event.event === 'started') throw new Error('a ledger starts once');
    const before = events.filter(({ postId }) => postId && postId === event.postId).map((old) => old.event);
    if (NEEDS_POST.has(event.event) && event.event !== 'offered' && !before.includes('offered')) throw new Error(`no card was offered as ${event.postId}`);
    // Asked here, inside the lock: two presses at once must not both get a yes.
    const answered = before.filter((name) => !['offered', 'seen'].includes(name));
    if (event.event === 'pressing' && answered.length) throw new Error(`this card is already marked "${answered.at(-1)}"; never press twice`);
    if (event.event === 'seen' && before.includes('unseen')) throw new Error('this card was given back, because nobody had seen it');
    if (event.event === 'unseen' && before.length > 1) throw new Error(`this card is already marked "${before.at(-1)}", so somebody saw it`);
    append(dir, JSON.parse(JSON.stringify(event)), events.length, last);
  });
}

const tracesOf = (dir) => [ledgerPath(dir), headPath(dir), cardsDir(dir), markPath(dir)].filter((file) => existsSync(file));

/**
 * Starts the ledger. With traces of an earlier one it refuses, unless `again` is set: then the
 * old files are kept under another name, the cards that are still there are carried over, nothing
 * goes out for a week, and every group waits until a person has cleared it (./limits.mjs).
 */
export const startLedger = (dir, at, { again = false } = {}) => locked(dir, () => {
  const traces = tracesOf(dir);
  if (traces.length && !again) throw new Error(`there was a ledger here before (${traces.join(', ')}). Find it, or start again on purpose`);
  // Read before anything is moved: a card that cannot be read stops this, and nothing has changed.
  const offers = existsSync(cardsDir(dir)) ? readdirSync(cardsDir(dir)).filter((name) => name.endsWith('.json')).sort().map((name) => checked(JSON.parse(readFileSync(path.join(cardsDir(dir), name), 'utf8')).offered)) : [];
  mkdirSync(dir, { recursive: true });
  const old = `${at.replace(/[:.]/g, '-')}.old`;
  for (const file of [ledgerPath(dir), headPath(dir)]) if (existsSync(file)) renameSync(file, `${file}.${old}`);
  writeFileSync(markPath(dir), `A group-post ledger was started on ${at}. Do not delete this file.\n`);
  const events = [{ event: 'started', at, again: traces.length > 0 }, ...offers].map(checked);
  events.reduce((last, event, index) => append(dir, event, index, last), START);
});

/**
 * Every card that is or may be on Facebook, by day. A card without an answer counts as posted,
 * because an unclear one must never lead to a second post; "unanswered" changes nothing about that.
 * Three words give its place back: "skipped", when nobody was about to press Post, "unused", when
 * a person says that nothing went out after all, and "unseen", when its page was never on a screen.
 */
export function usedPosts(events) {
  const has = (postId, name) => events.some((event) => event.postId === postId && event.event === name);
  return events
    .filter(({ event }) => event === 'offered')
    .filter(({ postId }) => ['posted', 'pending'].some((name) => has(postId, name)) || !(has(postId, 'unused') || has(postId, 'unseen') || (has(postId, 'skipped') && !has(postId, 'pressing'))))
    .sort((a, b) => a.day.localeCompare(b.day));
}
