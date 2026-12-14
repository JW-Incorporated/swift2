// What the comments page keeps on this PC, in <groups folder>/comments, and for how long:
//   posts/<group>.json   the posts of the last export, with their text. Gone after two days.
//   marks.json           the newest post number of each group per export: numbers and times, see ageFrom.
//   export.json          how the last export went, by group. No text.
//   offered.json         which posts he got, as fingerprints, and our own comments. No post text.
//   day.json             what happened today.
// Nothing here may go into the repo, the database, a log or an issue.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const KEEP_MS = 2 * 86_400_000;
/** Long enough that a pinned or old post never comes back, short enough to stay small. */
const OFFERED_DAYS = 120;

export const commentsDir = (groupsDir) => path.join(groupsDir, 'comments');
const postsDir = (dir) => path.join(dir, 'posts');
const postsFile = (dir, groupId) => path.join(postsDir(dir), `${groupId}.json`);

const readJson = (file, otherwise) => {
  if (!existsSync(file)) return otherwise;
  // Without the words of the parser: they quote the file, and messages are logged and shown.
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`the file ${path.basename(file)} is damaged, ask Claude to repair it`); }
};
/** Whole or not at all: a half-written list of offered posts would offer them again. */
export function writeWhole(file, text) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, text);
  renameSync(`${file}.tmp`, file);
}
const writeJson = (file, value) => writeWhole(file, `${JSON.stringify(value, null, 1)}\n`);

/** The group and the post in an address, whatever comes after it. */
export const POST_URL = /^https:\/\/www\.facebook\.com\/groups\/([\w.-]+)\/posts\/([\w.-]+)\/?$/;
export const fingerprint = (url) => {
  const [, group, post] = POST_URL.exec(url) ?? [];
  if (!post) throw new Error('not the address of a group post');
  return createHash('sha256').update(`${group}/${post}`).digest('hex');
};

export const savePosts = (dir, groupId, { collectedAt, posts, big }) => writeJson(postsFile(dir, groupId), { groupId, collectedAt, big, posts });
export const loadPosts = (dir, groupId) => readJson(postsFile(dir, groupId), null);

const MARK_DAYS = 6;
/** Damaged marks are no loss: the collector's files give new ones. */
const readMarks = (dir) => { try { return readJson(path.join(dir, 'marks.json'), {}) ?? {}; } catch { return {}; } };
export const loadMarks = (dir, groupId) => readMarks(dir)[groupId] ?? [];
export function addMark(dir, groupId, mark) {
  const all = readMarks(dir);
  const old = all[groupId] ?? [];
  // The last one always stays: after a week without the PC it is still good to count from.
  const kept = old.filter(({ at }, index) => index === old.length - 1 || Date.parse(mark.at) - Date.parse(at) < MARK_DAYS * 86_400_000);
  writeJson(path.join(dir, 'marks.json'), { ...all, [groupId]: [...kept, mark] });
}

/** Takes away every file with post text that is two days old, the finished page included. Broken files go too. */
export function forgetOldPosts(dir, now, page = null) {
  const old = (file) => now - statSync(file).mtimeMs >= KEEP_MS;
  const files = existsSync(postsDir(dir)) ? readdirSync(postsDir(dir)).map((name) => path.join(postsDir(dir), name)) : [];
  for (const file of [...files, ...(page && existsSync(page) ? [page] : [])]) if (old(file)) rmSync(file, { force: true });
}

export const noteExport = (dir, note) => writeJson(path.join(dir, 'export.json'), note);
export const lastExport = (dir) => readJson(path.join(dir, 'export.json'), null);
export const noteDay = (dir, note) => writeJson(path.join(dir, 'day.json'), note);
export const lastDay = (dir) => readJson(path.join(dir, 'day.json'), null);

export const loadOffered = (dir) => readJson(path.join(dir, 'offered.json'), []);
export function addOffered(dir, rows, now) {
  const kept = loadOffered(dir).filter(({ at }) => now - Date.parse(at) < OFFERED_DAYS * 86_400_000);
  writeJson(path.join(dir, 'offered.json'), [...kept, ...rows]);
}
