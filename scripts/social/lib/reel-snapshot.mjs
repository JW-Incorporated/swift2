// The reel part of the daily snapshot: numbers, then the state of the engine,
// then the mix. Each part runs even when the one before it failed; what failed is
// thrown at the end, so that the run turns red with everything else saved.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MIX_FILE, readMix, writeMix } from './mix-file.mjs';
import { writePieceMetrics } from './piece-metrics.mjs';
import { readPostMetrics } from './post-metrics.mjs';
import { HEALTH_FILE, readHealth, readMetaAccess, updateHealth } from './reel-health.mjs';
import { decideMix } from './reel-mix.mjs';
import { readReels } from './reel-records.mjs';
import { measuredPieces } from './reel-results.mjs';
import { loadStrategyParams } from './strategy-params.mjs';

export async function snapshotReels({ root, now, env, readTikTokStats, fetchImpl = fetch, log = console.log }) {
  const metricsDir = path.join(root, 'social', 'metrics');
  const { published } = readReels(root);
  const meta = await readMetaAccess(env, { fetchImpl, log });
  const errors = [];
  const part = async (run) => {
    try {
      await run();
    } catch (err) {
      errors.push(err);
    }
  };
  await part(async () => {
    const done = await writePieceMetrics({ reels: published, metricsDir, now, env, readTikTokStats, mayReadPageInsights: meta.mayReadPageInsights, fetchImpl, log });
    log(`growth-snapshot: wrote ${done.written} reel record(s); ${done.failed} read(s) failed, ${done.skipped} on a platform without a key`);
  });
  const numbersFailed = errors.length > 0;
  await part(() => {
    const previous = readHealth(root);
    const health = updateHealth(previous, { env, params: loadStrategyParams(root), meta, now });
    // `checkedAt` promises that the numbers were written, and the alarm believes it.
    if (numbersFailed) health.checkedAt = previous?.checkedAt ?? null;
    mkdirSync(path.join(root, path.dirname(HEALTH_FILE)), { recursive: true });
    writeFileSync(path.join(root, HEALTH_FILE), JSON.stringify(health, null, 2) + '\n');
  });
  await part(() => {
    if (!published.length && !existsSync(path.join(root, MIX_FILE))) return; // nothing to divide yet
    const { mix: previous, damaged } = readMix(root);
    if (damaged) throw new Error(`${MIX_FILE} is damaged. It was left as it is and the last good mix is used`);
    const mix = decideMix({ pieces: measuredPieces(published, readPostMetrics(path.join(metricsDir, 'posts'))), previous, now });
    if (mix !== previous) writeMix(root, mix);
  });
  if (errors.length) throw new Error(errors.map((err) => err.message ?? String(err)).join('; '));
}
