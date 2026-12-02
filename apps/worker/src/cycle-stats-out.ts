// Optional counts-only stats file for one news cycle (NEWS_CYCLE_STATS_OUT).
// news-worker.yml rolls it into docs/content-ops/news-cycle-stats.json on the
// public news-digest branch, so everything passes the shared sanitizer and
// writing it must never fail the cycle.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { sanitizeStats } from '../../../scripts/lib/cycle-stats-sanitize.mjs';

export function writeCycleStats(
  path: string | undefined,
  cycle: { ok: boolean; stats: unknown },
  now: Date = new Date(),
): boolean {
  if (!path) return false;
  try {
    const doc = { at: now.toISOString(), ok: cycle.ok, stats: sanitizeStats(cycle.stats) };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(doc)}\n`);
    return true;
  } catch (err) {
    console.warn(`news-worker: could not write cycle stats (${err instanceof Error ? err.name : 'error'})`);
    return false;
  }
}
