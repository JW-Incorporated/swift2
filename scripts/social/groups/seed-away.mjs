// Reads the archive without running its code in this process. The archive files are .mjs and change
// on main every day, so ./seed-child.mjs evaluates them in a node process that may read their
// folder and nothing else: no other file, no writing, no program, none of our environment, and a
// time limit. What comes back is JSON, and its shape is checked before anything uses it.
// Needs node 24: `--permission`, and .ts files without a build.
import { execFile } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { PHOTO_LOOKS } from '../links/photos.mjs';
import { loadArchive } from '../links/stories.mjs';

const CHILD = new URL('./seed-child.mjs', import.meta.url);

/** Runs `code` shut in with `folder` as argv[2], and gives what it prints. */
export const runAway = (code, folder, { timeoutMs = 60_000 } = {}) => new Promise((done, fail) => {
  // The code comes through stdin, so not even its own file has to be readable.
  const child = execFile(process.execPath, ['--permission', `--allow-fs-read=${folder}`, '--disallow-code-generation-from-strings', '--experimental-vm-modules', '--no-warnings', '--input-type=module', '-', folder],
    { cwd: folder, env: {}, timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024, windowsHide: true },
    (error, stdout, stderr) => (error ? fail(new Error(error.killed ? 'reading the stories took too long' : stderr.trim().split('\n').find((line) => /^\w*Error\b/.test(line)) ?? error.message)) : done(stdout)));
  child.stdin.on('error', () => {});
  child.stdin.end(code);
});

const isText = (value) => value == null || typeof value === 'string';
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isList = (value, of) => value == null || (Array.isArray(value) && value.every(of));
const link = (value) => isRecord(value) && Object.values(value).every((part) => typeof part !== 'object' || part === null) && isText(value.url);

function isStory(item) {
  const moment = item?.moment ?? {};
  return isRecord(item) && isRecord(moment) && typeof item.title === 'string' && ['id', 'slug', 'snippet', 'category', 'confidence', 'thumbnailUrl'].every((key) => isText(item[key])) &&
    isText(moment.context) && isText(moment.confidence) && isList(moment.photos, link) && isList(moment.sources, link) && isList(item.relatedIds, isText) && isList(item.threadIds, isText);
}

/** Why the data of one file cannot be used, or null. */
function wrong(name, data) {
  if (!isRecord(data)) return 'is no record';
  if (name.startsWith('content/')) return Array.isArray(data.items) && data.items.length && data.items.every(isStory) && isText(data.eraSlug) ? null : 'holds something that is no story';
  if (name.startsWith('videos/')) return isList(data.videos, isRecord) ? null : 'has no list of videos';
  return isRecord(data.aliases) && Object.values(data.aliases).every((to) => typeof to === 'string') && isRecord(data.gone) ? null : 'is no list of withdrawn stories';
}

/** The data of every archive file by its name, `content/<era>.mjs` and so on. Throws at the first doubt. */
export async function readSeedAway(seedRoot, limits) {
  const files = JSON.parse(await runAway(readFileSync(CHILD, 'utf8'), seedRoot, limits), (key, value) => {
    if (key === '__proto__') throw new Error('the stories hold a forbidden name');
    return value;
  });
  for (const [name, data] of Object.entries(files)) {
    const why = wrong(name, data);
    if (why) throw new Error(`the archive file ${name} ${why}`);
  }
  return files;
}

/** The same stories as `loadStories` in ./cli.mjs, by slug, for a folder whose code is not trusted. */
export async function storiesAway(folder, limits) {
  const seedRoot = realpathSync.native(folder);
  const files = await readSeedAway(seedRoot, limits);
  const read = async (file) => {
    const name = path.relative(seedRoot, file).split(path.sep).join('/');
    if (!Object.hasOwn(files, name)) throw new Error(`the archive file ${name} was not read`);
    return files[name];
  };
  return new Map((await loadArchive(seedRoot, PHOTO_LOOKS, read)).map((story) => [story.slug, story]));
}
