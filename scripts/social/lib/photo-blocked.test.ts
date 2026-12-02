import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assignBeatPhotos, buildPhotoLedger, eraAvailability } from './photo-ledger.mjs';
import { isBlockedPhotoEntry, isUnshippablePhotoEntry, selectSocialPhoto, validatePhotoEntry } from './photo-library.mjs';
import { validatePhotoInventoryBinding } from './queue-schema.mjs';
import { validatePhotoLibrary } from '../validate-queue.mjs';

const REASON = 'Not Taylor Swift: a street performer singing her songs.';
const photo = (id: string, extra = {}) => ({
  id,
  mediaPath: `/social/library/photos/${id}.jpg`,
  credit: 'A Photographer (CC BY 2.0), via Wikimedia Commons',
  source: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
  alt: 'Taylor Swift singing into a microphone in a red sequined dress on a dark stage.',
  tags: ['fan-photo', 'red'],
  ...extra,
});
const draftFor = (entry: ReturnType<typeof photo>) => ({
  mediaKind: 'photo',
  photoId: entry.id,
  media: [entry.mediaPath],
  mediaCredit: entry.credit,
  mediaSource: entry.source,
  altText: [entry.alt],
});
const realLibrary = JSON.parse(readFileSync('social/photo-library.json', 'utf8')).photos;

describe('a blocked library photo', () => {
  const open = photo('open');
  const blocked = photo('blocked', { blocked: REASON });

  it('is blocked only by a written reason', () => {
    expect(isBlockedPhotoEntry(blocked)).toBe(true);
    expect(isUnshippablePhotoEntry(blocked)).toBe(true);
    expect(isBlockedPhotoEntry(open)).toBe(false);
    expect(isUnshippablePhotoEntry(open)).toBe(false);
    expect(validatePhotoEntry(blocked)).toEqual([]);
    for (const bad of ['', '   ', true, 1, null]) {
      expect(isBlockedPhotoEntry(photo('x', { blocked: bad }))).toBe(false);
      expect(validatePhotoEntry(photo('x', { blocked: bad }))).toEqual([expect.stringContaining('blocked, if present, must be a non-blank string')]);
    }
  });

  it('is never in the draw pool, never assigned to a beat and never counted for its era', () => {
    const library = [blocked, open];
    const ledger = buildPhotoLedger(library, {});
    expect(ledger.eligible.map((e) => e.id)).toEqual(['open']);
    expect(ledger.total).toBe(1);
    expect(ledger.byId.has('blocked')).toBe(true);
    const beats = assignBeatPhotos([{ date: '2026-12-03', hintId: 'blocked' }, { date: '2026-12-04' }], ledger);
    expect(beats.map((b) => b.photo?.photoId ?? null)).toEqual(['open', null]);
    expect(eraAvailability(library, ledger).red).toMatchObject({ total: 1, unused: 1 });
    expect(eraAvailability([blocked], buildPhotoLedger([blocked], {})).red).toMatchObject({ total: 0, exhausted: true, next: null });
  });

  it('is never selected by select-photo, even when it is the only photo', () => {
    expect(selectSocialPhoto([blocked, open])?.id).toBe('open');
    expect(selectSocialPhoto([blocked], [], { requiredTags: ['red'] })).toBeNull();
    expect(selectSocialPhoto([blocked])).toBeNull();
  });

  it('fails a draft bound to it, quoting the reason', () => {
    expect(validatePhotoInventoryBinding(draftFor(open), [open, blocked])).toEqual([]);
    expect(validatePhotoInventoryBinding(draftFor(blocked), [open, blocked])).toEqual([`photoId: "blocked" is blocked in social/photo-library.json and can never be posted — ${REASON}`]);
  });

  it('must block its padded variants too', () => {
    const facts = { sha256: 'a'.repeat(64), width: 1080, height: 1350, bytes: 1000 };
    const original = { ...blocked, ...facts };
    const variant = { ...photo('blocked-ig45', { variantOf: 'blocked' }), ...facts };
    expect(validatePhotoLibrary([original, variant])).toEqual(['blocked-ig45: variantOf blocked is blocked — copy its "blocked" reason onto this variant']);
    expect(validatePhotoLibrary([original, { ...variant, blocked: REASON }])).toEqual([]);
    expect(buildPhotoLedger([original, { ...variant, blocked: REASON }], {}).eligible).toEqual([]);
  });
});

describe('the committed library', () => {
  const blockedIds = realLibrary.filter(isBlockedPhotoEntry).map((p: { id: string }) => p.id);

  it('keeps the street-performer photo blocked', () => {
    expect(blockedIds).toContain('openverse-e51314e1-fffc-49f0-bdb3-d883fe6d377c');
  });

  it('keeps one copy of each duplicated picture drawable-or-posted and blocks the other', () => {
    for (const [extra, kept] of [
      ['wikimedia-159659787', 'wikimedia-164040643'],
      ['press-63519364550f', 'press-6314039cf1a1'],
      ['site-lover-5fc2553a8c', 'site-folklore-096c7dd6c6'],
    ]) {
      expect(blockedIds).toContain(extra);
      expect(blockedIds).not.toContain(kept);
    }
  });

  it('offers no blocked photo and gives every block a real reason', () => {
    const offered = new Set(buildPhotoLedger(realLibrary, {}).eligible.map((e: { id: string }) => e.id));
    expect(blockedIds.filter((id: string) => offered.has(id))).toEqual([]);
    for (const entry of realLibrary.filter(isBlockedPhotoEntry)) expect(entry.blocked.length, entry.id).toBeGreaterThanOrEqual(40);
    expect(validatePhotoLibrary(realLibrary)).toEqual([]);
  });
});
