#!/usr/bin/env node
// Rolls one news-worker cycle-stats document into the rolling 7-day file that
// news-worker.yml publishes to the news-digest branch.
//
//   node scripts/news/roll-cycle-stats.mjs <existing-file> <new-cycle-file> <out-file>
//
// Counts only: every cycle (old and new) is re-sanitized on the way through.

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { sanitizeCycle } from '../lib/cycle-stats-sanitize.mjs';

export const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_CYCLES = 400;

/**
 * @param {unknown} existing parsed rolling file (or anything)
 * @param {unknown} newCycle parsed new cycle document
 * @param {number} nowMs
 */
export function rollCycles(existing, newCycle, nowMs) {
  const prior =
    existing && typeof existing === 'object' && Array.isArray(/** @type {any} */ (existing).cycles)
      ? /** @type {any} */ (existing).cycles
      : [];
  const cutoff = nowMs - WINDOW_MS;
  const cycles = [...prior, newCycle]
    .map((cycle) => sanitizeCycle(cycle))
    .filter((cycle) => cycle !== null && Date.parse(cycle.at) >= cutoff)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(-MAX_CYCLES);
  return { version: 1, cycles };
}

/** One cycle per line keeps the published file diffable. */
export function serializeRolling(rolling) {
  const lines = rolling.cycles.map((cycle) => `  ${JSON.stringify(cycle)}`);
  return `{"version":${rolling.version},"cycles":[\n${lines.join(',\n')}\n]}\n`;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
}

export function main(argv, nowMs = Date.now()) {
  const [existingPath, newPath, outPath] = argv;
  if (!existingPath || !newPath || !outPath) {
    console.error('usage: node scripts/news/roll-cycle-stats.mjs <existing-file> <new-cycle-file> <out-file>');
    return 2;
  }
  const newCycle = readJson(newPath);
  if (newCycle === undefined || sanitizeCycle(newCycle) === null) {
    console.log('roll-cycle-stats: no usable new cycle file — nothing changed');
    return 0;
  }
  const rolling = rollCycles(readJson(existingPath), newCycle, nowMs);
  writeFileSync(outPath, serializeRolling(rolling));
  console.log(`roll-cycle-stats: wrote ${rolling.cycles.length} cycle(s) to ${outPath}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
