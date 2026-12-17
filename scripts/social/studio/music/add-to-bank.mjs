#!/usr/bin/env node
// Lists one approved piece in the music bank: measures it, writes its entry to bank.json, and leaves a copy
// under its asset name, ready to go next to the reels. It sends nothing. Only pieces the owner has approved.
//
//   node scripts/social/studio/music/add-to-bank.mjs --file <piece.mp3> --name warm-country-pop --bpm 105 \
//     --kinds site-cut,on-this-day [--title "Warm country-pop"] [--feel "warm, plucked"] [--bar 2.03] --out-dir <dir>
// `--bar`: the second of its first clear bar, when that is not the first beat.
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from '../../../lib/cli.mjs';
import { isMain } from '../../../lib/is-main.mjs';
import { deadline, toolbox } from '../limits.mjs';
import { BANK, bankAsset, bankBeats, bankFaults, channels, firstBeat } from './bank.mjs';
import { SR } from './dsp.mjs';
import { listen } from './listen.mjs';

const KINDS = ['week', 'clue', 'on-this-day', 'site-cut'];
const LIST = fileURLToPath(new URL('./bank.json', import.meta.url));

/** The entry of a piece from its bytes and sound. Throws with everything that is wrong with it. */
export function entryFor({ bytes, bus, name, title, family, feel, kinds, bpm, bar }) {
  const wrong = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) wrong.push('--name is small words and hyphens');
  if (!(bpm >= 50 && bpm <= 180)) wrong.push('--bpm is 50 to 180');
  if (!kinds.length || !kinds.every((kind) => KINDS.includes(kind)))
    wrong.push(`--kinds is some of ${KINDS.join(', ')}`);
  if (wrong.length) throw new Error(wrong.join('; '));
  const start = firstBeat(bus, bpm);
  const beats = ((bar ?? start) - start) / (60 / bpm);
  if (!(beats >= 0 && Math.abs(beats - Math.round(beats)) * (60 / bpm) <= 0.04))
    throw new Error(`--bar ${bar} is not on a beat: the first is at ${start}, and one is ${(60 / bpm).toFixed(3)} s`);
  const seconds = Math.floor((bus.l.length / SR) * 100) / 100;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const entry = { name, title, ...(family && { family }), feel, kinds, bpm, start, ...(bar && { bar }), seconds, bytes: bytes.length, sha256 };
  const heard = listen({ bus, seconds, beat: 60 / bpm });
  wrong.push(...bankFaults(heard));
  if (bankBeats(entry, 16) < 16) wrong.push('it is too short for a reel');
  if (wrong.length) throw new Error(`"${name}" is not fit for the bank: ${wrong.join('; ')}`);
  return { entry, heard };
}

async function main() {
  const text = { type: 'string' };
  const { values } = parseArgs({
    options: { file: text, name: text, bpm: text, kinds: text, title: text, family: text, feel: text, bar: text, 'out-dir': text },
  });
  if (!values.file || !values['out-dir']) throw new Error('--file and --out-dir are required');
  const bytes = await readFile(values.file);
  const work = await mkdtemp(path.join(os.tmpdir(), 'music-bank-'));
  try {
    const raw = path.join(work, 'piece.f32');
    const tools = toolbox(deadline());
    await tools.ffmpeg(['-i', path.resolve(values.file), '-f', 'f32le', '-ar', String(SR), '-ac', '2', raw]);
    const title = values.title ?? values.name;
    const { entry, heard } = entryFor({
      bytes,
      bus: channels(await readFile(raw)),
      name: values.name,
      title,
      family: values.family,
      feel: values.feel ?? title,
      kinds: (values.kinds ?? '').split(',').filter(Boolean),
      bpm: Number(values.bpm),
      bar: values.bar && Number(values.bar),
    });
    const rest = BANK.filter(({ name }) => name !== entry.name);
    await mkdir(values['out-dir'], { recursive: true });
    await writeFile(path.join(values['out-dir'], bankAsset(entry)), bytes);
    await writeFile(LIST, `${JSON.stringify([...rest, entry], null, 2)}\n`);
    console.log(JSON.stringify({ asset: bankAsset(entry), ...entry, offGridMs: heard.medianOffGridMs }));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'add-to-bank' });
