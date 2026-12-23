// One writer at a time. The lock is a file beside the data folder that holds the process id of
// its owner. A lock whose owner has died is taken over, so a crash never blocks the next day.
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const WAIT_MS = 10_000;
/** A lock without a process id is one that is being written, or a crash in that moment. */
const EMPTY_MS = 5_000;
/** Windows answers EPERM or EBUSY while a deleted file is on its way out. */
const BUSY = new Set(['EEXIST', 'EPERM', 'EBUSY', 'EACCES']);

export const lockPath = (dir) => `${path.resolve(dir)}.lock`;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// How long a lock has looked empty is measured on the monotonic clock, never against the file's
// mtime: a wall clock that is set wrong (or moved in tests) would make a lock that is still being
// written look abandoned, and two runs would then write at once.
const emptySince = new Map();

function ownerIsGone(file) {
  try {
    const pid = Number(readFileSync(file, 'utf8'));
    if (!pid) {
      const key = `${file}@${statSync(file).mtimeMs}`;
      if (!emptySince.has(key)) emptySince.set(key, performance.now());
      return performance.now() - emptySince.get(key) > EMPTY_MS;
    }
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return error.code === 'ESRCH';
  }
}

/** Runs `work` while nobody else does. Throws when the lock stays taken. */
export function locked(dir, work, waitMs = WAIT_MS) {
  const file = lockPath(dir);
  mkdirSync(path.dirname(file), { recursive: true });
  const until = performance.now() + waitMs;
  for (;;) {
    try {
      writeFileSync(file, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (!BUSY.has(error.code)) throw error;
      if (performance.now() > until) throw new Error(`another run is still writing to the ledger (${file})`, { cause: error });
      if (ownerIsGone(file)) { try { unlinkSync(file); } catch { /* somebody else was faster */ } } else sleep(10 + Math.random() * 20);
    }
  }
  try {
    return work();
  } finally {
    unlinkSync(file);
  }
}
