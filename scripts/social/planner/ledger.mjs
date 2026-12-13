// What was made and from what, so the planner never makes the same thing twice. One JSON list in
// the repo, social/reels/ledger.json, oldest first; `plan.mjs` reads it, `make.mjs` adds to it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEDGER_FILE = fileURLToPath(new URL('../../../social/reels/ledger.json', import.meta.url));
const DAY_MS = 86_400_000;
const MAX_ID = 80;

/** A piece's name in the form the posting side takes: lower-case words joined by single hyphens. */
export const reelIdOf = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, MAX_ID).replace(/-$/, '');

/**
 * Days before something may come back. `story` is for a story as one card of many in a site cut, which lasts a second
 * and a half; `anniversary` for one that gets a whole piece on its own date, which it has only once a year.
 */
export const REST_DAYS = Object.freeze({ story: 30, anniversary: 14, subject: 56, 'on-this-day': 300, clue: 300, tune: 42, words: 21, sign: 10 });
/** Pieces before something may come back, counted from the newest. */
export const REST_PIECES = Object.freeze({ opening: 2, mood: 2, structure: 1 });

/** The ledger, or `[]` when there is none yet. A broken one stops everything: guessing would repeat pieces. */
export function readLedger(file = LEDGER_FILE) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const pieces = JSON.parse(text)?.pieces;
  if (!Array.isArray(pieces) || pieces.some(({ id, date, kind, key, stories }) => !id || !date || !kind || !key || !Array.isArray(stories))) throw new Error(`${file} is not a ledger of pieces`);
  return pieces;
}

export async function writeLedger(pieces, file = LEDGER_FILE) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ pieces }, null, 2)}\n`);
}

/** What the plan remembers of a piece. */
export const entryOf = ({ candidate, choice, reel, facts, opening, caption }) => ({
  id: reelIdOf(reel.id), date: candidate.date, kind: candidate.kind, key: candidate.key, structure: choice.structure, opening, mood: choice.mood, track: reel.track,
  stories: facts.stories.map(({ id }) => id),
  photos: [...new Set(facts.stories.flatMap(({ photos }) => photos.slice(0, 1).map(({ url }) => url)))],
  caption: createHash('sha256').update(caption.body.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16),
  ...(candidate.clue ? { era: candidate.clue.payoff.eraId } : {}),
  feeling: choice.feeling, ask: choice.ask, sign: choice.sign, question: choice.question,
});

/** Questions about the past of a list of entries, seen from `date`. Entries are compared by day, either way round. */
export function memory(entries, date) {
  const near = (days) => entries.filter((e) => Math.abs(Date.parse(e.date) - Date.parse(date)) < days * DAY_MS);
  const recent = [...entries].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).filter((e) => Date.parse(e.date) <= Date.parse(date));
  const later = [...entries].filter((e) => Date.parse(e.date) > Date.parse(date)).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  // Days are not filled in order, so a piece is also kept apart from the ones already planned after it.
  const around = (n, of = () => true) => [...recent.filter(of).slice(-n), ...later.filter(of).slice(0, n)];
  return {
    storyRested: ({ id, photos = [] }, days = REST_DAYS.story) => !near(days).some((e) => e.stories.includes(id) || e.photos.includes(photos[0]?.url)),
    keyRested: ({ kind, key }) => !near(REST_DAYS[kind] ?? REST_DAYS.subject).some((e) => e.key === key),
    /** Two clues running may not lead to the same era. */
    clueRested: (era) => !around(1, (e) => e.kind === 'clue').some((e) => e.era === era),
    openingRested: (opening) => !around(REST_PIECES.opening).some((e) => e.opening === opening),
    moodRested: (mood) => !around(REST_PIECES.mood).some((e) => e.mood === mood),
    structureRested: (kind, structure) => !around(REST_PIECES.structure, (e) => e.kind === kind).some((e) => e.structure === structure),
    tuneRested: (mood, key, loop) => !near(REST_DAYS.tune).some((e) => e.track.startsWith(`${mood}.${key}.${loop}.`)),
    wordsRested: (kind, part, index) => !near(REST_DAYS.words).some((e) => e.kind === kind && e[part] === index),
    /** How a caption signs off, whatever the kind. */
    signRested: (sign) => !near(REST_DAYS.sign).some((e) => e.sign === sign),
    /** The fixed lines of a piece go by its question number; neighbours of a kind take another third of them. */
    questionRested: (kind, question) => !around(1, (e) => e.kind === kind).some((e) => e.question % 3 === question % 3),
    /** How long ago, in pieces, something was last used; never used sorts first. */
    lastUse: (test) => recent.findLastIndex(test),
  };
}
