// Makes the pieces that are due: plans, renders, checks, and writes each with its queue item.
// Posts nothing and queues nothing. A run that is repeated makes only what the ledger does not have.
//
//   node scripts/social/planner/make.mjs --out <dir> [--work <dir>] [--today 2026-12-14] [--ahead 1]
//     [--most 2] [--minutes 40] [--feed file.json] [--ledger file.json] [--kind clue] [--per-day 2] [--must]
//   --must: making nothing is an error, for a rehearsal
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { NO_BROWSER, renderReel } from '../studio/render-reel.mjs';
import { siteOrigin } from '../studio/vocabulary.mjs';
import { checkVideo } from './check.mjs';
import { LEDGER_FILE, readLedger, reelIdOf, writeLedger } from './ledger.mjs';
import { addDays, makePlan } from './plan.mjs';
import { readMix } from './mix.mjs';
import { queueItem } from './record.mjs';
import { loadWorld, readFeed } from './world.mjs';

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
  const { files } = await render({ reelFile, outDir, cacheDir: workDir, baseUrl: siteOrigin(), refilm: [], workers: 2, proof: 0 });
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
      dropped.push({ place, key, why: err.message });
      // A story the site does not show today says nothing about the next one: it costs a third of a try.
      attempts.set(place, (attempts.get(place) ?? 0) + (NOT_ON_SITE.test(err.message) ? 1 / 3 : 1));
      if (attempts.get(place) >= MAX_ATTEMPTS) full.add(place);
      log(`dropped ${key} for ${place}: ${err.message}`);
    }
  }
  return { made, dropped };
}

async function main() {
  const { values } = parseArgs({ options: {
    out: { type: 'string' }, work: { type: 'string' }, today: { type: 'string' }, ahead: { type: 'string', default: '1' }, most: { type: 'string', default: '2' },
    minutes: { type: 'string', default: '40' }, feed: { type: 'string' }, ledger: { type: 'string', default: LEDGER_FILE }, kind: { type: 'string' }, 'per-day': { type: 'string' }, must: { type: 'boolean', default: false },
  } });
  if (!values.out) throw new Error('--out <dir> is required');
  const started = Date.now();
  const today = values.today ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(today)) throw new Error(`--today wants a day like 2026-12-06, not "${today}"`);
  const last = addDays(today, Number(values.ahead));
  const outDir = path.resolve(values.out);
  const workDir = path.resolve(values.work ?? path.join(os.tmpdir(), 'reel-planner'));
  const live = values.feed ? JSON.parse(readFileSync(values.feed, 'utf8')).items : await readFeed();
  const world = await loadWorld({ live, now: new Date(), cacheDir: path.join(workDir, 'looks') });
  const ledger = readLedger(values.ledger);
  const perDay = Number(values['per-day'] ?? slotsPerDay());
  const { week } = await readMix();
  const { made, dropped } = await makeDue({
    plan: (exclude) => makePlan({ from: today, today, days: 14, perDay, week, ledger, world, exclude }),
    isDue: ({ date, kind }) => date <= last && (!values.kind || kind === values.kind),
    make: (piece) => makePiece(piece, { outDir, workDir }),
    keep: async (piece, item) => {
      await writeFile(path.join(outDir, `${item.reelId}.json`), `${JSON.stringify(item, null, 2)}\n`);
      ledger.push({ ...piece.entry, id: item.reelId, sha256: item.video.sha256 });
      await writeLedger(ledger, values.ledger);
    },
    most: Number(values.most),
    deadline: started + Number(values.minutes) * 60_000,
  });
  console.log(`${made.length} made, ${dropped.length} dropped, in ${Math.round((Date.now() - started) / 60_000)} min`);
  if (values.must && made.length === 0) throw new Error('nothing was made');
}

/** Reels that may go out on a platform in one day, the posting side's own number (social/strategy-params.json). */
export function slotsPerDay(file = new URL('../../../social/strategy-params.json', import.meta.url)) {
  const most = JSON.parse(readFileSync(file, 'utf8')).reels?.maxPerPlatformPerDay ?? 1;
  return Math.min(2, Math.max(1, most));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
