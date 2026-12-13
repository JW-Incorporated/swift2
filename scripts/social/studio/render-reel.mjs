#!/usr/bin/env node
// Renders reels: films the site, cuts it to our own music, writes an mp4 inside
// the upload cap, a full-quality master and a poster. Posts nothing and adds nothing to the video library.
//
//   node scripts/social/studio/render-reel.mjs --reel <file.json> --out-dir <dir>
//
//   --reel <file>       a timeline, e.g. scripts/social/studio/reels/twelve-worlds.json
//   --out-dir <dir>     where <id>.mp4, <id>-master.mp4 and <id>.jpg go
//   --work-dir <dir>    films, frames and the network cache (default: the OS temp folder). Keep it
//                       between runs and only new scenes are filmed
//   --refilm <a,b|all>  film these scenes again
//   --proof <n>         no video: n frames a second on one contact sheet, <id>-proof.png
//   --workers <n>       pages drawing side by side (default 2)
//   --base-url <url>    default https://www.longlivets.com
//
// Needs Playwright's chromium plus ffmpeg and ffprobe on PATH.
import { chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { graySample, probeFile } from '../lib/video-capture.mjs';
import { VIDEO_BOUNDS } from '../lib/video-library.mjs';
import {
  DEFAULT_BASE_URL,
  POSTER_SIZE,
  isBlankFrame,
  mp4Layout,
  validateProbe,
} from '../lib/video-render.mjs';
import { auditFilms, auditStories, auditText } from './audit.mjs';
import { cutFrames, overlongLines, tableHtml } from './cutting-room.mjs';
import { filmScene, frameName } from './film.mjs';
import { toWav } from './music/dsp.mjs';
import { faults, listen } from './music/listen.mjs';
import { renderTrack } from './music/tracks.mjs';
import { SCENES, sceneFor } from './scenes.mjs';
import { FRAME, SAFE, resolveReel, usedFilm } from './timeline.mjs';

const run = promisify(execFile);
const ffmpeg = (args) =>
  run('ffmpeg', ['-y', '-loglevel', 'error', ...args], {
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
const MASTER_CRF = 17;
const FILM_CREWS = 2;

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined)
      throw new Error(`expected --name value, got ${argv.slice(i).join(' ')}`);
    out[argv[i].slice(2)] = argv[i + 1];
  }
  if (!out.reel || !out['out-dir'])
    throw new Error('--reel <file.json> and --out-dir <dir> are required');
  return out;
}

/** A film is named after what was asked for and the script that shot it: reels share films, and an edited scene is filmed again. */
export const filmKey = (options) =>
  `${options.scene}-${createHash('sha1')
    .update(JSON.stringify(options) + SCENES[options.scene])
    .digest('hex')
    .slice(0, 10)}`;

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

async function inTurn(jobs, crews) {
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: crews }, async () => {
      while (queue.length) await queue.shift()();
    }),
  );
}

async function filmAll(browser, reel, { workDir, baseUrl, refilm }) {
  const films = {};
  await inTurn(
    Object.entries(reel.scenes).map(([id, options]) => async () => {
      const dir = path.join(workDir, 'films', filmKey(options));
      const started = Date.now();
      const again = refilm.includes('all') || refilm.includes(id);
      const meta = await filmScene(browser, sceneFor(options), {
        dir,
        baseUrl,
        cacheDir: path.join(workDir, 'network'),
        refilm: again,
      }).catch((err) => {
        throw new Error(`scene "${id}": ${err.message}`);
      });
      films[id] = { ...meta, dir };
      if (Date.now() - started > 500)
        console.log(
          `  filmed ${id}: ${(meta.frames / meta.fps).toFixed(1)} s in ${((Date.now() - started) / 1000).toFixed(0)} s`,
        );
    }),
    FILM_CREWS,
  );
  return films;
}

const SOUND_BITRATE = 192_000;
/** AAC's lead-in. With no edit list to hide it, it would hold the first picture 21 ms; that much sound makes way for it. */
const AAC_LEAD_IN = 1024;

/** Video bits a second that fill a file of `maxBytes` without passing it. */
export const fittingBitrate = (seconds, maxBytes = VIDEO_BOUNDS.maxBytes) =>
  Math.floor((maxBytes * 8 * 0.95) / seconds - SOUND_BITRATE);

/**
 * Writes `<id>-master.mp4` at full quality and `<id>.mp4` inside the upload cap: the same picture if
 * that already fits, otherwise two passes that spend the cap where the motion is.
 */
export async function encodeReel({ frames, wav, outDir, id, seconds }) {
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
  const master = path.join(outDir, `${id}-master.mp4`);
  const file = path.join(outDir, `${id}.mp4`);
  await ffmpeg([...source, ...picture, '-crf', String(MASTER_CRF), ...finish, master]);
  const masterBytes = (await stat(master)).size;
  if (masterBytes <= VIDEO_BOUNDS.maxBytes) await copyFile(master, file);
  else {
    const rate = [
      '-b:v',
      String(fittingBitrate(seconds)),
      '-passlogfile',
      path.join(path.dirname(wav), `${id}-pass`),
    ];
    await ffmpeg([...source, ...picture, ...rate, '-pass', '1', '-an', '-f', 'null', os.devNull]);
    await ffmpeg([...source, ...picture, ...rate, '-pass', '2', ...finish, file]);
  }
  const { size } = await stat(file);
  if (size > VIDEO_BOUNDS.maxBytes)
    throw new Error(`${id}.mp4 is ${size} bytes, over the ${VIDEO_BOUNDS.maxBytes}-byte cap`);
  return { file, size, master, masterBytes };
}

