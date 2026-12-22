// Makes the pieces that are due: plans, renders, checks, and writes each with its queue item.
// Posts nothing and queues nothing. A run that is repeated makes nothing twice (memory.mjs).
//
//   node scripts/social/planner/make.mjs --out <dir> [--work <dir>] [--today 2026-12-14] [--ahead 1]
//     [--most 1] [--minutes 40] [--feed file.json] [--memory file.json|none] [--kind clue] [--look] [--must]
//   --look: only say whether something is due, and write `due` for the workflow
//   --must: a rehearsal. Making nothing is an error, and nobody has to be there to take the piece (receiver.mjs)
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { NO_BROWSER, renderReel } from '../studio/render-reel.mjs';
import { loadFailed } from '../studio/loads.mjs';
import { siteOrigin } from '../studio/vocabulary.mjs';
import { checkVideo } from './check.mjs';
import { addDays, dayFrom, limits } from './due.mjs';
import { readMemory, reelIdOf } from './memory.mjs';
import { makePlan } from './plan.mjs';
import { readMix } from './mix.mjs';
import { noReceiver } from './receiver.mjs';
import { queueItem } from './record.mjs';
import { offScreen } from './topics.mjs';
import { loadWorld, newsOrNone, readFeed } from './world.mjs';

/** Candidates tried for one place in the plan before it stays empty. A weak piece is worse than none. */
export const MAX_ATTEMPTS = 3;
/** The studio's words for a story without a card on its era's page, and for a photo that stayed dead. */
const NOT_ON_SITE = /has no card on its era's page|photo did not load/;

/** Renders one planned piece and checks it. Returns the queue item, or throws with the reasons. */
export async function makePiece(piece, { outDir, workDir, render = renderReel, check = checkVideo }) {
  const id = reelIdOf(piece.reel.id);
  const reel = { ...piece.reel, id };
  const reelFile = path.join(workDir, 'timelines', `${id}.json`);
  await mkdir(path.dirname(reelFile), { recursive: true });
  await writeFile(reelFile, `${JSON.stringify(reel, null, 2)}\n`);
  const { files } = await render({ reelFile, outDir, cacheDir: workDir, baseUrl: siteOrigin(), refilm: [], workers: 2, proof: 0, closed: offScreen });
  const file = files['.mp4'];
  const { findings, video } = await check({ reel, file, cacheDir: workDir });
  if (findings.length) {
    // What is in the folder gets handed over, so a refused piece may not stay there.
    for (const made of Object.values(files)) await rm(made, { force: true });
    throw new Error(findings.join('; '));
  }
  const sha256 = createHash('sha256').update(await readFile(file)).digest('hex');
  return queueItem({ ...piece, reel }, { sha256, ...video });
}

/**
 * Fills every place due from `today` to `ahead` days on. `plan(exclude)` gives the plan without the
 * pieces already tried. Returns `{ made, dropped }`; each made piece is told to `keep` at once, so a
 * run that is cut short loses only the piece it was on.
 */
export async function makeDue({ plan, isDue, make, keep, most, deadline, now = Date.now, log = console.log }) {
  const made = [];
  const dropped = [];
  const exclude = new Set();
  const attempts = new Map();
  const full = new Set();
  while (made.length < most && now() < deadline) {
    const slots = (await plan(exclude)).slots.filter((s) => s.piece && isDue(s) && !full.has(`${s.date} ${s.kind}`));
    const slot = slots[0];
    if (!slot) break;
    const place = `${slot.date} ${slot.kind}`;
    const { key } = slot.piece.candidate;
    try {
      const item = await make(slot.piece);
      await keep(slot.piece, item);
      made.push(item);
      log(`made ${item.reelId} for ${place}`);
    } catch (err) {
      // The machine's fault and no story's: the next candidate would meet the same.
      if (err.message.startsWith(NO_BROWSER)) throw err;
      exclude.add(key);
      dropped.push({ place, key, why: err.message, load: loadFailed(err) });
      // A story the site does not show today says nothing about the next one: it costs a third of a try.
      attempts.set(place, (attempts.get(place) ?? 0) + (NOT_ON_SITE.test(err.message) ? 1 / 3 : 1));
      if (attempts.get(place) >= MAX_ATTEMPTS) full.add(place);
      log(`dropped ${key} for ${place}: ${err.message}`);
    }
  }
  return { made, dropped };
}

