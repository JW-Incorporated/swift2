// The mix on disk: social/metrics/reels/mix.json, and beside it the copy of the
// last decision. A damaged mix.json is evidence of something going wrong, so it is
// never written over: the copy is used, nothing new is decided, and the alarm
// (scripts/watchdog/check-social-engine.mjs) asks for a person.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MIX_FORMATS, STARTING_SHARES } from './reel-formats.mjs';

export const MIX_FILE = 'social/metrics/reels/mix.json';
export const MIX_COPY = 'social/metrics/reels/mix.last-good.json';
const IDS = Object.keys(MIX_FORMATS);
const isDate = (v) => !Number.isNaN(Date.parse(v ?? ''));
const isRecord = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isDates = (v) => v === undefined || (isRecord(v) && Object.values(v).every(isDate));

/** Shares of exactly our formats that add up to 1 (a hand edit may be off by a little), or null. */
function soundShares(raw) {
  if (!isRecord(raw)) return null;
  const values = IDS.map((id) => raw[id]);
  if (!values.every((v) => typeof v === 'number' && v >= 0 && v <= 1)) return null;
  const total = values.reduce((a, b) => a + b, 0);
  return Math.abs(total - 1) <= 0.05 ? Object.fromEntries(IDS.map((id) => [id, raw[id] / total])) : null;
}

/** The mix in `text` with clean shares, or null when any part that a decision rests on is damaged. */
export function parseMix(text) {
  try {
    const raw = JSON.parse(text);
    const shares = soundShares(raw?.shares);
    const isSound = shares && /^\d{4}-W\d{2}$/.test(raw.forWeek) && isDate(raw.decidedAt) && Array.isArray(raw.dropped) && Array.isArray(raw.reasons)
      && isDates(raw.droppedAt) && isDates(raw.trialFrom) && raw.dropped.every((id) => IDS.includes(id) && isDate(raw.droppedAt?.[id]))
      && (raw.evidenceFrom == null || isDate(raw.evidenceFrom)) && isRecord(raw.evidence);
    return isSound ? { ...raw, shares } : null;
  } catch {
    return null;
  }
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** `{ mix, damaged }`: the stored mix, or the last good one. `mix` is null when there is neither. */
export function readMix(root) {
  const text = readText(path.join(root, MIX_FILE));
  const mix = text === null ? null : parseMix(text);
  if (mix) return { mix, damaged: false };
  return { mix: parseMix(readText(path.join(root, MIX_COPY)) ?? ''), damaged: text !== null };
}

/** Stores a decision and its copy. Refuses to write over a damaged file. */
export function writeMix(root, mix) {
  if (readMix(root).damaged) throw new Error(`${MIX_FILE} is damaged; it was left as it is`);
  const text = JSON.stringify(mix, null, 2) + '\n';
  if (!parseMix(text)) throw new Error('refusing to store a mix that cannot be read back');
  mkdirSync(path.dirname(path.join(root, MIX_FILE)), { recursive: true });
  writeFileSync(path.join(root, MIX_COPY), text);
  writeFileSync(path.join(root, MIX_FILE), text);
}

/** For the planner: `{ shares, dropped, reasons }` and nothing else. Without a sound file the starting mix. */
export function loadMix(root) {
  const { mix } = readMix(root);
  if (!mix) return { shares: { ...STARTING_SHARES }, dropped: [], reasons: ['No measured mix yet: the starting mix of the plan.'] };
  return { shares: mix.shares, dropped: mix.dropped, reasons: mix.reasons.filter((r) => typeof r === 'string') };
}
