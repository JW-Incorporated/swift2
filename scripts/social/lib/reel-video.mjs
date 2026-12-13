// Reads a finished reel with ffprobe and ffmpeg: is it inside the bounds, and
// what does it show. The judge sees the contact sheets made here.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { probeFile } from './video-capture.mjs';
import { mp4Layout, validateProbe } from './video-render.mjs';

const run = promisify(execFile);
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
  const probe = await probeFile(file);
  const findings = reelProbeFindings(probe, { bytes: bytes.length, layout: mp4Layout(bytes) });
  const v = (probe.streams ?? []).find((s) => s.codec_type === 'video') ?? {};
  return { findings, video: { bytes: bytes.length, durationSec: Math.round(Number(probe.format?.duration) * 1000) / 1000, width: Number(v.width), height: Number(v.height) } };
}

/** Evenly spaced frame times, each in the middle of its own slice, so the first and last are never a fade to black. */
export function frameTimes(durationSec, count = FRAMES_PER_SHEET * SHEETS) {
  return Array.from({ length: count }, (_, i) => Math.round(((i + 0.5) * durationSec * 1000) / count) / 1000);
}

/** Two JPEG contact sheets (Buffers), frames in order left to right, top to bottom. Throws when any frame cannot be read. */
export async function contactSheets(file, durationSec) {
  const dir = await mkdtemp(path.join(tmpdir(), 'reel-frames-'));
  const ffmpeg = (args) => run('ffmpeg', ['-y', '-loglevel', 'error', ...args], { windowsHide: true, timeout: 60_000 });
  try {
    const times = frameTimes(durationSec);
    for (const [i, t] of times.entries()) {
      const frame = path.join(dir, `f-${i}.png`);
      await ffmpeg(['-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=360:640', frame]);
      await readFile(frame); // ffmpeg exits 0 without writing when there is no frame at that time
    }
    const sheets = [];
    for (let s = 0; s < SHEETS; s += 1) {
      const out = path.join(dir, `sheet-${s}.jpg`);
      await ffmpeg(['-start_number', String(s * FRAMES_PER_SHEET), '-i', path.join(dir, 'f-%d.png'), '-frames:v', '1', '-vf', 'tile=3x2:padding=6', '-q:v', '3', out]);
      sheets.push(await readFile(out));
    }
    return sheets;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