/**
 * Throws when nothing was made and some place lost every candidate to loads that failed. That is the site, a photo host or
 * the runner, and no choice of the planner, so the run ends red. A run that made its piece stays green: the opener takes
 * nothing from a red one.
 */
export function checkOutage({ made, dropped }) {
  if (made.length) return;
  const lost = [...new Set(dropped.map(({ place }) => place))].find((place) => dropped.every((d) => d.place !== place || d.load));
  if (lost) throw new Error(`nothing was made, and every candidate for ${lost} failed on something that did not load: ${dropped.find(({ place }) => place === lost).why}`);
}

async function main() {
  const { values } = parseArgs({ options: {
    out: { type: 'string' }, work: { type: 'string' }, today: { type: 'string' }, ahead: { type: 'string', default: '1' }, most: { type: 'string', default: '1' },
    minutes: { type: 'string', default: '40' }, feed: { type: 'string' }, memory: { type: 'string' }, kind: { type: 'string' }, look: { type: 'boolean', default: false }, must: { type: 'boolean', default: false },
  } });
  if (!values.out && !values.look) throw new Error('--out <dir> is required');
  const nobody = values.must ? null : noReceiver();
  if (nobody) {
    console.log(`Nothing is made: ${nobody}.`);
    if (values.look && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'due=false\n');
    return;
  }
  const started = Date.now();
  const today = dayFrom(values.today);
  const last = addDays(today, Number(values.ahead));
  const workDir = path.resolve(values.work ?? path.join(os.tmpdir(), 'reel-planner'));
  const earlier = earlierFrom(values.memory, today);
  const { live } = await newsOrNone(() => (values.feed ? JSON.parse(readFileSync(values.feed, 'utf8')).items : readFeed()));
  const world = { ...(await loadWorld({ live, now: new Date(), cacheDir: path.join(workDir, 'looks') })), taken: takenFrom(values.memory) };
  const { perDay, perWeek } = limits();
  const { week } = await readMix({ total: perWeek });
  const plan = (exclude) => makePlan({ from: today, today, days: 14, perDay, week, earlier, world, exclude });
  const isDue = ({ date, kind }) => date <= last && (!values.kind || kind === values.kind);

  if (values.look) {
    // Only an answer: whether a browser and ffmpeg are worth installing.
    const due = (await plan(new Set())).slots.filter((s) => s.piece && isDue(s));
    for (const { date, kind, piece } of due) console.log(`due: ${kind} ${piece.reel.id} for ${date}`);
    if (!due.length) console.log('Nothing is due.');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${due.length > 0}\n`);
    if (values.must && !due.length) throw new Error('there is nothing to make');
    return;
  }
  const outDir = path.resolve(values.out);
  const { made, dropped } = await makeDue({
    plan, isDue,
    make: (piece) => makePiece(piece, { outDir, workDir }),
    keep: async (piece, item) => {
      await writeFile(path.join(outDir, `${item.reelId}.json`), `${JSON.stringify(item, null, 2)}\n`);
      earlier.push({ ...piece.entry, id: item.reelId });
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `made=${item.reelId}\n`);
    },
    most: Number(values.most),
    deadline: started + Number(values.minutes) * 60_000,
  });
  console.log(`${made.length} made, ${dropped.length} dropped, in ${Math.round((Date.now() - started) / 60_000)} min`);
  checkOutage({ made, dropped });
  if (values.must && made.length === 0) throw new Error('nothing was made');
}

/** The entries of earlier pieces: from the file due.mjs left, `none` for a look without any, or read here and now. */
export function earlierFrom(source, today, read = readMemory) {
  if (source === 'none') return [];
  const { entries } = source ? JSON.parse(readFileSync(source, 'utf8')) : read({ today });
  if (!Array.isArray(entries)) throw new Error(`${source} holds no earlier pieces`);
  return entries;
}

/** What other pieces already show, from the memory file (taken.mjs adds it in a step of its own); nothing when it is not there. */
export function takenFrom(source, read = (file) => JSON.parse(readFileSync(file, 'utf8'))) {
  const taken = source && source !== 'none' ? read(source).taken : null;
  return taken && typeof taken === 'object' && !Array.isArray(taken) ? taken : {};
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
