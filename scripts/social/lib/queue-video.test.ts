// Video in the poster's pure helpers (issue #7318): where a library video and
// its poster are fetched from, what the preflight checks, and what a tree-auto
// stamp's media digest covers — plus the proof that an image item's digest and
// content hash are byte-for-byte what they were before video existed.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../../lib/generated-content.mjs';
import { isLfsPointerBuffer } from './lfs-pointer.mjs';
import { CHUNK_HASH_OVER_BYTES, mediaReader } from './media-file.mjs';
import { MEDIA_BASE_URL, PHOTO_MEDIA_BASE_URL, approvalStatus, contentHash, mediaDigest, mediaUrlFor, mediaUrlsFor, needsMediaPreflight, signApproval } from './queue.mjs';
import { asPosterItem, isVideoItem, posterOf } from './video-item.mjs';

const VIDEO = '/social/library/video/red-card.mp4';
const POSTER = '/social/library/video/red-card.jpg';
const video = { platform: 'instagram', body: 'b', media: [VIDEO], mediaKind: 'video', videoId: 'red-card', posterImage: POSTER, altText: ['what is on screen'], scheduledAt: '2026-12-05T23:00:00Z', campaign: 'c' };
const KEY = 'k';

describe('isVideoItem / posterOf', () => {
  it('reads the signed media path, not the unsigned mediaKind or posterImage', () => {
    expect(isVideoItem(video)).toBe(true);
    expect(isVideoItem({ ...video, mediaKind: 'photo' })).toBe(true);
    expect(posterOf({ ...video, posterImage: '/social/library/video/other.jpg' })).toBe(POSTER);
    expect(posterOf({ media: [VIDEO] })).toBe(POSTER);
  });

  it('is false for anything that is not exactly one library video', () => {
    for (const media of [undefined, [], ['/social/a.jpg'], [POSTER], [VIDEO, '/social/a.jpg'], ['/social/2026/clip.mp4'], ['/social/library/video/../x.mp4'], [7]]) {
      expect(isVideoItem({ mediaKind: 'video', media }), JSON.stringify(media)).toBe(false);
      expect(posterOf({ mediaKind: 'video', media })).toBeNull();
    }
  });

  it('asPosterItem keeps the caption and alt text and swaps in the poster', () => {
    expect(asPosterItem(video)).toEqual({ ...video, media: [POSTER] });
    expect(isVideoItem(asPosterItem(video))).toBe(false);
  });
});

describe('public URL routing', () => {
  it('serves a library video and its poster from the LFS media host, like a library photo', () => {
    expect(mediaUrlFor(VIDEO)).toBe(`${PHOTO_MEDIA_BASE_URL}${VIDEO}`);
    expect(mediaUrlFor(POSTER)).toBe(`${PHOTO_MEDIA_BASE_URL}${POSTER}`);
    expect(mediaUrlFor(VIDEO, 'https://example.test')).toBe(`${PHOTO_MEDIA_BASE_URL}${VIDEO}`);
    expect(mediaUrlFor('/social/library/photos/a.jpg')).toBe(`${PHOTO_MEDIA_BASE_URL}/social/library/photos/a.jpg`);
    expect(mediaUrlFor('/social/library/videos.json')).toBe(`${MEDIA_BASE_URL}/social/library/videos.json`);
    expect(mediaUrlFor('/social/2026/scarf.jpg')).toBe(`${MEDIA_BASE_URL}/social/2026/scarf.jpg`);
  });

  it('the preflight list for a video item is the video and then its poster', () => {
    expect(needsMediaPreflight(video)).toBe(true);
    expect(mediaUrlsFor(video, MEDIA_BASE_URL)).toEqual([`${PHOTO_MEDIA_BASE_URL}${VIDEO}`, `${PHOTO_MEDIA_BASE_URL}${POSTER}`]);
    expect(mediaUrlsFor(asPosterItem(video), MEDIA_BASE_URL)).toEqual([`${PHOTO_MEDIA_BASE_URL}${POSTER}`]);
    expect(mediaUrlsFor({ media: ['/social/a.png', '/social/b.png'] }, MEDIA_BASE_URL)).toEqual([`${MEDIA_BASE_URL}/social/a.png`, `${MEDIA_BASE_URL}/social/b.png`]);
    expect(mediaUrlsFor({}, MEDIA_BASE_URL)).toEqual([]);
  });
});

