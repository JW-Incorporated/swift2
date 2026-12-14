// Loads what the reel block of the weekly scorecard needs. The block itself is
// lib/reel-report.mjs; weekly-scorecard.mjs only prints it.
import path from 'node:path';
import { readMix } from './mix-file.mjs';
import { readPostMetrics } from './post-metrics.mjs';
import { readHealth } from './reel-health.mjs';
import { readReels } from './reel-records.mjs';
import { buildReelReport, renderReelReport } from './reel-report.mjs';
import { measuredPieces } from './reel-results.mjs';

const WEEK_MS = 7 * 86_400_000;

/** The reels of the week that ends at `now`; null when reels have never run. `root` holds `social/`. */
export function reelCard(root, now) {
  const endMs = new Date(now).getTime();
  const { published, troubles } = readReels(root);
  return buildReelReport({
    pieces: measuredPieces(published, readPostMetrics(path.join(root, 'social', 'metrics', 'posts'))),
    troubles,
    mix: readMix(root).mix,
    health: readHealth(root),
    window: { startMs: endMs - WEEK_MS, endMs },
  });
}

/** Lines to add to the scorecard: none without reels. */
export const reelLines = (card) => (card ? ['', renderReelReport(card)] : []);
export const tiktokPosts = (posts) => (posts.tiktok ? ` · TikTok ${posts.tiktok}` : '');
