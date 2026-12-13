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
const ANSWER_MS = 30_000;
const LOOK_EVERY_MS = 250;
const ASK_RE = /^[0-9a-f-]{36}\.ask$/;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The one read. Throws unless GitHub gives a clear value. */
export async function readFreeze({ token, repo }) {
  if (!token || !repo) throw new Error('the token or the repo name is missing');
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/variables/SOCIAL_FREEZE`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(READ_MS),
  });
  // A 404 can also mean "this token may not see it", so it is not read as "not frozen".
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