describe('mediaDigest for a video item', () => {
  const files: Record<string, string> = { [VIDEO]: 'video-bytes', [POSTER]: 'poster-bytes' };
  const read = (m: string) => (m in files ? Buffer.from(files[m]) : null);
  const line = (p: string, bytes: string) => `${p}\0${createHash('sha256').update(bytes).digest('hex')}\n`;

  it('covers the video and then the poster', () => {
    const expected = `sha256:${createHash('sha256').update(line(VIDEO, 'video-bytes') + line(POSTER, 'poster-bytes')).digest('hex')}`;
    expect(mediaDigest(video, read)).toBe(expected);
    expect(mediaDigest(video, read)).not.toBe(mediaDigest({ media: [VIDEO] }, (m: string) => (m === VIDEO ? Buffer.from('video-bytes') : Buffer.from('other-poster'))));
  });

  it('changes when either file changes, and is null when either is missing', () => {
    const base = mediaDigest(video, read);
    expect(mediaDigest(video, (m: string) => (m === POSTER ? Buffer.from('swapped') : read(m)))).not.toBe(base);
    expect(mediaDigest(video, (m: string) => (m === VIDEO ? Buffer.from('swapped') : read(m)))).not.toBe(base);
    expect(mediaDigest(video, (m: string) => (m === POSTER ? null : read(m)))).toBeNull();
    expect(mediaDigest(video, (m: string) => (m === VIDEO ? null : read(m)))).toBeNull();
  });

  it('a tree-auto stamp on a video item verifies, and a swapped poster voids it', () => {
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-12-05T00:00:00Z', pr: 7, message: 'run 1', contentHash: contentHash(video), mediaDigest: mediaDigest(video, read) };
    const stamped = { ...video, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
    expect(approvalStatus(stamped, { key: KEY, readMedia: read })).toEqual({ ok: true, kind: 'tree-auto' });
    const swapped = approvalStatus(stamped, { key: KEY, readMedia: (m: string) => (m === POSTER ? Buffer.from('another picture') : read(m)) });
    expect(swapped.ok).toBe(false);
    expect(swapped.reason).toMatch(/media changed/);
  });

  it('accepts a chunk-hashed file ({ sha256 }) and gives the same digest as its bytes; a malformed one is null', () => {
    const hex = (s: string) => createHash('sha256').update(s).digest('hex');
    expect(mediaDigest(video, (m: string) => ({ sha256: hex(files[m]) }))).toBe(mediaDigest(video, read));
    expect(mediaDigest(video, () => ({ sha256: 'not-a-hash' }))).toBeNull();
  });
});

describe('an image item is digested and hashed exactly as before video existed', () => {
  // Golden values computed with lib/queue.mjs as it was at c4eb56443, before any video code.
  it('mediaDigest golden vectors', () => {
    expect(mediaDigest({ media: ['/a.png', '/b.png'] }, (p: string) => Buffer.from(p))).toBe('sha256:e1507e1a3cd0ca25485ac210259f27272c46a7ba4d7520bab71638e33772ee2e');
    expect(mediaDigest({ media: [] }, () => null)).toBe('sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    const pointer = 'version https://git-lfs.github.com/spec/v1\noid sha256:' + 'a'.repeat(64) + '\nsize 3\n';
    expect(mediaDigest({ media: ['/social/library/photos/x.jpg'] }, () => Buffer.from(pointer))).toBe('sha256:2042d856337324e3dd00c483ab8a41d3ce593fa6440fb7053cdf364a04ae5df2');
    // A poster path as an ordinary image is one file, not two.
    expect(mediaDigest({ media: [POSTER] }, (p: string) => Buffer.from(p))).toBe(mediaDigest({ media: [POSTER], mediaKind: 'video', posterImage: POSTER }, (p: string) => Buffer.from(p)));
  });

  // Real stamps minted in production by social-tree-approve.yml and already posted.
  describe.each(['timeline-love-story-harry-styles-2026-11-27-ig.json', 'thread-the-proposal-behind-the-data-2026-11-26-x.json', '2026-10-19-fate-of-ophelia-live-debut-ig.json'])('social/posted/%s', (file) => {
    const record = JSON.parse(readFileSync(join(ROOT, 'social', 'posted', file), 'utf8'));
    // The stamp was minted over the LFS pointer a CI checkout holds. A checkout
    // that materialised the photo cannot reproduce it, so that one check is
    // reported as SKIPPED there; the committed fixtures below always assert.
    const holdsPointers = (record.media ?? []).every((m: string) => {
      const local = mediaReader(ROOT, { chunkOverBytes: Infinity })(m);
      return Buffer.isBuffer(local) && isLfsPointerBuffer(local);
    });

    it('the signed contentHash still matches', () => {
      expect(record.approval.v).toBe(4);
      expect(contentHash(record)).toBe(record.approval.contentHash);
    });

    it.skipIf(!holdsPointers)('the signed mediaDigest still matches (checkouts holding LFS pointers)', () => {
      expect(mediaDigest(record, mediaReader(ROOT))).toBe(record.approval.mediaDigest);
    });
  });
});

describe('mediaDigest over committed fixture files, read with the real reader', () => {
  // __fixtures__/media-digest mirrors apps/web/public: two LFS-pointer-style
  // text files (a library photo, a video's poster) and a 44-byte binary
  // stand-in for the video. The digests are literals, so this asserts on every
  // checkout, whatever it holds for the real library. The pointer-style files
  // carry a deliberately non-hex oid: git-lfs refuses to push a blob that
  // parses as a real pointer to an object it does not have.
  const FIXTURE_ROOT = fileURLToPath(new URL('./__fixtures__/media-digest', import.meta.url));
  const PHOTO = '/social/library/photos/fixture-photo.jpg';
  const CARD = '/social/library/video/fixture-card.mp4';
  const CARD_POSTER = '/social/library/video/fixture-card.jpg';
  // Identical under lib/queue.mjs as it was at c4eb56443, before any video code.
  const IMAGE_GOLDEN = 'sha256:47d1fc40871f25cc851bbeb9e517c6d37c7b4d5ec94a35fd953a52918a1ea179';
  const VIDEO_GOLDEN = 'sha256:d4c1faf06cec0e01a664cf05303ed31684b46e125361786c3c247cae9559f051';
  const bytesOf = (m: string) => readFileSync(join(FIXTURE_ROOT, 'apps', 'web', 'public', m));
  const fromFirstPrinciples = (paths: string[]) =>
    `sha256:${createHash('sha256')
      .update(paths.map((p) => `${p}\0${createHash('sha256').update(bytesOf(p)).digest('hex')}\n`).join(''))
      .digest('hex')}`;

  it('the fixtures are what they claim: two pointer-style files and one binary', () => {
    expect(isLfsPointerBuffer(bytesOf(PHOTO))).toBe(true);
    expect(isLfsPointerBuffer(bytesOf(CARD_POSTER))).toBe(true);
    expect(isLfsPointerBuffer(bytesOf(CARD))).toBe(false);
    expect(bytesOf(CARD)).toHaveLength(44);
    expect(bytesOf(CARD).includes(0)).toBe(true);
  });

  it('an image item: one line, the golden digest', () => {
    const item = { media: [PHOTO] };
    expect(mediaDigest(item, mediaReader(FIXTURE_ROOT))).toBe(IMAGE_GOLDEN);
    expect(fromFirstPrinciples([PHOTO])).toBe(IMAGE_GOLDEN);
  });

  it('a video item: the video and then its poster, the golden digest', () => {
    const item = { media: [CARD] };
    expect(isVideoItem(item)).toBe(true);
    expect(mediaDigest(item, mediaReader(FIXTURE_ROOT))).toBe(VIDEO_GOLDEN);
    expect(fromFirstPrinciples([CARD, CARD_POSTER])).toBe(VIDEO_GOLDEN);
    // Chunk-hashed (how a real, large video is read) gives the same digest.
    expect(mediaDigest(item, mediaReader(FIXTURE_ROOT, { chunkOverBytes: 8 }))).toBe(VIDEO_GOLDEN);
    expect(VIDEO_GOLDEN).not.toBe(fromFirstPrinciples([CARD]));
  });

  it('a tree-auto stamp over the fixture video verifies with the real reader', () => {
    const item = { ...video, media: [CARD], videoId: 'fixture-card', posterImage: CARD_POSTER };
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-12-05T00:00:00Z', pr: 7, message: 'run 1', contentHash: contentHash(item), mediaDigest: VIDEO_GOLDEN };
    const stamped = { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } };
    expect(approvalStatus(stamped, { key: KEY, readMedia: mediaReader(FIXTURE_ROOT) })).toEqual({ ok: true, kind: 'tree-auto' });
  });
});

describe('mediaReader', () => {
  it('reads a small file whole, chunk-hashes a large one to the same digest, and returns null for a missing file', () => {
    const root = mkdtempSync(join(tmpdir(), 'media-reader-'));
    try {
      const dir = join(root, 'apps', 'web', 'public', 'social');
      mkdirSync(dir, { recursive: true });
      const big = Buffer.alloc(CHUNK_HASH_OVER_BYTES * 2 + 12345, 7);
      big.writeUInt32LE(0xdeadbeef, CHUNK_HASH_OVER_BYTES + 5);
      writeFileSync(join(dir, 'small.jpg'), 'pointer text');
      writeFileSync(join(dir, 'big.mp4'), big);

      const read = mediaReader(root);
      const whole = mediaReader(root, { chunkOverBytes: Infinity });
      expect(read('/social/missing.mp4')).toBeNull();
      expect(read('/social/small.jpg')).toEqual(Buffer.from('pointer text'));
      expect(read('/social/big.mp4')).toEqual({ sha256: createHash('sha256').update(big).digest('hex') });
      expect(Buffer.isBuffer(whole('/social/big.mp4'))).toBe(true);
      const item = { media: ['/social/big.mp4', '/social/small.jpg'] };
      expect(mediaDigest(item, read)).toBe(mediaDigest(item, whole));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
