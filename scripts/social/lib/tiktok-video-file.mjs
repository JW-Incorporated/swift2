// Checks a finished video before it is uploaded for TikTok, by reading the
// mp4's own header: no ffprobe, so it works on any runner and checks the very
// bytes that are then uploaded. Zernio's limits are wider (3 s to 10 min, 4 GB,
// files under 10 KB refused); ours are the ones the owner's plan uses.
import { readFile, stat } from 'node:fs/promises';
import { isLfsPointerBuffer } from './lfs-pointer.mjs';

export const TIKTOK_VIDEO_BOUNDS = { minSeconds: 3, maxSeconds: 60, minBytes: 10 * 1024, maxBytes: 200 * 1024 * 1024 };

function* boxes(buffer, start = 0, end = buffer.length) {
  let at = start;
  while (at < end) {
    if (at + 8 > end) throw new Error('the file is cut short');
    let size = buffer.readUInt32BE(at);
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) throw new Error('the file is cut short');
      size = Number(buffer.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) size = end - at;
    if (size < header || at + size > end) throw new Error('the file is cut short');
    yield { type: buffer.toString('latin1', at + 4, at + 8), start: at + header, end: at + size };
    at += size;
  }
}

const find = (buffer, parent, type) => [...boxes(buffer, parent.start, parent.end)].find((box) => box.type === type);

/** `{ seconds, width, height, rotated }` of an mp4. Throws when it cannot be read as one with a single video track. */
export function readMp4(buffer) {
  const top = [...boxes(buffer)];
  const moov = top.find((box) => box.type === 'moov');
  if (top[0]?.type !== 'ftyp' || !moov || !top.some((box) => box.type === 'mdat')) throw new Error('it is not a complete mp4');
  const mvhd = find(buffer, moov, 'mvhd');
  if (!mvhd) throw new Error('it has no movie header');
  const long = buffer[mvhd.start] === 1;
  const timescale = buffer.readUInt32BE(mvhd.start + (long ? 20 : 12));
  const duration = long ? Number(buffer.readBigUInt64BE(mvhd.start + 24)) : buffer.readUInt32BE(mvhd.start + 16);

  const videoTracks = [...boxes(buffer, moov.start, moov.end)].filter((box) => {
    const mdia = box.type === 'trak' && find(buffer, box, 'mdia');
    const hdlr = mdia && find(buffer, mdia, 'hdlr');
    return hdlr && buffer.toString('latin1', hdlr.start + 8, hdlr.start + 12) === 'vide';
  });
  if (videoTracks.length !== 1) throw new Error(`it has ${videoTracks.length} video tracks, not one`);
  const tkhd = find(buffer, videoTracks[0], 'tkhd');
  if (!tkhd) throw new Error('its video track has no header');
  const matrix = tkhd.start + (buffer[tkhd.start] === 1 ? 52 : 40);
  const at = (index) => buffer.readInt32BE(matrix + index * 4);
  return {
    seconds: timescale ? duration / timescale : 0,
    width: buffer.readUInt32BE(matrix + 36) / 65536,
    height: buffer.readUInt32BE(matrix + 40) / 65536,
    rotated: at(0) !== 0x10000 || at(1) !== 0 || at(3) !== 0 || at(4) !== 0x10000,
  };
}

/** Reads and checks the file. Returns its bytes; throws an Error that says what is wrong in plain words. */
export async function readTikTokVideo(videoPath) {
  const { minSeconds, maxSeconds, minBytes, maxBytes } = TIKTOK_VIDEO_BOUNDS;
  const info = await stat(videoPath).catch(() => null);
  if (!info?.isFile()) throw new Error('there is no such file');
  if (info.size > maxBytes) throw new Error(`it is ${info.size} bytes, over our limit of ${maxBytes}`);
  const bytes = await readFile(videoPath);
  if (isLfsPointerBuffer(bytes)) throw new Error('it is a Git LFS pointer, not the video itself');
  if (bytes.length < minBytes) throw new Error(`it is only ${bytes.length} bytes`);
  let video;
  try {
    video = readMp4(bytes);
  } catch (err) {
    throw new Error(`it is not a readable mp4 (${err.message})`, { cause: err });
  }
  if (video.rotated || video.width < 540 || Math.abs(video.width * 16 - video.height * 9) > 16) {
    throw new Error(`its picture is ${video.width}x${video.height}${video.rotated ? ' and rotated' : ''}, not upright 9:16 such as 1080x1920`);
  }
  if (!(video.seconds >= minSeconds && video.seconds <= maxSeconds)) {
    throw new Error(`it runs ${video.seconds.toFixed(2)} s, outside ${minSeconds} to ${maxSeconds} s`);
  }
  return { bytes, ...video };
}
