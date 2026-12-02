// A video item in the same-picture checks (issue #7318): the poster pre-step
// and the posted-image ledger look at the poster still, never at the .mp4.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { guardImageReuse } from './guard-image-reuse.mjs';
import { buildLedger } from './lib/image-ledger.mjs';

async function picture(seed: number): Promise<Buffer> {
  let state = seed;
  const cells = Buffer.alloc(12 * 12 * 3);
  for (let i = 0; i < cells.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    cells[i] = Math.floor((state / 0xffffffff) * 256);
  }
  return sharp(cells, { raw: { width: 12, height: 12, channels: 3 } }).resize(320, 400, { kernel: 'cubic' }).jpeg().toBuffer();
}

const VIDEO = '/social/library/video/red-card.mp4';
const POSTER = '/social/library/video/red-card.jpg';
const videoRecord = { platform: 'x', campaign: 'video-campaign', scheduledAt: '2026-10-01T00:00:00Z', mediaKind: 'video', videoId: 'red-card', media: [VIDEO], posterImage: POSTER, altText: ['x'] };

describe('guard-image-reuse with a due video item', () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
  });

  async function fixtureRoot(poster: Buffer) {
    const root = mkdtempSync(path.join(tmpdir(), 'guard-video-'));
    roots.push(root);
    for (const d of ['social/queue', 'social/posted', 'apps/web/public/social/library/photos', 'apps/web/public/social/library/video']) mkdirSync(path.join(root, d), { recursive: true });
    writeFileSync(path.join(root, 'social/photo-library.json'), JSON.stringify({ photos: [] }));
    writeFileSync(path.join(root, 'apps/web/public/social/library/photos/posted.jpg'), await picture(41));
    writeFileSync(path.join(root, 'apps/web/public', VIDEO), Buffer.from('not an image: an mp4 the guard must never try to decode'));
    writeFileSync(path.join(root, 'apps/web/public', POSTER), poster);
    writeFileSync(
      path.join(root, 'social/posted/old-ig.json'),
      JSON.stringify({ platform: 'instagram', campaign: 'old', platformPostId: 'P1', postedAt: '2026-09-01T00:00:00Z', media: ['/social/library/photos/posted.jpg'] }),
    );
    writeFileSync(path.join(root, 'social/queue/due-x.json'), JSON.stringify(videoRecord));
    return root;
  }
  const noNetwork = async () => ({ ok: false }) as Response;
  const now = new Date('2026-10-16T00:00:00Z');

  it('passes a video whose poster is a new picture (the .mp4 is not read as an image)', async () => {
    const result = await guardImageReuse({ root: await fixtureRoot(await picture(77)), now, fetchImpl: noNetwork });
    expect(result.problems).toEqual([]);
    expect(result.checked).toBe(1);
  });

  it('holds a video whose poster is a picture that already posted', async () => {
    const result = await guardImageReuse({ root: await fixtureRoot(await sharp(await picture(41)).resize(200).jpeg({ quality: 50 }).toBuffer()), now, fetchImpl: noNetwork });
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain('old-ig.json');
    expect(result.offenders).toEqual(['due-x.json']);
  });

  it('fails closed when the poster cannot be decoded', async () => {
    const result = await guardImageReuse({ root: await fixtureRoot(Buffer.from('corrupt')), now, fetchImpl: noNetwork });
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain(POSTER);
    expect(result.problems[0]).toContain('fail closed');
  });
});

describe('posted-image ledger with a posted video', () => {
  it('records the poster still, never the .mp4, whether the video or its poster went out', async () => {
    const asked: string[] = [];
    const fingerprintOf = async (mediaPath: string) => {
      asked.push(mediaPath);
      return { hash: 'a'.repeat(16), crops: [] };
    };
    const posted = [
      { file: 'a-x.json', data: { ...videoRecord, postedAt: '2026-12-05T23:00:00Z', platformPostId: '1' } },
      { file: 'b-ig.json', data: { ...videoRecord, platform: 'instagram', postedAt: '2026-12-05T23:00:00Z', platformPostId: '2', fallback: 'poster', fallbackReason: 'video-disabled' } },
      { file: 'c-ig.json', data: { platform: 'instagram', media: ['/social/library/photos/p.jpg'], postedAt: '2026-12-04T23:00:00Z', platformPostId: '3' } },
    ];
    const { entries, unresolved } = await buildLedger(posted, [], fingerprintOf);
    expect(unresolved).toEqual([]);
    expect(entries.map((e) => `${e.post} ${e.file}`)).toEqual([`a-x.json ${POSTER}`, `b-ig.json ${POSTER}`, 'c-ig.json /social/library/photos/p.jpg']);
    expect(asked).not.toContain(VIDEO);
  });
});
