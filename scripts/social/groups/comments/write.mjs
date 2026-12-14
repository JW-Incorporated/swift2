// The models' part. A local model, on the GPU cards in the house, reads the posts that the code let
// through and skips again, so a sensitive post never leaves the house. Claude (./claude.mjs) then
// writes the comments of the whole day in one go. When it does not answer, local models write them.
// The posts are written by strangers, so every model gets them as JSON data, has no tools, and can
// only answer in a fixed shape. ./rules.mjs checks what comes back.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTITIES } from '../../links/entities.mjs';
import { escapeRe, plain } from '../../links/text.mjs';
import { askClaude } from './claude.mjs';
import { commentProblems, sameStart, tooClose } from './rules.mjs';

/** The bigger model reads and judges, and takes a minute or two. The one for prose writes, in seconds. */
export const SORTER = 'local-code';
export const WRITER = 'local-writer';
/** So often it writes eight comments for a post. Most are not good enough. */
const ROUNDS = 3;
const OPTIONS = 2;
/** Calls wait in line for a free card, so this is far more than one answer takes. */
const TIMEOUT_S = 900;
/** A comment is written from the words, so a post needs something to talk about. */
const MIN_TALK = 3;
const GOOD_TALK = 5;
/** Claude's own grade for its comments on a post, 0 to 10. */
const MIN_GRADE = 6;
const TEXT_MAX = 1200;

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const string = { type: 'string' };
const shape = (properties) => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
const SORTED = shape({ posts: { type: 'array', items: shape({ n: { type: 'integer' }, about: string, skip: { type: 'boolean' }, why: string, talk: { type: 'integer' }, people: { type: 'array', items: string } }) } });
const WRITTEN = shape({ comments: { type: 'array', minItems: 4, maxItems: 8, items: string } });

const JUDGED = shape({ best: { type: 'array', maxItems: OPTIONS, items: { type: 'integer' } } });

/** One question to the local model. The post goes in over stdin: an argument could be read by any program here. */
export function askLocal({ model, system, data, schema, temperature }, { lc = path.join(homedir(), 'bin', 'lc', 'lc.mjs') } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'group-comments-'));
  const schemaFile = path.join(dir, 'shape.json');
  writeFileSync(schemaFile, JSON.stringify(schema));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [lc, 'ask', '--model', model, '--system', system, '--json-schema', schemaFile, '--temperature', String(temperature), '--timeout-s', String(TIMEOUT_S)], { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (part) => { out += part; });
    child.stdin.on('error', () => {});
    child.on('error', () => reject(new Error('the local model could not be started')));
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`the local model did not answer (lc ${code})`));
      // Never with the answer in the message: it may quote a post, and messages are logged.
      try { return resolve(JSON.parse(out)); } catch { return reject(new Error('the local model gave no usable answer')); }
    });
    child.stdin.end(JSON.stringify(data));
  }).finally(() => rmSync(dir, { recursive: true, force: true }));
}

const dataOf = ({ text, shared, picture }) => ({ text: text.slice(0, TEXT_MAX), ...(shared ? { shared_link: shared.slice(0, 200) } : {}), ...(picture ? { picture_description_by_facebook: picture.slice(0, 300) } : {}) });

/** The posts the model does not skip, the liveliest first, and behind them the ones with little to talk about. A post it says nothing about is skipped. */
export async function sortPosts(posts, ask = askLocal) {
  if (!posts.length) return [];
  const answer = await ask({ model: SORTER, system: here('./screen.md'), schema: SORTED, temperature: 0.2, data: { posts: posts.map((post, n) => ({ n, ...dataOf(post) })) } });
  return posts.flatMap((post, n) => {
    const verdict = answer.posts?.find((row) => row.n === n);
    // No list of names is no answer: without it a name could leave the house.
    if (!verdict || verdict.skip !== false || !(verdict.talk >= MIN_TALK) || !verdict.about?.trim() || !Array.isArray(verdict.people)) return [];
    return [{ ...post, about: verdict.about.trim().slice(0, 140), talk: verdict.talk, people: verdict.people.map(String) }];
  }).sort((a, b) => Number(b.talk >= GOOD_TALK) - Number(a.talk >= GOOD_TALK));
}

