// What shape a photo is, read from the picture itself and kept on disk, and where to look in it,
// from the site's own records, so a face is never cut off by a guess.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { isRefusedImageUrl } from '../../../packages/shared/src/refused-outlets.ts';

const TIMEOUT_MS = 20_000;
const MAX_BYTES = 25_000_000;
/** Smaller than this fills a phone screen with blur, or is a host's stand-in. */
export const MIN_PHOTO = Object.freeze({ width: 400, height: 300 });

/** `{ width, height, ratio }` for picture bytes, the way up it is shown. */
export async function readLook(bytes) {
  const { width, height, orientation = 1 } = await sharp(bytes).metadata();
  const [w, h] = orientation >= 5 ? [height, width] : [width, height];
  return { width: w, height: h, ratio: Number((w / h).toFixed(3)) };
}

/** The site's own focal points, set by someone who looked: `url -> [x, y]` from 0 to 1. */
export function focusPoints(stories) {
  const points = new Map();
  for (const { images = [] } of stories)
    for (const { url, focalPoint } of images) {
      const [, x, y] = /^(\d+)% (\d+)%$/.exec(focalPoint ?? '') ?? [];
      if (x && !points.has(url)) points.set(url, [Number(x) / 100, Number(y) / 100]);
    }
  return points;
}

/** The look of one photo, or null when it cannot be had or is not fit to show. */
export async function photoLook(url, { cacheDir, fetchImpl = globalThis.fetch } = {}) {
  if (!url?.startsWith('https://') || isRefusedImageUrl(url)) return null;
  const file = cacheDir && path.join(cacheDir, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);
  const kept = file && (await readFile(file, 'utf8').then(JSON.parse, () => null));
  if (kept) return kept;
  try {
    const response = await fetchImpl(url, { signal: globalThis.AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'image/*' } });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) return null;
    const look = await readLook(bytes);
    if (look.width < MIN_PHOTO.width || look.height < MIN_PHOTO.height) return null;
    if (file) {
      await mkdir(cacheDir, { recursive: true });
      await writeFile(file, JSON.stringify(look));
    }
    return look;
  } catch {
    return null;
  }
}
