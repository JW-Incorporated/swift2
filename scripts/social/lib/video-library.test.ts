// The social video library index and the rules that bind a draft to it (#7318, slice 1).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MEDIA_KINDS } from './queue-schema.mjs';
import {
  VIDEO_BOUNDS,
  asImageItem,
  checkVideoReuse,
  imageMediaOf,
  loadVideoLibrary,
  recordedPosterSize,
  validateVideoBinding,
  validateVideoEntry,
  validateVideoLibrary,
  videoIdOf,
} from './video-library.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const entry = {
  id: 'red-announcement-card',
  path: '/social/library/video/red-announcement-card.mp4',
  posterPath: '/social/library/video/red-announcement-card.jpg',
  width: 1080,
  height: 1920,
  durationSec: 9.5,
  bytes: 3_200_000,
  sha256: 'a'.repeat(64),
  posterWidth: 1080,
  posterHeight: 1350,
  itemId: 'moment:red-announcement',
  description: 'The Red announcement card opening and scrolling on longlivets.com.',
  renderedAt: '2026-12-05T10:00:00Z',
  rendererVersion: '1.0.0',
};
const item = {
  platform: 'instagram',
  campaign: 'heartbeat:on-this-day:red-announcement',
  mediaKind: 'video',
  videoId: entry.id,
  media: [entry.path],
  posterImage: entry.posterPath,
  altText: [entry.description],
};
const rec = (file: string, data: Record<string, unknown>) => ({ file, data });

describe('the committed social/library/videos.json', () => {
  it('is a valid index — and a draft naming an id that is not in it cannot bind', () => {
    const videos = loadVideoLibrary(ROOT);
    expect(videos.some((video: { id: string }) => video.id === entry.id)).toBe(false);
    expect(validateVideoLibrary(videos)).toEqual([]);
    expect(validateVideoBinding(item, videos)[0]).toContain('is not in social/library/videos.json');
  });
});

describe('VIDEO_BOUNDS', () => {
  it('is the spec rule 3 bounds, in one frozen place', () => {
    expect(VIDEO_BOUNDS).toMatchObject({ extension: 'mp4', codec: 'h264', pixelFormat: 'yuv420p', fps: 30, minDurationSec: 5, maxDurationSec: 20, maxBytes: 8 * 1024 * 1024 });
    expect(VIDEO_BOUNDS.sizes).toEqual([[720, 1280], [1080, 1920]]);
    expect(Object.isFrozen(VIDEO_BOUNDS)).toBe(true);
    expect(MEDIA_KINDS).toEqual(['photo', 'site-screen', 'era-art', 'card', 'video']);
  });
});