export async function renderReel({
  reelFile,
  outDir,
  workDir,
  baseUrl = DEFAULT_BASE_URL,
  refilm = [],
  workers = 2,
  proof = 0,
}) {
  const started = Date.now();
  const reel = JSON.parse(await readFile(reelFile, 'utf8'));
  const browser = await chromium.launch();
  try {
    const films = await filmAll(browser, reel, { workDir, baseUrl, refilm });
    const filmed = Date.now();
    const cut = resolveReel(reel, films);
    const findings = [
      ...auditFilms(usedFilm(cut, films), films),
      ...auditStories(reel),
      ...auditText(cut, { perBeat: cut.perBeat, safe: SAFE }),
    ];
    if (findings.length)
      throw new Error(`reel "${reel.id}" is refused:\n  ${findings.join('\n  ')}`);

    const tableFile = path.join(workDir, 'cuts', `${reel.id}.html`);
    await mkdir(path.dirname(tableFile), { recursive: true });
    await mkdir(outDir, { recursive: true });
    await writeFile(tableFile, tableHtml(reel));
    const tooWide = await overlongLines(browser, tableFile);
    if (tooWide.length) throw new Error(`reel "${reel.id}" is refused:\n  ${tooWide.join('\n  ')}`);
    const draw = (outDirectory, count, options) => {
      let n = 0;
      const step = options?.step ?? 1;
      const next = () => (n < count ? step * n++ : undefined);
      return Promise.all(
        Array.from({ length: workers }, () =>
          cutFrames(browser, cut, films, { tableFile, outDir: outDirectory, next, ...options }),
        ),
      );
    };
    if (proof) {
      const step = Math.round(FRAME.fps / proof);
      const dir = path.join(workDir, 'proofs', reel.id);
      await mkdir(dir, { recursive: true });
      const count = Math.ceil(cut.frames / step);
      await draw(dir, count, { step, blur: false, name: (n) => frameName(n / step) });
      const sheet = path.join(outDir, `${reel.id}-proof.png`);
      await ffmpeg([
        '-framerate',
        '1',
        '-i',
        path.join(dir, 'f-%05d.png'),
        '-frames:v',
        '1',
        '-vf',
        `trim=end_frame=${count},scale=216:-2,tile=${proof * 3}x${Math.ceil(count / (proof * 3))}:padding=4:color=white`,
        sheet,
      ]);
      return { id: reel.id, sheet, seconds: cut.seconds };
    }

    const track = renderTrack(reel.track);
    const heard = listen(track);
    const wrong = faults(heard);
    if (wrong.length)
      throw new Error(`track "${reel.track}" is not fit to use: ${wrong.join('; ')}`);

    const frames = path.join(workDir, 'cuts', reel.id);
    await mkdir(frames, { recursive: true });
    const wav = path.join(workDir, 'cuts', `${reel.id}.wav`);
    await writeFile(wav, toWav(track.bus));
    await draw(frames, cut.frames);
    for (const i of [0, Math.floor(cut.frames / 2), cut.frames - 1]) {
      if (isBlankFrame(await graySample(path.join(frames, frameName(i)))))
        throw new Error(`frame ${i} of "${reel.id}" is blank`);
    }

    const {
      file: mp4,
      size,
      master,
      masterBytes,
    } = await encodeReel({ frames, wav, outDir, id: reel.id, seconds: cut.seconds });
    const probe = await probeFile(mp4);
    const outside = validateReel(probe, { bytes: size, layout: mp4Layout(await readFile(mp4)) });
    if (outside.length)
      throw new Error(`"${reel.id}" is outside the bounds: ${outside.join('; ')}`);
    const still = path.join(
      frames,
      frameName(Math.min(cut.frames - 1, Math.round(reel.poster.beat * cut.perBeat * FRAME.fps))),
    );
    await ffmpeg([
      '-i',
      still,
      '-vf',
      `crop=${POSTER_SIZE.width}:${POSTER_SIZE.height}:0:${reel.poster.top ?? 180}`,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      path.join(outDir, `${reel.id}.jpg`),
    ]);
    const done = Date.now();
    return {
      id: reel.id,
      file: mp4,
      seconds: cut.seconds,
      bytes: size,
      master,
      masterBytes,
      filmSeconds: (filmed - started) / 1000,
      cutSeconds: (done - filmed) / 1000,
      heard,
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await renderReel({
    reelFile: path.resolve(args.reel),
    outDir: path.resolve(args['out-dir']),
    workDir: path.resolve(args['work-dir'] ?? path.join(os.tmpdir(), 'reel-studio')),
    baseUrl: args['base-url'] ? new URL(args['base-url']).origin : DEFAULT_BASE_URL,
    refilm: args.refilm ? args.refilm.split(',') : [],
    workers: Number(args.workers ?? 2),
    proof: Number(args.proof ?? 0),
  });
  console.log(JSON.stringify(result));
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'render-reel' });
