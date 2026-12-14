// SOCIAL_FREEZE, read from GitHub at this moment. A running step keeps the value
// it started with, and a reel can be minutes in the uploading when somebody sets
// the freeze.
//
// The only token here that may read a repo variable is a broad one (the job token
// gets a 403), so the poster never holds it. A separate process does
// (freeze-reader.mjs): the poster puts a question in a folder and gets back
// `false`, `true` or an error. That process takes no other input.
import { randomUUID } from 'node:crypto';
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isSocialFrozen } from './breaking.mjs';

const READ_MS = 20_000;
const PAGE_SIZE = 30; // the most GitHub gives for variables
const ANSWER_MS = 30_000;
const LOOK_EVERY_MS = 250;
const ASK_RE = /^[0-9a-f-]{36}\.ask$/;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * After a 404: was the variable deleted, or may this token not see it? Only a
 * complete list of the repo's variables without it proves the first. Else throws.
 */
async function proveDeleted(get) {
  const names = new Set();
  for (let page = 1; ; page += 1) {
    const res = await get(`?per_page=${PAGE_SIZE}&page=${page}`);
    if (!res.ok) throw new Error(`GitHub answered 404, and ${res.status} for the list of variables`);
    const { total_count: total, variables } = await res.json();
    if (!Number.isInteger(total) || !Array.isArray(variables)) throw new Error('GitHub answered 404, and gave no list of variables');
    for (const v of variables) names.add(String(v.name).toUpperCase());
    if (names.has('SOCIAL_FREEZE')) throw new Error('GitHub answered 404, but the variable is in the list');
    if (!variables.length) throw new Error('GitHub answered 404, and the list of variables is empty or incomplete');
    if (names.size >= total) return;
  }
}

/** The one read. Throws unless GitHub gives a clear value or the variable is proven gone. */
export async function readFreeze({ token, repo }) {
  if (!token || !repo) throw new Error('the token or the repo name is missing');
  const get = (rest) => fetch(`https://api.github.com/repos/${repo}/actions/variables${rest}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(READ_MS),
  });
  const res = await get('/SOCIAL_FREEZE');
  if (res.status === 404) {
    await proveDeleted(get);
    return false;
  }
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const { name, value } = await res.json();
  if (name !== 'SOCIAL_FREEZE' || typeof value !== 'string') throw new Error('GitHub gave no value');
  return isSocialFrozen({ SOCIAL_FREEZE: value });
}

/** The reader's side: answers the questions in `dir` until `stop()`. */
export async function answerFreezeQuestions({ dir, read, stop, sleep = pause }) {
  while (!stop()) {
    for (const ask of (await readdir(dir)).filter((f) => ASK_RE.test(f))) {
      const answer = await read().then((frozen) => ({ frozen }), (err) => ({ error: String(err.message ?? err).slice(0, 200) }));
      const file = path.join(dir, ask.replace(/ask$/, 'answer'));
      await writeFile(`${file}.part`, JSON.stringify(answer));
      await rename(`${file}.part`, file); // whole or not there
      await rm(path.join(dir, ask), { force: true });
    }
    await sleep(LOOK_EVERY_MS);
  }
}

/** The poster's side: `async () => boolean`. Throws when it cannot be known; the caller must then not post. */
export function liveFreeze(env = process.env, { answerMs = ANSWER_MS } = {}) {
  return async () => {
    if (isSocialFrozen(env)) return true;
    if (!env.FREEZE_READER_DIR) throw new Error('no freeze reader is running');
    const name = path.join(env.FREEZE_READER_DIR, randomUUID());
    await writeFile(`${name}.ask`, '');
    for (const until = Date.now() + answerMs; Date.now() < until; await pause(LOOK_EVERY_MS)) {
      const text = await readFile(`${name}.answer`, 'utf8').catch(() => null);
      if (text === null) continue;
      const { frozen, error } = JSON.parse(text);
      if (typeof frozen !== 'boolean') throw new Error(error ?? 'the freeze reader gave no value');
      return frozen;
    }
    throw new Error('the freeze reader did not answer');
  };
}
