// The page that is open right now: whose card it is, its address, and the process behind it. With
// the address anybody on this PC could answer for the person, so only this user may read the file.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import path from 'node:path';

export const openedPath = (home) => path.join(home, 'opened.json');

/** Windows ignores the mode of a file, so its own program sets who may read it. */
function onlyMine(file) {
  if (process.platform === 'win32') execFileSync('icacls.exe', [file, '/inheritance:r', '/grant:r', `${userInfo().username}:F`], { windowsHide: true, timeout: 30_000, stdio: 'ignore' });
}

export function noteOpened(home, { postId, url }, protect = onlyMine) {
  const file = openedPath(home);
  // Closed to others while it is still empty.
  writeFileSync(file, '', { mode: 0o600 });
  protect(file);
  writeFileSync(file, JSON.stringify({ postId, url, pid: process.pid }));
}

/** The address of the page of this card when it still answers, or null: the process may be gone, or its port be another program's. */
export async function livePage(home, postId) {
  try {
    const mark = JSON.parse(readFileSync(openedPath(home), 'utf8'));
    if (mark.postId !== postId || new URL(mark.url).hostname !== '127.0.0.1') return null;
    const answer = await fetch(`${mark.url}/alive`, { signal: globalThis.AbortSignal.timeout(3_000), redirect: 'error' });
    return answer.ok && (await answer.json()).card === postId ? mark.url : null;
  } catch {
    return null;
  }
}
