// Reads a finished reel with ffprobe and ffmpeg: is it inside the bounds, and
// what does it show. The judge sees the contact sheets made here.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { isBlankFrame, mp4Layout, validateProbe } from './video-render.mjs';

const run = promisify(execFile);
const TOOL_MS = 60_000;
/** ffmpeg parses a file that came over the network, so it gets no secrets, may open local files only, and is stopped after a minute. */
export const TOOL_ENV_KEYS = ['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR'];
export async function mediaTool(name, args, options = {}) {
  const env = Object.fromEntries(TOOL_ENV_KEYS.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  const { stdout } = await run(name, ['-v', 'error', '-protocol_whitelist', 'file', ...args], { env, windowsHide: true, timeout: TOOL_MS, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024, ...options });
  return stdout;
}
export const FRAMES_PER_SHEET = 6; // 3 x 2 frames of 360x640
export const SHEETS = 2; // the most pictures one Claude call takes

/** Findings against a probed reel: the library bounds, plus exactly one AAC stereo 48 kHz track (ours always has music). */
export function reelProbeFindings(probe, { bytes, layout } = {}) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const audio = streams.filter((s) => s.codec_type === 'audio');
  const findings = validateProbe({ ...probe, streams: streams.filter((s) => s.codec_type !== 'audio') }, { bytes, layout });
  if (audio.length !== 1) findings.push(`expected exactly one audio track, found ${audio.length}`);
  else if (audio[0].codec_name !== 'aac' || Number(audio[0].sample_rate) !== 48_000 || Number(audio[0].channels) !== 2) {
    findings.push(`audio is ${audio[0].codec_name} ${audio[0].sample_rate} Hz with ${audio[0].channels} channel(s), must be aac 48000 Hz stereo`);
  }
  return findings;
}

/** `{ findings, video }` for the file: `video` holds what a queue item records about it. */
export async function inspectReel(file, bytes) {
  const probe = JSON.parse(await mediaTool('ffprobe', ['-print_format', 'json', '-show_format', '-show_streams', file]));
  const findings = reelProbeFindings(probe, { bytes: bytes.length, layout: mp4Layout(bytes) });
  const v = (probe.streams ?? []).find((s) => s.codec_type === 'video') ?? {};
  return { findings, video: { bytes: bytes.length, durationSec: Math.round(Number(probe.format?.duration) * 1000) / 1000, width: Number(v.width), height: Number(v.height) } };
}

/** Evenly spaced frame times, each in the middle of its own slice, so the first and last are never a fade to black. */
export function frameTimes(durationSec, count = FRAMES_PER_SHEET * SHEETS) {
  return Array.from({ length: count }, (_, i) => Math.round(((i + 0.5) * durationSec * 1000) / count) / 1000);
}

/** Two JPEG contact sheets (Buffers), frames in order left to right, top to bottom. Throws when any frame is missing or blank. */
export async function contactSheets(file, durationSec) {
  const dir = await mkdtemp(path.join(tmpdir(), 'reel-frames-'));
  try {
    const times = frameTimes(durationSec);
    for (const [i, t] of times.entries()) {
      const frame = path.join(dir, `f-${i}.png`);
      await mediaTool('ffmpeg', ['-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=360:640', frame]);
      await readFile(frame); // ffmpeg exits 0 without writing when there is no frame at that time
      const gray = await mediaTool('ffmpeg', ['-i', frame, '-vf', 'scale=36:64,format=gray', '-f', 'rawvideo', 'pipe:1'], { encoding: 'buffer' });
      if (isBlankFrame(gray)) throw new Error(`the frame at ${t} s is blank`);
    }
    const sheets = [];
    for (let s = 0; s < SHEETS; s += 1) {
      const out = path.join(dir, `sheet-${s}.jpg`);
      await mediaTool('ffmpeg', ['-start_number', String(s * FRAMES_PER_SHEET), '-i', path.join(dir, 'f-%d.png'), '-frames:v', '1', '-vf', 'tile=3x2:padding=6', '-q:v', '3', out]);
      sheets.push(await readFile(out));
    }
    return sheets;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
