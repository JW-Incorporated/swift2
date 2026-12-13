// A sound reel item and its bytes, for the reel test suites.
import { createHash } from 'node:crypto';

export const REEL_BYTES = Buffer.from('not a real mp4, but these exact bytes');
export const HOUR = 60 * 60 * 1000;

export function reelItem(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    mediaKind: 'reel',
    reelId: 'twelve-worlds',
    targets: ['instagram', 'facebook', 'tiktok'],
    timing: 'evergreen',
    body: 'every era on the site has its own little world and i keep getting lost in them 🧡',
    media: ['/social/library/reels/twelve-worlds.jpg'],
    video: { sha256: createHash('sha256').update(REEL_BYTES).digest('hex'), bytes: REEL_BYTES.length, durationSec: 15, width: 1080, height: 1920 },
    onScreenText: ['twelve eras', 'twelve worlds'],
    sources: ['red-era-opens', 'tloas-cover'],
    scheduledAt: new Date(now - 60_000).toISOString(),
    ...overrides,
  } as Record<string, unknown> & { reelId: string; targets: string[]; video: { sha256: string; bytes: number }; body: string };
}
