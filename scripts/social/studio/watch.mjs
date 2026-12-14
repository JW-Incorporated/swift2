// Watches a finished reel from the first frame to the last, as small grey
// pictures, for what a viewer would take for a fault: a blank stretch or a
// picture that stands still.
import { readFile } from 'node:fs/promises';

const SMALL = { width: 54, height: 96 };
const PIXELS = SMALL.width * SMALL.height;
/** Grey levels of spread under which a picture is one flat colour. */
const FLAT = 6;
/** Mean change in grey levels under which two frames are the same picture. */
const STILL = 0.15;
/** Seconds. A deliberate hold has to end inside these. */
export const LONGEST = Object.freeze({ blank: 0.3, still: 1.2 });

const spread = (frame) => {
  let sum = 0;
  for (const v of frame) sum += v;
  const mean = sum / PIXELS;
  let square = 0;
  for (const v of frame) square += (v - mean) ** 2;
  return Math.sqrt(square / PIXELS);
};
const change = (a, b) => {
  let sum = 0;
  for (let i = 0; i < PIXELS; i++) sum += Math.abs(a[i] - b[i]);
  return sum / PIXELS;
};

/**
 * Findings for raw grey frames of SMALL size, one after another. A `calm` reel moves too little to tell from one
 * frame to the next, so a frame of it is held against the one a second before; the limit is the same.
 */
export function watchFrames(gray, { fps, frames, calm = false }) {
  const apart = calm ? fps : 1;
  const count = Math.floor(gray.length / PIXELS);
  if (count !== frames) return [`the video has ${count} frames, the cut has ${frames}`];
  const frame = (i) => gray.subarray(i * PIXELS, (i + 1) * PIXELS);
  const found = [];
  const stretches = (what, limit, holds, extra) => {
    let from = null;
    for (let i = 0; i <= count; i++) {
      const on = i < count && holds(i);
      if (on) from ??= i;
      else if (from !== null) {
        const seconds = (i - from + extra) / fps;
        if (seconds > limit)
          found.push(
            `the picture is ${what} for ${seconds.toFixed(1)} s from ${(from / fps).toFixed(1)} s; ${limit} s at most`,
          );
        from = null;
      }
    }
  };
  stretches('blank', LONGEST.blank, (i) => spread(frame(i)) < FLAT, 0);
  stretches('still', LONGEST.still, (i) => i >= apart && change(frame(i), frame(i - apart)) < STILL, apart);
  return found;
}

/** Findings for a video file; `grayFile` is where its small grey copy goes. */
export async function watchVideo(tools, file, grayFile, size) {
  await tools.ffmpeg([
    '-threads',
    '4',
    '-i',
    file,
    '-vf',
    `scale=${SMALL.width}:${SMALL.height}:flags=area,format=gray`,
    '-f',
    'rawvideo',
    grayFile,
  ]);
  return watchFrames(await readFile(grayFile), size);
}
