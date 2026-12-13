// Where a reel's files go. They are made under a hidden folder beside their
// final place and moved out together at the very end, so a file with a
// finished name is always a finished, checked file, from this run.
import { mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { VIDEO_ID_RE } from '../lib/video-item.mjs';

const VIDEO = ['.mp4', '-master.mp4', '.jpg'];
const PROOF = ['-proof.png'];

/** The name a reel's files carry: what was asked for, else the timeline's id. */
export function outputName(asked, id) {
  const name = asked ?? id;
  if (typeof name !== 'string' || !VIDEO_ID_RE.test(name))
    throw new Error(
      `${JSON.stringify(name)} cannot name a file: letters, digits, "-" and "_" only`,
    );
  return name;
}

/**
 * Clears what an earlier run left under `name` and opens a staging folder. `staged(suffix)` is where to write;
 * `publish()` moves all files out or none; `close()` removes the staging folder.
 */
export async function openOutput(outDir, name, { proof = false, move = rename } = {}) {
  const suffixes = proof ? PROOF : VIDEO;
  const final = (suffix) => path.join(outDir, name + suffix);
  await mkdir(outDir, { recursive: true });
  for (const suffix of suffixes) await rm(final(suffix), { force: true });
  const staging = await mkdtemp(path.join(outDir, `.${name}.unfinished-`));
  const staged = (suffix) => path.join(staging, name + suffix);
  return {
    staged,
    async publish() {
      const made = await readdir(staging);
      const missing = suffixes.filter((suffix) => !made.includes(name + suffix));
      if (missing.length)
        throw new Error(`not published: no ${missing.map((s) => name + s).join(', ')}`);
      const moved = [];
      try {
        for (const suffix of suffixes) {
          await move(staged(suffix), final(suffix));
          moved.push(suffix);
        }
      } catch (err) {
        for (const suffix of moved) await rm(final(suffix), { force: true });
        throw new Error(`not published: ${err.message}`, { cause: err });
      }
      return Object.fromEntries(suffixes.map((suffix) => [suffix, final(suffix)]));
    },
    close: () => rm(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }),
  };
}
