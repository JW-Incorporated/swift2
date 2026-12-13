// Video-first slice 6 (docs/plans/2026-10-31-video-first.md): a YouTube video
// the curated seed already cites (a Vault video record or a moment, any era) is
// site content, so the worker never ingests it again as a live item. Keyed on
// the video id, with the same matcher appearance discovery uses for
// "already-in-seed". The news-worker job checks the repo out, so the seed is
// read from disk; an unreadable or empty seed throws and fails that source's
// cycle instead of publishing a possible duplicate.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractYouTubeId } from '@swift2/shared';
import { SourceSetupError } from './types';
import type { NormalizedNewsItem } from '@swift2/shared/news';
import { videoIdsIn } from '@swift2/shared/youtube-video-ids';

const SEED_DIR = fileURLToPath(new URL('../../../../supabase/seed/', import.meta.url));

let cached: Set<string> | undefined;

/** Every YouTube video id cited anywhere under supabase/seed. */
export function readCuratedVideoIds(seedDir: string = SEED_DIR): Set<string> {
  const files = (readdirSync(seedDir, { recursive: true }) as string[]).filter((file) =>
    /\.(mjs|json)$/.test(file),
  );
  const ids = videoIdsIn(files.map((file) => readFileSync(join(seedDir, file), 'utf8')));
  if (ids.size === 0) throw new Error(`curated seed at ${seedDir} yielded no video ids`);
  return ids;
}

/** An unreadable seed is our fault, not the source's, so it must fail the run. */
function loadCurated(): Set<string> {
  try {
    return (cached ??= readCuratedVideoIds());
  } catch (err) {
    throw new SourceSetupError(`curated video seed could not be read: ${(err as Error).message}`);
  }
}

/** Drops items whose URL is a YouTube video the curated seed already carries. The seed is read once per process, and only when an item is a video. */
export function dropCuratedVideos(
  items: readonly NormalizedNewsItem[],
  curated: () => Set<string> = loadCurated,
): NormalizedNewsItem[] {
  return items.filter((item) => {
    const videoId = extractYouTubeId(item.url);
    return !videoId || !curated().has(videoId);
  });
}