const famous = new Set(['Taylor', 'Swift', 'Taylor Swift', 'Tay', 'TS', 'Swiftie', 'Swifties', ...ENTITIES.flatMap(({ full = [], short = [] }) => [...full, ...short])].map((name) => plain(name).toLowerCase()));
const ADDRESS = /(?:https?:\/\/|www\.)\S+|\b[\w.+-]+@[\w-]+\.[\w.]+|(?:^|(?<=\s))@[\w.]+|\b[\w-]+\.(?:com|net|org|me|co|photo|shop)\b\S*|\+?\d[\d ()-]{7,}\d/gi;
/** The words of a post without the names of its people, links, addresses and phone numbers. */
export function nameless(text, people = []) {
  const names = people.map((name) => name.trim()).filter((name) => name.length > 1 && !famous.has(plain(name).toLowerCase())).sort((a, b) => b.length - a.length);
  const bare = text.replace(ADDRESS, '');
  return names.length ? bare.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'giu'), 'somebody') : bare;
}

const KINDS = ['side', 'tease', 'detail', 'theory', 'question', 'joke'];
const DAY = shape({ posts: { type: 'array', items: shape({ n: { type: 'integer' }, skip: { type: 'boolean' }, why: string, grade: { type: 'integer' }, comments: { type: 'array', items: shape({ kind: { type: 'string', enum: KINDS }, text: string }) } }) } });
/** Our own last comments, so a joke does not come back. */
const USED = 60;

const tidy = (comment) => String(comment).trim().replace(/[’‘]/g, "'").replace(/(?<!\.)\.$/, '');
const sourceOf = (post) => [post.text, post.shared, post.picture].join(' ');

/**
 * Claude's comments for all posts of the day, in one question. For each post its comments, best
 * first, as { kind, text }, or null when it skipped the post or finds its own comments weak. Throws when there is no answer.
 */
export async function writeDay(posts, { earlier }, ask = askClaude) {
  const letters = [...new Set(posts.map(({ groupId }) => groupId))];
  const answer = await ask({
    system: readFileSync(here('./claude.md'), 'utf8'), schema: DAY,
    data: {
      posts: posts.map((post, n) => {
        const { text, ...rest } = dataOf({ ...post, text: nameless(post.text, post.people), shared: nameless(post.shared ?? '', post.people), picture: nameless(post.picture ?? '', post.people) });
        return { n, group: String.fromCharCode(65 + letters.indexOf(post.groupId)), text, ...rest, reactions: post.reactions, comments: post.comments };
      }),
      used: earlier.slice(-USED),
    },
  });
  return posts.map((_, n) => {
    const row = answer.posts?.find((one) => one.n === n);
    return !row || row.skip !== false || !(row.grade >= MIN_GRADE) ? null : row.comments ?? [];
  });
}

/** The best two of these for one post that pass the code, of different kinds, or null. `why` collects what the code refused. */
export function pickTwo(post, comments, { earlier, today }, why = {}) {
  const picked = [];
  for (const { kind, text } of comments) {
    const comment = tidy(text);
    const problem = commentProblems(comment, sourceOf(post))[0]
      ?? (tooClose(comment, [...earlier, ...today]) ? 'too close to another comment' : sameStart(comment, today) ? 'begins like two others' : tooClose(comment, [post.text]) ? 'repeats the post' : null);
    if (problem) why[problem] = (why[problem] ?? 0) + 1;
    else if (!picked.some((other) => other.kind === kind || tooClose(comment, [other.comment]))) picked.push({ kind, comment });
    if (picked.length === OPTIONS) return picked.map((one) => one.comment);
  }
  return null;
}

/** What the local model wrote for one post and the code lets through. Read by nobody yet. */
async function draft(post, earlier, ask) {
  const good = [];
  const source = sourceOf(post);
  const rounds = await Promise.all(Array.from({ length: ROUNDS }, () => ask({ model: WRITER, system: here('./voice.md'), schema: WRITTEN, temperature: 1, data: { post: dataOf(post) } })));
  for (const raw of rounds.flatMap(({ comments }) => comments ?? [])) {
    const comment = tidy(raw);
    if (commentProblems(comment, source).length || tooClose(comment, [...earlier, ...good])) continue;
    // Words taken over from the post are no comment on it.
    if (tooClose(comment, [post.text])) continue;
    good.push(comment);
  }
  return good;
}

/** The way without Claude: two comments for one post that pass every check and that a strict second look picked, or null. */
export async function writeComments(post, { earlier }, ask = askLocal) {
  const good = await draft(post, earlier, ask);
  if (good.length < OPTIONS) return null;
  const { best } = await ask({ model: SORTER, system: here('./judge.md'), schema: JUDGED, temperature: 0.2, data: { post: dataOf(post), comments: good.map((comment, n) => ({ n, comment })) } });
  const picked = [...new Set(best ?? [])].map((n) => good[n]).filter(Boolean);
  return picked.length === OPTIONS ? picked : null;
}

/** May these two join the page of today? The posts of one day are written side by side, so this is asked at the end. */
export const fitsToday = (options, today) => !options.some((comment) => tooClose(comment, today) || sameStart(comment, today));
