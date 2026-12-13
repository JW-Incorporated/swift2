// How many pieces of each format a week gets. The measured mix (scripts/social/lib/reel-mix.mjs,
// docs/social/results.md) divides the places; when it is missing or odd, the starting mix below does.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// It comes with the results side and may not be here yet, so its place is an address and not a fixed import.
const MIX_MODULE = new URL('../lib/reel-mix.mjs', import.meta.url).href;

/** Our formats under the names the results side knows them by; a queue item carries that name as `format`. */
export const FORMAT_NAMES = Object.freeze({ week: 'this-week', 'on-this-day': 'on-this-day', clue: 'clue-file', 'site-cut': 'site-cut' });
/** Most pieces in a week, all formats together, unless social/strategy-params.json says otherwise (due.mjs). A week with nothing good has fewer. */
export const WEEK_TOTAL = 4;
/** The growth plan's Start column (docs/specs/2026-12-13-social-growth-engine.md section 3). Then / Now is not made here, so its place goes to the others. */
const STARTING = Object.freeze({ 'site-cut': 3, 'on-this-day': 2, 'clue-file': 1, 'this-week': 1 });
/** Dated pieces and clues often run short; site cuts may take this many of the places left open. */
const SPARE = 1;

/**
 * `{ week, 'on-this-day', clue, 'site-cut', spare, total }`: the most of each format in a week. Rounded up, so the
 * formats together may ask for more than there is; the plan serves news, dates and clues before site cuts. A
 * round-up is never made twice.
 */
export function weekFrom(shares, dropped = [], total = WEEK_TOTAL) {
  const sharing = Object.entries(FORMAT_NAMES).filter(([kind, name]) => kind !== 'week' && !dropped.includes(name));
  const sum = sharing.reduce((all, [, name]) => all + shares[name], 0);
  const week = dropped.includes('this-week') ? 0 : 1;
  const places = Object.fromEntries(Object.keys(FORMAT_NAMES).map((kind) => [kind, 0]));
  // One place at least: a format that is not dropped must be able to show that it got better.
  for (const [kind, name] of sharing) places[kind] = Math.max(1, Math.ceil((shares[name] / (sum || 1)) * total));
  return Object.freeze({ ...places, week, spare: places['site-cut'] ? SPARE : 0, total });
}

export const STARTING_WEEK = weekFrom(STARTING);

const isShare = (value) => typeof value === 'number' && value >= 0 && value <= 1;

/** `{ week, reasons }`. Never throws: without a sound mix the planner goes on with the starting one. */
export async function readMix({ root = ROOT, load = () => import(MIX_MODULE), total = WEEK_TOTAL } = {}) {
  const start = (why) => ({ week: weekFrom(STARTING, [], total), reasons: [why] });
  let mix;
  try {
    mix = (await load()).loadMix(root);
  } catch (err) {
    return start(`No measured mix (${err.code ?? err.message}): the starting mix of the plan.`);
  }
  const names = Object.values(FORMAT_NAMES);
  const dropped = mix?.dropped ?? [];
  if (!names.every((name) => isShare(mix?.shares?.[name])) || !Array.isArray(dropped)) return start('The measured mix cannot be read: the starting mix of the plan.');
  if (names.every((name) => dropped.includes(name) || name === 'this-week' || !mix.shares[name])) return start('The measured mix leaves nothing to make: the starting mix of the plan.');
  return { week: weekFrom(mix.shares, dropped, total), reasons: Array.isArray(mix.reasons) ? mix.reasons : [] };
}
