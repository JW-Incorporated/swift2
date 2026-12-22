#!/usr/bin/env node
// Renders reels: films the site, cuts it to our own music, writes an mp4 inside
// the upload cap, a full-quality master and a poster. Posts nothing and adds nothing to the video library.
//
//   node scripts/social/studio/render-reel.mjs --reel <file.json> --out-dir <dir>
//
//   --reel <file>       a timeline, e.g. scripts/social/studio/reels/twelve-worlds.json
//   --out-dir <dir>     where <id>.mp4, <id>-master.mp4 and <id>.jpg go. They appear together once every
//                       check has passed; files an earlier run left under the same name go at the start
//   --as <name>         name the files this instead of the timeline's id
//   --cache-dir <dir>   keep films and the site's answers here and use what is there. Without it every
//                       run films everything afresh and leaves nothing behind
//   --refilm <a,b|all>  with --cache-dir: film these scenes again
//   --proof <n>         no video: n frames a second on one contact sheet, <id>-proof.png
//   --workers <n>       pages drawing side by side, 1 to 4 (default 2)
//   --base-url <url>    https://www.longlivets.com (default) or a build on localhost
//   --by-hand <id>      the hand-made reel of that id (lib/owner-only-reels.mjs); the peer review clears it at a strict bar (docs/decisions.md 2026-12-21).
//                       It needs --reel only when it is not in lib/blank-spaces-series.mjs
//
// Needs `npm run sync:content` once, Playwright's chromium, and ffmpeg and ffprobe on PATH.
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { parseArgs } from './args.mjs';
import { exceptionFor, excusedArchive } from './by-hand.mjs';
import { seriesReel } from './by-hand/series.mjs';
import { loadArchive, loadPublished } from './archive.mjs';
import { auditFilms } from './audit.mjs';
import { reelFindings } from './check-reel.mjs';
import { cutFrames, overlongLines, tableHtml } from './cutting-room.mjs';
import { checkFiles, cutPoster, encodeReel } from './encode.mjs';
import { filmScene, frameName } from './film.mjs';
import { LIMITS, deadline, toolbox, within } from './limits.mjs';
import { onceMore } from './loads.mjs';
import { addBankTrack, bankFaults, inBank, renderBankTrack } from './music/bank.mjs';
import { toWav } from './music/dsp.mjs';
import { faults, listen } from './music/listen.mjs';
import { renderTrack } from './music/tracks.mjs';
import { openOutput, outputName } from './output.mjs';
import { SCENES, sceneFor } from './scenes.mjs';
import { parseTimeline } from './schema.mjs';
import { FRAME } from './camera.mjs';
import { resolveReel, usedFilm } from './timeline.mjs';

const FILM_CREWS = 2;
const WORK_PREFIX = 'reel-studio-';
const DAY_MS = 86_400_000;

/** A film is named after what was asked for and the script that shot it: reels share films, and an edited scene is filmed again. */
export const filmKey = (options) =>
  `${options.scene}-${createHash('sha1')
    .update(JSON.stringify(options) + SCENES[options.scene])
    .digest('hex')
    .slice(0, 10)}`;

const refuse = (what, findings) => {
  const all = [...new Set(findings)];
  if (all.length) throw new Error(`${what} is refused:\n  ${all.join('\n  ')}`);
};

/** The archive with the live site's stories in it, once the timeline passes against both. */
export async function checkedArchive(
  reel,
  { baseUrl, byHand = false, load = loadArchive, loadLive = loadPublished },
) {
  const local = await load();
  const live = { ...local, ...(await loadLive(baseUrl)) };
  refuse(`reel "${reel.id}"`, [
    ...reelFindings(reel, local, { byHand }),
    ...reelFindings(reel, live, { byHand }),
  ]);
  return byHand ? excusedArchive(reel.id, live) : live;
}