describe('validateVideoEntry / validateVideoLibrary', () => {
  it('accepts an in-bounds entry at either size and at the edges of the bounds', () => {
    expect(validateVideoEntry(entry)).toEqual([]);
    expect(validateVideoEntry({ ...entry, width: 720, height: 1280, durationSec: 5, bytes: VIDEO_BOUNDS.maxBytes })).toEqual([]);
    expect(validateVideoEntry({ ...entry, durationSec: 20 })).toEqual([]);
    expect(validateVideoLibrary([entry])).toEqual([]);
  });

  it('rejects a video that is too long or too short', () => {
    expect(validateVideoEntry({ ...entry, durationSec: 20.5 }).join(' ')).toContain('durationSec is 20.5, must be 5 to 20 seconds');
    expect(validateVideoEntry({ ...entry, durationSec: 4.9 }).join(' ')).toContain('must be 5 to 20 seconds');
    expect(validateVideoEntry({ ...entry, durationSec: '9' }).join(' ')).toContain('must be 5 to 20 seconds');
  });

  it('rejects a video that is too large', () => {
    expect(validateVideoEntry({ ...entry, bytes: VIDEO_BOUNDS.maxBytes + 1 }).join(' ')).toContain('over the 8388608-byte (8MB) video cap');
    expect(validateVideoEntry({ ...entry, bytes: 0 }).join(' ')).toContain('bytes is required');
  });

  it('rejects the wrong extension and a path that is not the id\'s own', () => {
    expect(validateVideoEntry({ ...entry, path: '/social/library/video/red-announcement-card.mov' }).join(' ')).toContain('path must be an .mp4 file');
    expect(validateVideoEntry({ ...entry, path: '/social/library/photos/red-announcement-card.mp4' }).join(' ')).toContain('path must be /social/library/video/red-announcement-card.mp4');
    expect(validateVideoEntry({ ...entry, posterPath: '/social/library/video/red-announcement-card.png' }).join(' ')).toContain('posterPath must be /social/library/video/red-announcement-card.jpg');
  });

  it('rejects the wrong dimensions', () => {
    expect(validateVideoEntry({ ...entry, width: 1920, height: 1080 }).join(' ')).toContain('width x height is 1920x1080, must be 720x1280 or 1080x1920');
    expect(validateVideoEntry({ ...entry, width: 720, height: 1920 }).join(' ')).toContain('must be 720x1280 or 1080x1920');
    expect(validateVideoEntry({ ...entry, width: undefined }).join(' ')).toContain('must be 720x1280 or 1080x1920');
  });

  it('requires every measured field to be a number — a quoted "720" is not a size', () => {
    expect(validateVideoEntry({ ...entry, width: '1080', height: '1920' }).join(' ')).toContain('width x height must be 720x1280 or 1080x1920, as numbers (got "1080" x "1920")');
    expect(validateVideoEntry({ ...entry, width: '720', height: 1280 }).join(' ')).toContain('as numbers (got "720" x 1280)');
    expect(validateVideoEntry({ ...entry, height: 1920.5 }).join(' ')).toContain('as numbers');
    expect(validateVideoEntry({ ...entry, posterWidth: '1080', posterHeight: '1350' }).join(' ')).toContain('posterWidth and posterHeight are required (positive integers recorded at render)');
    expect(validateVideoEntry({ ...entry, posterHeight: '1350' }).join(' ')).toContain('posterWidth and posterHeight are required');
    expect(validateVideoEntry({ ...entry, durationSec: '9.5' }).join(' ')).toContain('durationSec is "9.5", must be 5 to 20 seconds');
    expect(validateVideoEntry({ ...entry, bytes: '3200000' }).join(' ')).toContain('bytes is required (positive integer recorded at render)');
    expect(validateVideoEntry({ ...entry, width: 1080, height: 1920, posterWidth: 1080, posterHeight: 1350, durationSec: 9.5, bytes: 3_200_000 })).toEqual([]);
  });

  it('rejects a poster outside Instagram\'s image window — a raw 9:16 frame cannot be the fallback photo', () => {
    expect(validateVideoEntry({ ...entry, posterWidth: 1080, posterHeight: 1920 }).join(' ')).toContain("outside Instagram's 0.8–1.91 image window");
    expect(validateVideoEntry({ ...entry, posterWidth: undefined }).join(' ')).toContain('posterWidth and posterHeight are required');
  });

  it('requires every recorded fact', () => {
    for (const [key, needle] of [
      ['id', 'id is required'],
      ['sha256', 'sha256 is required'],
      ['itemId', 'itemId is required'],
      ['description', 'description is required'],
      ['renderedAt', 'renderedAt is required'],
      ['rendererVersion', 'rendererVersion is required'],
    ]) {
      expect(validateVideoEntry({ ...entry, [key]: undefined }).join(' '), key).toContain(needle);
    }
    expect(validateVideoEntry(null)).toEqual(['entry must be an object']);
    expect(validateVideoEntry({ ...entry, id: '../escape' }).join(' ')).toContain('id is required');
  });

  it('rejects a duplicate id and names each entry', () => {
    expect(validateVideoLibrary([entry, { ...entry }])).toEqual(['red-announcement-card: duplicate id']);
    expect(validateVideoLibrary([{ ...entry, bytes: 9_000_000 }])[0]).toMatch(/^red-announcement-card: bytes 9000000 is over/);
    expect(validateVideoLibrary({ videos: [] })).toEqual(['videos.json: `videos` must be an array']);
    expect(validateVideoLibrary(undefined)).toEqual(['videos.json: `videos` must be an array']);
  });
});

