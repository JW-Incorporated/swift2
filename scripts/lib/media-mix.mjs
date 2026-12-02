// Pure media-mix helpers shared by scripts/check-media-mix.mjs and the pipeline-health verdict.
// Dependency-free on purpose: workflows import this without installing anything.

/**
 * Compute the media-mix row for one era.
 *
 * @param {Array<{ id: string, video?: { youtubeId?: string, watchUrl?: string } | null }>} moments
 * @param {Array<{ slug: string, youtubeId?: string | null, watchUrl?: string | null }>} videoRecords
 * @param {Array<{ id: string, mediaKind?: string }>} liveItems
 * @param {number} [liveVideoCount] — how many live items have a video (pre-computed)
 * @returns {object} row with counts + total + videoShare
 */
export function mediaMixRow(moments, videoRecords = [], liveItems = [], liveVideoCount = 0) {
  const momentsWithVideo = moments.filter(
    (m) => m.video && (m.video.youtubeId || m.video.watchUrl),
  ).length;
  const total = moments.length + videoRecords.length + liveItems.length;
  const videos = momentsWithVideo + videoRecords.length + liveVideoCount;
  const videoShare = total > 0 ? videos / total : 0;
  return {
    moments: moments.length,
    momentsWithVideo,
    videos: videoRecords.length,
    live: liveItems.length,
    liveVideo: liveVideoCount,
    total,
    videoShare,
  };
}

/** A live item counts as video when its media_kind says so (the embed alone is not trusted). */
export function isLiveVideo(item) {
  return item.mediaKind === 'video';
}
