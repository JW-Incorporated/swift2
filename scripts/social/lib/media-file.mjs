// Reads a queue item's media file for the signed media digest
// (lib/queue.mjs `mediaDigest`). One copy, so the stamper
// (stamp-tree-auto.mjs) and the poster (post-queue.mjs) can never digest the
// same file differently.
//
// Library photos and videos are Git LFS objects and no workflow materialises
// LFS (lfs-media.test.ts), so in CI the file on disk is the ~130-byte pointer,
// which names the real object's sha256: digesting the pointer binds the
// content. A checkout that does hold the real bytes of a video (up to 8MB) is
// hashed in chunks rather than read whole.
import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

export const CHUNK_HASH_OVER_BYTES = 1024 * 1024;

/**
 * `readMedia` for `mediaDigest`, rooted at `<root>/apps/web/public`: a Buffer
 * for a small file, `{ sha256 }` for a file over CHUNK_HASH_OVER_BYTES, null
 * when the file cannot be read or is not under apps/web/public/social. Both shapes digest identically.
 */
export function mediaReader(root, { chunkOverBytes = CHUNK_HASH_OVER_BYTES } = {}) {
  return (media) => {
    const folder = path.join(root, 'apps', 'web', 'public', 'social');
    const full = path.join(root, 'apps', 'web', 'public', media);
    const inside = (base, file) => file.startsWith(base + path.sep);
    // The path comes from the item, and this runs before anything else about it is checked.
    if (!inside(folder, full)) return null;
    try {
      if (!inside(realpathSync(folder), realpathSync(full))) return null; // a link out of the folder
      if (statSync(full).size <= chunkOverBytes) return readFileSync(full);
      const hash = createHash('sha256');
      const chunk = Buffer.allocUnsafe(1024 * 1024);
      const fd = openSync(full, 'r');
      try {
        for (let read = readSync(fd, chunk, 0, chunk.length, null); read > 0; read = readSync(fd, chunk, 0, chunk.length, null)) {
          hash.update(chunk.subarray(0, read));
        }
      } finally {
        closeSync(fd);
      }
      return { sha256: hash.digest('hex') };
    } catch {
      return null;
    }
  };
}