describe('validateVideoBinding', () => {
  it('passes a video item bound to an in-bounds entry, and ignores every other kind', () => {
    expect(validateVideoBinding(item, [entry])).toEqual([]);
    expect(validateVideoBinding({ ...item, mediaKind: 'photo' }, [])).toEqual([]);
  });

  it('refuses an id the library does not hold', () => {
    expect(validateVideoBinding(item, [])).toEqual([
      'videoId: "red-announcement-card" is not in social/library/videos.json — a draft may only reference a video the renderer has already landed in the library (#7318), so this one cannot ship.',
    ]);
    expect(validateVideoBinding(item, undefined)[0]).toContain('is not in social/library/videos.json');
  });

  it('refuses an entry outside the bounds, with the reason', () => {
    const [finding] = validateVideoBinding(item, [{ ...entry, durationSec: 31 }]);
    expect(finding).toContain('library entry is outside the video bounds');
    expect(finding).toContain('durationSec is 31');
  });

  it('refuses alt text that is not the entry\'s description', () => {
    expect(validateVideoBinding({ ...item, altText: ['a video'] }, [entry])[0]).toContain('altText[0]: must match videoId "red-announcement-card"\'s library "description" exactly');
  });

  it('leaves a malformed item to the shape rules', () => {
    expect(validateVideoBinding({ ...item, posterImage: undefined }, [entry])).toEqual([]);
  });
});

describe('checkVideoReuse', () => {
  const sibling = { ...item, platform: 'x' };

  it('allows the IG and X halves of one campaign to share the video', () => {
    expect(checkVideoReuse('a-ig.json', item, [rec('a-ig.json', item), rec('a-x.json', sibling)], [])).toEqual([]);
    expect(checkVideoReuse('a-ig.json', item, [], [rec('a-x.json', { ...sibling, postedAt: '2026-12-06T23:00:00Z' })])).toEqual([]);
  });

  it('refuses a video that already shipped under another campaign, however long ago', () => {
    const posted = [rec('old-ig.json', { ...item, campaign: 'heartbeat:other', postedAt: '2026-01-01T00:00:00Z' })];
    expect(checkVideoReuse('a-ig.json', item, [], posted)).toEqual([
      'videoId: "red-announcement-card" was already shipped in social/posted/old-ig.json (campaign "heartbeat:other") — a library video posts once; only the IG and X halves of the SAME campaign share it. Use a never-used video, or a photo.',
    ]);
  });

  it('refuses a video queued under another campaign, and one whose poster already went out as the fallback', () => {
    const queued = [rec('b-ig.json', { ...item, campaign: 'heartbeat:other' })];
    expect(checkVideoReuse('a-ig.json', item, queued, [])[0]).toContain('already queued in social/queue/b-ig.json');
    const fallback = [rec('old-x.json', { platform: 'x', campaign: 'heartbeat:other', mediaKind: 'photo', media: [entry.posterPath] })];
    expect(checkVideoReuse('a-ig.json', item, [], fallback)[0]).toContain('already shipped in social/posted/old-x.json');
  });

  it('is silent for non-video items', () => {
    expect(checkVideoReuse('a.json', { mediaKind: 'photo', media: ['/social/library/photos/a.jpg'] }, [], [])).toEqual([]);
  });
});

describe('the poster stands in for the video in every picture check', () => {
  it('imageMediaOf swaps a video item\'s media[0] for its poster and leaves other kinds alone', () => {
    expect(imageMediaOf(item)).toEqual([entry.posterPath]);
    expect(imageMediaOf({ ...item, media: [entry.path, '/social/library/video/extra.mp4'] })).toEqual([entry.posterPath, '/social/library/video/extra.mp4']);
    expect(imageMediaOf({ ...item, posterImage: undefined })).toEqual([]);
    const photo = { mediaKind: 'photo', media: ['/social/library/photos/a.jpg', '/x.mp4'] };
    expect(imageMediaOf(photo)).toBe(photo.media);
    expect(asImageItem(photo)).toBe(photo);
    expect(asImageItem(item)).toMatchObject({ videoId: entry.id, media: [entry.posterPath] });
  });

  it('videoIdOf reads the id or a library path; recordedPosterSize reads the poster size', () => {
    expect(videoIdOf(item)).toBe('red-announcement-card');
    expect(videoIdOf({ media: [entry.path] })).toBe('red-announcement-card');
    expect(videoIdOf({ media: ['/social/library/photos/a.jpg'] })).toBeNull();
    expect(recordedPosterSize([entry], entry.posterPath)).toEqual({ width: 1080, height: 1350 });
    expect(recordedPosterSize([entry], entry.path)).toBeNull();
  });
});
