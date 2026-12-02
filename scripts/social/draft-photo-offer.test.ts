// #7275: the pre-compute must not offer Tree a photo check-drafts will then
// reject as the same picture as an already posted image (#5990).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- plain .mjs without type declarations
import { buildInputsWithoutPostedRepeats, offeredPhotoPicks } from './lib/draft-photo-offer.mjs';
// @ts-expect-error -- plain .mjs without type declarations
import { buildDraftInputs } from './lib/draft-inputs.mjs';

let engineMissing = false;
vi.mock('./lib/image-fingerprint.mjs', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('./lib/image-fingerprint.mjs');
  return { ...actual, fingerprintEngineMissing: async () => engineMissing };
});
// Imported after the mock so withoutPostedRepeats sees the stubbed engine check.
// @ts-expect-error -- plain .mjs without type declarations
const { withoutPostedRepeats } = await import('./prepare-draft-inputs.mjs');

/** Deterministic pseudo-photo, as in image-reuse.test.ts. */
async function picture(seed: number, width = 320, height = 240): Promise<Buffer> {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
  const cells = Buffer.alloc(12 * 12 * 3);
  for (let i = 0; i < cells.length; i += 1) cells[i] = Math.floor(next() * 256);
  return sharp(cells, { raw: { width: 12, height: 12, channels: 3 } }).resize(width, height, { kernel: 'cubic' }).png().toBuffer();
}

const CALENDAR = `# Social calendar

## 2026-12-02 (Wed) — Blank Spaces timeline
- **23:00Z** the beat
`;

const photo = (id: string) => ({
  id, mediaPath: `/social/library/photos/${id}.jpg`, credit: 'Real Person (CC BY 2.0)',
  source: `https://commons.wikimedia.org/wiki/File:${id}`, alt: `alt ${id}`, tags: ['fan-photo'], width: 320, height: 240,
});

const roots: string[] = [];
afterEach(() => {
  engineMissing = false;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/**
 * A checkout holding two photos that are the SAME picture under different
 * library ids (the reported pair: posted wikimedia-22985343 on 11-22, offered
 * wikimedia-22985355 on 12-02) plus one unrelated photo.
 */
async function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'offer-'));
  roots.push(root);
  const dir = path.join(root, 'apps', 'web', 'public', 'social', 'library', 'photos');
  mkdirSync(dir, { recursive: true });
  const same = await picture(42);
  writeFileSync(path.join(dir, 'wikimedia-22985343.jpg'), await sharp(same).jpeg({ quality: 92 }).toBuffer());
  // The second shot: the same frame, re-encoded and resized — a different file, the same picture.
  writeFileSync(path.join(dir, 'wikimedia-22985355.jpg'), await sharp(same).resize(260).jpeg({ quality: 55 }).toBuffer());
  writeFileSync(path.join(dir, 'zz-unrelated-1.jpg'), await sharp(await picture(7)).jpeg().toBuffer());
  const library = [photo('wikimedia-22985343'), photo('wikimedia-22985355'), photo('zz-unrelated-1')];
  const posted = [{
    ref: 'posted/2026-11-22-gma-red-ig.json',
    data: { platform: 'instagram', photoId: 'wikimedia-22985343', media: ['/social/library/photos/wikimedia-22985343.jpg'], postedAt: '2026-11-22T23:00:00Z', body: 'b', why: 'w' },
  }];
  const warnings: string[] = [];
  const data = {
    now: '2026-12-02T11:00:00Z', library, calendarMd: CALENDAR, lessonsMd: '', posted, queue: [],
    openDrafts: [], closedPrs: [], intents: [], intakeIssues: [], warnings,
  };
  return { root, data, warnings };
}

describe('offered-photo same-picture filter', () => {
  it('still offers the second shot of a posted frame before the filter runs (the bug)', async () => {
    const { data } = await fixture();
    expect(buildDraftInputs(data).beats[0].photo.photoId).toBe('wikimedia-22985355');
  });

  it('never offers a library photo that fingerprint-matches an already posted image', async () => {
    const { root, data, warnings } = await fixture();
    const { inputs } = await withoutPostedRepeats(data, { root });
    expect(inputs.beats[0].photo.photoId).toBe('zz-unrelated-1');
    expect(inputs.eventPhoto).toBeNull(); // the pool held exactly one offerable photo
    expect(inputs.photos.samePictureAsPosted).toEqual(['wikimedia-22985355']);
    expect(inputs.photos.neverUsed).toBe(1);
    expect(warnings).toEqual([]);
  });

  it('warns and still offers photos when the fingerprinter (sharp) is not installed', async () => {
    engineMissing = true;
    const { root, data } = await fixture();
    const { inputs } = await withoutPostedRepeats(data, { root });
    expect(inputs.beats[0].photo.photoId).toBe('wikimedia-22985355');
    expect(inputs.warnings.join(' ')).toContain('sharp');
    expect(inputs.photos.samePictureAsPosted).toEqual([]);
  });

  it('leaves an offer whose bytes cannot be fingerprinted on the table, and says so', async () => {
    const { root, data } = await fixture();
    const { inputs } = await withoutPostedRepeats(data, { root, fingerprintOf: async () => null });
    expect(inputs.beats[0].photo.photoId).toBe('wikimedia-22985355');
    expect(inputs.warnings.join(' ')).toContain('could not be fingerprinted');
  });

  it('skips the check on --no-image-check, and warns that it did', async () => {
    const { root, data } = await fixture();
    const { inputs } = await withoutPostedRepeats(data, { root, skip: true });
    expect(inputs.beats[0].photo.photoId).toBe('wikimedia-22985355');
    expect(inputs.warnings.join(' ')).toContain('--no-image-check');
  });
});

describe('the offered set', () => {
  const library = ['a-1', 'b-2', 'c-3', 'd-4'].map(photo);
  const data = {
    now: '2026-12-02T11:00:00Z', library, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [],
    openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };

  it('is every photo the model is handed: each beat, the event spare and each era next, once', () => {
    const picks = offeredPhotoPicks(buildDraftInputs(data));
    const ids = picks.map((p: { photoId: string }) => p.photoId);
    expect(ids).toContain(ids[0]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(picks.every((p: { media: string[] }) => p.media.length === 1)).toBe(true);
  });

  it('re-assembles until an offer survives, fingerprinting each candidate only once', async () => {
    const calls: string[] = [];
    const repeats = new Set(['a-1', 'b-2']);
    const { inputs, dropped, exhausted } = await buildInputsWithoutPostedRepeats(data, {
      isSamePicture: async (pick: { photoId: string }) => {
        calls.push(pick.photoId);
        return { match: repeats.has(pick.photoId) ? { post: 'p.json', file: 'f.jpg' } : null, unreadable: false };
      },
    });
    expect(inputs.beats[0].photo.photoId).toBe('c-3');
    expect(dropped.map((d: { photoId: string }) => d.photoId).sort()).toEqual(['a-1', 'b-2']);
    expect(exhausted).toBe(false);
    expect(calls.length).toBe(new Set(calls).size);
  });

  it('reports exhausted rather than looping when every replacement is also a repeat', async () => {
    const { dropped, exhausted } = await buildInputsWithoutPostedRepeats(
      data,
      { isSamePicture: async () => ({ match: { post: 'p.json', file: 'f.jpg' }, unreadable: false }), maxRounds: 2 },
    );
    expect(exhausted).toBe(true);
    expect(dropped.length).toBeGreaterThan(0);
  });
});
