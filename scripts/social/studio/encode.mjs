// From drawn frames and a sound file to the finished video files, and the
// checks they pass before anyone sees them.
import { copyFile, readFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { VIDEO_BOUNDS } from '../lib/video-library.mjs';
import { POSTER_SIZE, mp4Layout, validatePoster, validateProbe } from '../lib/video-render.mjs';
import { FRAME } from './camera.mjs';
import { watchVideo } from './watch.mjs';

const MASTER_CRF = 17;
const SOUND_BITRATE = 192_000;
/** AAC's lead-in. With no edit list to hide it, it would hold the first picture 21 ms; that much sound makes way for it. */
const AAC_LEAD_IN = 1024;

/** Video bits a second that fill a file of `maxBytes` without passing it. */
export const fittingBitrate = (seconds, maxBytes = VIDEO_BOUNDS.maxBytes) =>
  Math.floor((maxBytes * 8 * 0.95) / seconds - SOUND_BITRATE);

/**
 * Writes `master` at full quality and `file` inside the upload cap: the same picture if that already
 * fits, otherwise two passes that spend the cap where the motion is.
 */
export async function encodeReel(tools, { frames, wav, master, file, seconds }) {
  const source = [
    '-framerate',
    String(FRAME.fps),
    '-i',
    path.join(frames, 'f-%05d.png'),
    '-i',
    wav,
  ];
  const picture = [
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '4',
    '-profile:v',
    'high',
    '-preset',
    'slow',
    '-bf',
    '0',
    '-g',
    String(FRAME.fps * 2),
    '-r',
    String(FRAME.fps),
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
  ];
  const finish = [
    '-af',
    `atrim=start_sample=${AAC_LEAD_IN}`,
    '-c:a',
    'aac',
    '-b:a',
    String(SOUND_BITRATE),
    '-ar',
    '48000',
    '-shortest',
    '-map_metadata',
    '-1',
    '-movflags',
    '+faststart',
    '-use_editlist',
    '0',
  ];
  await tools.ffmpeg([...source, ...picture, '-crf', String(MASTER_CRF), ...finish, master]);
  const masterBytes = (await stat(master)).size;
  if (masterBytes <= VIDEO_BOUNDS.maxBytes) await copyFile(master, file);
  else {
    const rate = ['-b:v', String(fittingBitrate(seconds)), '-passlogfile', `${wav}-pass`];
    await tools.ffmpeg([
      ...source,
      ...picture,
      ...rate,
      '-pass',
      '1',
      '-an',
      '-f',
      'null',
      os.devNull,
    ]);
    await tools.ffmpeg([...source, ...picture, ...rate, '-pass', '2', ...finish, file]);
  }
  return { bytes: (await stat(file)).size, masterBytes };
}

/** Writes the poster: one finished frame, cropped to the library's poster shape. */
export async function cutPoster(tools, { still, top = 180, file }) {
  await tools.ffmpeg([
    '-i',
    still,
    '-vf',
    `crop=${POSTER_SIZE.width}:${POSTER_SIZE.height}:0:${top}`,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    file,
  ]);
}

/** Findings for the three finished files, the video watched from end to end. */
export async function checkFiles(tools, { master, file, poster, frames, calm, workDir }) {
  const bytes = (await stat(file)).size;
  const { streams } = await tools.probe(poster);
  const found = [
    ...validateReel(await tools.probe(file), { bytes, layout: mp4Layout(await readFile(file)) }),
    ...validatePoster({ ...streams[0], bytes: (await stat(poster)).size }).map(
      (why) => `poster: ${why}`,
    ),
  ];
  for (const [name, video] of [
    ['', file],
    ['master: ', master],
  ])
    for (const why of await watchVideo(tools, video, path.join(workDir, 'watched.gray'), {
      fps: FRAME.fps,
      frames,
      calm,
    }))
      found.push(name + why);
  return found;
}

/** Findings for a finished reel: the video library's bounds for the picture, one stereo AAC track for the sound. */
export function validateReel(probe, { bytes, layout }) {
  const audio = probe.streams.filter((s) => s.codec_type === 'audio');
  const found = validateProbe(
    { ...probe, streams: probe.streams.filter((s) => s.codec_type !== 'audio') },
    { bytes, layout },
  );
  if (audio.length !== 1 || audio[0].codec_name !== 'aac' || Number(audio[0].channels) !== 2)
    found.push('a reel carries exactly one stereo AAC track');
  return found;
}
