// What Quen may answer, and nothing else (decision 2026-12-21, second amendment). Quen reads posts
// written by strangers, so its answer is data that code checks, never words that code trusts: one
// small JSON file per step (./quen.mjs), with a fixed set of keys, a fixed word for every choice, a
// name and numbers. Any other key, an address, a line break or a sentence refuses the whole answer
// (the functions throw a code), and a refused answer stops the day like a warning. Quen never
// gives the text of a comment: it names one of the options it was handed, by its exact id, and code
// knows the words. Nothing here is logged but the codes.
export const POST_STATUSES = ['posted', 'skipped', 'stopped'];
export const CHECK_STATUSES = ['still-up', 'removed', 'unknown'];
/** Why a card was not posted, or the door stayed shut: a word from this list, never a sentence. */
export const WHY = ['post-gone', 'comments-off', 'warning', 'too-fast', 'blocked', 'captcha', 'login', 'wrong-account', 'stop-file', 'other'];
/** What Facebook shows when it has had enough: these stop everything until a person has looked. */
export const FACEBOOK_TROUBLE = ['warning', 'too-fast', 'blocked', 'captcha'];
/** The only reasons to skip one card and go on to the next. */
export const SKIP_WHY = ['post-gone', 'comments-off'];
/** A reason from this list ends the run with a warning in the ledger, whatever status came with it. */
export const TROUBLE_WHY = [...FACEBOOK_TROUBLE, 'wrong-account', 'login'];
/** An account that is not the owner's personal one. */
const WRONG_ACCOUNT = /4\s*t\s*watches|watches|\bpage\b/i;
/** Nothing that could be an address, markup or a second line may be in a name. */
const NOT_A_NAME = /https?:|www\.|:\/\/|\.(com|net|org|io|me)\b|[\r\n<>{}`\\]/i;
const NAME_MAX = 80;
const COUNT_MAX = 1_000_000;
const COMMENT_ID = /^\d{5,25}$/;

const norm = (text) => String(text).trim().replace(/\s+/g, ' ');
export const same = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase();
/** The id of one pre-written comment of a card. Quen gets the first; the answer must name it. */
export const optionId = (card, index = 0) => `${card.id}.${index + 1}`;

const refuse = (code) => { throw new Error(code); };

/** The answer as an object with this step's number and no key outside `keys`. */
function shape(text, step, keys) {
  let data;
  try { data = JSON.parse(text); } catch { refuse('not-json'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) refuse('not-an-object');
  if (Object.keys(data).some((key) => !keys.includes(key))) refuse('unknown-key');
  if (data.step !== step) refuse('wrong-step');
  return data;
}
const nameOf = (value) => (typeof value !== 'string' || !value.trim() || value.length > NAME_MAX || NOT_A_NAME.test(value) ? refuse('not-a-name') : norm(value));
const wordOf = (value, list, code) => (list.includes(value) ? value : refuse(code));
const countOf = (value) => (!Number.isSafeInteger(value) || value < 0 || value > COUNT_MAX ? refuse('not-a-count') : value);
/** Is this name somebody else than the expected profile? Without an expected name, only a Page or the watch account is. */
const otherThan = (name, expected) => WRONG_ACCOUNT.test(name) || (Boolean(expected) && !same(name, expected));

/**
 * The first step: did Quen work in the Chrome we opened (it saw the word in the door tab's title),
 * and which name is next to the comment box. Gives { door, account, wrongAccount, why }.
 */
export function readDoor(text, { step, word, expected = null }) {
  const data = shape(text, step, ['step', 'door', 'account', 'why']);
  if (typeof data.door !== 'string' || data.door.length > NAME_MAX) refuse('no-door-word');
  const why = data.why === undefined ? null : wordOf(data.why, WHY, 'unknown-why');
  const account = data.account === undefined ? null : nameOf(data.account);
  if (!why && !account && data.door === word) refuse('no-account');
  return { door: data.door === word, account, wrongAccount: Boolean(account) && otherThan(account, expected), why };
}

/**
 * One comment. `options` are the option ids Quen was handed for this card, `taken` the comment
 * numbers already reported today. Gives { status, why, readBack, comment, wrongAccount }:
 * `readBack` only when Quen says it found the comment again after a reload, under the expected name
 * and with a comment number of its own. That is still Quen's word: code checks what it says, not the page.
 */
export function readPost(text, { step, id, options, expected, taken = new Set() }) {
  const data = shape(text, step, ['step', 'id', 'option', 'status', 'why', 'seen']);
  if (data.id !== id) refuse('wrong-id');
  const status = wordOf(data.status, POST_STATUSES, 'unknown-status');
  // A post names its option; an answer that is no post may leave it out, but never names another one.
  if (status === 'posted' ? !options.includes(data.option) : data.option !== undefined && !options.includes(data.option)) refuse('wrong-option');
  if (status === 'posted' && data.why !== undefined) refuse('why-on-a-post');
  const why = status === 'posted' ? null : wordOf(data.why, WHY, 'unknown-why');
  // A CAPTCHA, a block or another account is never "just skip this one".
  if (status === 'skipped' && !SKIP_WHY.includes(why)) refuse('not-a-reason-to-skip');
  let seen = null;
  if (data.seen !== undefined) {
    if (status !== 'posted' || !data.seen || typeof data.seen !== 'object' || Array.isArray(data.seen) || Object.keys(data.seen).some((key) => !['by', 'comment'].includes(key))) refuse('bad-seen');
    if (typeof data.seen.comment !== 'string' || !COMMENT_ID.test(data.seen.comment)) refuse('not-a-comment-number');
    seen = { by: nameOf(data.seen.by), comment: data.seen.comment };
  }
  const wrongAccount = Boolean(seen) && otherThan(seen.by, expected);
  const readBack = Boolean(seen) && !wrongAccount && !taken.has(seen.comment);
  return { status, why, readBack, comment: readBack ? seen.comment : null, wrongAccount };
}

/** One look at a comment of an earlier day. The two numbers only count for one that is still up. */
export function readCheck(text, { step, id }) {
  const data = shape(text, step, ['step', 'id', 'status', 'reactions', 'replies']);
  if (data.id !== id) refuse('wrong-id');
  const status = wordOf(data.status, CHECK_STATUSES, 'unknown-status');
  const up = status === 'still-up';
  if (!up && (data.reactions !== undefined || data.replies !== undefined)) refuse('numbers-on-a-missing-comment');
  return { status, reactions: up && data.reactions !== undefined ? countOf(data.reactions) : 0, replies: up && data.replies !== undefined ? countOf(data.replies) : 0 };
}
