// The last look at a finished video, before anyone is asked to approve it: is it whole, can it be
// heard, does it catch the eye at once, and does it show the stories it says it does. The studio
// has already refused unsettled stories, refused photos, unreadable words, a wrong page, broken
// pictures, and blank or frozen stretches.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { filmKey } from '../studio/render-reel.mjs';
import { REEL_SECONDS } from '../studio/schema.mjs';
import { probeFile } from '../lib/video-capture.mjs';

const run = promisify(execFile);
/** Loudness the platforms play back without turning it down, with room either side. */
const LOUD = Object.freeze({ least: -17, most: -11 });
/** Mean change between frames a fifth of a second apart, 0 to 255, over the first second. */
const LEAST_MOTION = 2.5;
/** A calm piece opens on a still title over a photo that only drifts: what moved from the start of that second to its end. */
const LEAST_CALM_MOTION = 0.2;
/** Words only an error page or a wall shows. */
const NOT_THE_SITE = /\b(?:404|page (?:could )?not (?:be )?found|application error|something went wrong|internal server error|checking your browser|access denied|too many requests)\b/i;

export async function loudnessOf(file) {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-threads', '4', '-i', file, '-map', '0:a', '-af', 'ebur128', '-f', 'null', '-'], { maxBuffer: 32e6 });
  return Number(/Integrated loudness:\s+I:\s+(-?[\d.]+|-inf) LUFS/.exec(stderr)?.[1] ?? Number.NaN);
}

const [W, H] = [54, 96];
/** The video as small grey pictures, five a second, for `seconds`. */
export async function smallFrames(file, seconds) {
  const { stdout } = await run('ffmpeg', ['-loglevel', 'error', '-threads', '4', '-t', String(seconds), '-i', file, '-vf', `fps=5,scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 64e6 });
  return Array.from({ length: Math.floor(stdout.length / (W * H)) }, (_, i) => stdout.subarray(i * W * H, (i + 1) * W * H));
}
export const motion = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

/** Findings about what the films showed: every story named was really on screen, and no error page was. */
export function filmFaults(reel, films) {
  const found = [];
  for (const [name, options] of Object.entries(reel.scenes)) {
    const looks = films[name]?.audit ?? [];
    if (!looks.length) found.push(`scene "${name}" left no record of what it showed`);
    // A story's own page is proved by its title (studio/page-check.mjs); it holds no cards to count.
    if (options.item && options.scene !== 'story-page' && !looks.some(({ items }) => items?.includes(options.item))) found.push(`scene "${name}" never showed ${options.item}`);
    const wall = looks.map(({ text }) => NOT_THE_SITE.exec(text)).find(Boolean);
    if (wall) found.push(`scene "${name}" shows an error page: "${wall[0]}"`);
  }
  return found;
}

/** `{ findings, video }`; `video` is what a queue item says about the file. */
export async function checkVideo({ reel, file, cacheDir }) {
  const bytes = await readFile(file);
  const probe = await probeFile(file);
  const findings = [];
  const picture = probe.streams.find((s) => s.codec_type === 'video');
  const seconds = Number(probe.format.duration);
  if (!(seconds >= REEL_SECONDS.min - 0.1 && seconds <= REEL_SECONDS.max)) findings.push(`it runs ${seconds} s`);
  const loud = await loudnessOf(file);
  if (!(loud >= LOUD.least && loud <= LOUD.most)) findings.push(`it plays at ${loud} LUFS, wanted ${LOUD.least} to ${LOUD.most}`);
  const frames = await smallFrames(file, 1.1);
  const moved = reel.calm ? motion(frames[0], frames.at(-1)) : frames.slice(1).reduce((sum, frame, i) => sum + motion(frames[i], frame), 0) / Math.max(1, frames.length - 1);
  const least = reel.calm ? LEAST_CALM_MOTION : LEAST_MOTION;
  if (!(moved >= least)) findings.push(`the first second hardly moves (${moved.toFixed(1)}, ${least} at least)`);
  const films = {};
  for (const [name, options] of Object.entries(reel.scenes)) films[name] = JSON.parse(await readFile(path.join(cacheDir, 'films', filmKey(options), 'scene.json'), 'utf8').catch(() => '{}'));
  findings.push(...filmFaults(reel, films));
  return { findings, video: { bytes: bytes.length, durationSec: Number(seconds.toFixed(3)), width: picture.width, height: picture.height }, loud, moved };
}