/** Runs `jobs` on `crews` side by side. After a failure no new one starts, and the first error is thrown once all have stopped. */
export async function inTurn(jobs, crews) {
  const queue = [...jobs];
  const errors = [];
  await Promise.all(
    Array.from({ length: crews }, async () => {
      while (queue.length && !errors.length)
        await queue
          .shift()()
          .catch((err) => errors.push(err));
    }),
  );
  if (errors.length) throw errors[0];
}

async function filmAll(browser, reel, { cacheDir, baseUrl, refilm, archive, clock }) {
  const films = {};
  await inTurn(
    Object.entries(reel.scenes).map(([id, options]) => async () => {
      const dir = path.join(cacheDir, 'films', filmKey(options));
      const started = Date.now();
      const film = () =>
        filmScene(browser, sceneFor(options), {
          dir,
          baseUrl,
          archive,
          cacheDir: path.join(cacheDir, 'network'),
          refilm: refilm.includes('all') || refilm.includes(id),
          limit: Math.min(LIMITS.scene, clock.left()),
        });
      const meta = await onceMore(film, `scene "${id}"`).catch((err) => {
        throw new Error(`scene "${id}": ${err.message}`, { cause: err });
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

async function makeSound(reel, file, { tools, workDir }) {
  const own = !inBank(reel.track);
  const track = own
    ? renderTrack(reel.track, reel.seed)
    : await renderBankTrack(reel.track, { tools, workDir, beats: reel.beats });
  const heard = listen(track);
  const wrong = (own ? faults : bankFaults)(heard);
  if (wrong.length) throw new Error(`track "${reel.track}" is not fit to use: ${wrong.join('; ')}`);
  await writeFile(file, toWav(track.bus));
  return heard;
}

async function drawFrames(
  browser,
  cut,
  films,
  { tableFile, dir, count, workers, step = 1, proof },
) {
  await mkdir(dir, { recursive: true });
  let n = 0;
  const next = () => (n < count ? step * n++ : undefined);
  const options = proof ? { blur: false, name: (i) => frameName(i / step) } : {};
  await inTurn(
    Array.from(
      { length: workers },
      () => () => cutFrames(browser, cut, films, { tableFile, outDir: dir, next, ...options }),
    ),
    workers,
  );
}

async function contactSheet(tools, { dir, count, proof, file }) {
  const across = proof * 3;
  await tools.ffmpeg([
    '-framerate',
    '1',
    '-i',
    path.join(dir, 'f-%05d.png'),
    '-frames:v',
    '1',
    '-vf',
    `trim=end_frame=${count},scale=270:-2,tile=${across}x${Math.ceil(count / across)}:padding=4:color=white`,
    file,
  ]);
}

async function make(browser, reel, output, options) {
  const { archive, workDir, workers, proof, tools } = options;
  const started = Date.now();
  const films = await filmAll(browser, reel, options);
  const filmed = Date.now();
  const cut = resolveReel(reel, films);
  refuse(`reel "${reel.id}"`, auditFilms(usedFilm(cut, films), films, archive));
  const tableFile = path.join(workDir, 'table.html');
  await writeFile(tableFile, tableHtml(reel));
  refuse(`reel "${reel.id}"`, await overlongLines(browser, tableFile));

  const dir = path.join(workDir, 'frames');
  if (proof) {
    const step = Math.round(FRAME.fps / proof);
    const count = Math.ceil(cut.frames / step);
    await drawFrames(browser, cut, films, { tableFile, dir, count, workers, step, proof });
    await contactSheet(tools, { dir, count, proof, file: output.staged('-proof.png') });
    return { seconds: cut.seconds };
  }

  const wav = path.join(workDir, 'sound.wav');
  const heard = await makeSound(reel, wav, options);
  await drawFrames(browser, cut, films, { tableFile, dir, count: cut.frames, workers });
  const [master, file, poster] = ['-master.mp4', '.mp4', '.jpg'].map(output.staged);
  const sizes = await encodeReel(tools, { frames: dir, wav, master, file, seconds: cut.seconds });
  const at = Math.round(reel.poster.beat * cut.perBeat * FRAME.fps);
  const still = path.join(dir, frameName(Math.min(cut.frames - 1, at)));
  await cutPoster(tools, { still, top: reel.poster.top, file: poster });
  refuse(
    `the finished "${reel.id}"`,
    await checkFiles(tools, { master, file, poster, frames: cut.frames, calm: reel.calm, workDir }),
  );
  return {
    seconds: cut.seconds,
    ...sizes,
    filmSeconds: (filmed - started) / 1000,
    cutSeconds: (Date.now() - filmed) / 1000,
    heard,
  };
}

/** Work folders a killed run could not remove. */
async function sweepOldWork() {
  for (const name of await readdir(os.tmpdir())) {
    if (!name.startsWith(WORK_PREFIX)) continue;
    const dir = path.join(os.tmpdir(), name);
    const { mtimeMs } = await stat(dir).catch(() => ({ mtimeMs: Infinity }));
    if (Date.now() - mtimeMs > DAY_MS)
      await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** The timeline's own id, as far as a file that may be broken has one. */
const idIn = (json, file) => {
  try {
    return JSON.parse(json).id ?? path.basename(file, '.json');
  } catch {
    return path.basename(file, '.json');
  }
};

/** A timeline may name a piece of the music bank; the studio has to know it before it can read the timeline. */
function openBank(json) {
  let track;
  try {
    ({ track } = JSON.parse(json));
  } catch {
    return; // parseTimeline says what is wrong with it.
  }
  if (inBank(track)) addBankTrack(track);
}

/** How the error begins when no browser starts: the machine's fault, not the reel's. */
export const NO_BROWSER = 'the browser did not start';

/** A browser, at the second try if need be. */
export async function openBrowser(launch = () => chromium.launch({ timeout: LIMITS.browser })) {
  try {
    return await launch();
  } catch {
    return await launch().catch((err) => {
      throw new Error(
        `${NO_BROWSER}, tried twice. Is Playwright's chromium installed, and does it start on this machine at all? ${err.message.split('\n')[0]}`,
        { cause: err },
      );
    });
  }
}

export async function renderReel({
  reelFile,
  outDir,
  as,
  cacheDir,
  baseUrl,
  refilm,
  workers,
  proof,
  closed,
  byHand,
}) {
  const clock = deadline();
  const tools = toolbox(clock);
  const json = reelFile ? await readFile(reelFile, 'utf8') : JSON.stringify(seriesReel(byHand));
  const name = outputName(as, idIn(json, reelFile ?? byHand));
  const output = await openOutput(outDir, name, { proof: proof > 0 });
  await sweepOldWork();
  const workDir = await mkdtemp(path.join(os.tmpdir(), WORK_PREFIX));
  let browser;
  try {
    if (byHand !== undefined) {
      if (!exceptionFor(byHand) || idIn(json, reelFile ?? byHand) !== byHand)
        throw new Error(
          `--by-hand ${byHand}: this timeline is not the hand-made reel of that name`,
        );
    }
    openBank(json);
    const reel = parseTimeline(json);
    await tools.ready();
    const archive = {
      ...(await checkedArchive(reel, { baseUrl, byHand: byHand !== undefined })),
      closed,
    };
    browser = await openBrowser();
    const made = await within(
      clock.left(),
      'the render',
      make(browser, reel, output, {
        archive,
        workDir,
        cacheDir: cacheDir ?? workDir,
        baseUrl,
        refilm,
        workers,
        proof,
        tools,
        clock,
      }),
      () => browser.close(),
    );
    return { id: reel.id, files: await output.publish(), ...made };
  } finally {
    if (browser)
      await within(LIMITS.browser, 'closing the browser', browser.close()).catch(() => {});
    await output.close().catch((err) => console.warn(`could not clear up: ${err.message}`));
    await rm(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(
      (err) => console.warn(`could not remove ${workDir}: ${err.message}`),
    );
  }
}

async function main() {
  console.log(JSON.stringify(await renderReel(parseArgs(process.argv.slice(2)))));
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'render-reel' });
