// A draft must not be held as "the same post again" as a draft that will never go out: the refused daily pair of
// #7850 sat open for 71 hours, blocking anything on the same story, and on 2026-12-20 the reel of #7916 cleared every
// score and was then held against a carousel draft that could no longer post. The bar itself is untouched: everything that can still post,
// and everything that did post, is compared exactly as before.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { peerContext } from './judge-drafts.mjs';
import { bodyHash } from './lib/judge-rubric.mjs';
import { cannotPostAsItStands } from './lib/live-drafts.mjs';
import { findDuplicate } from './lib/peer-review.mjs';
import { EVERGREEN_WAIT_DAYS, judgedContent } from './lib/reel-item.mjs';

const NOW = Date.parse('2026-12-20T15:00:00Z');
const LINK = 'longlivets.com/?item=vault-fearless-eleven-weeks';
const passing = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} };
const record = (item: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  model: 'claude-opus-5-5', sig: 'a'.repeat(64), at: '2026-12-19T11:10:00Z', bodyHash: bodyHash(judgedContent(item)),
  scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, review: passing, ...over,
});
const caption = (over: Record<string, unknown> = {}) => ({ platform: 'x', campaign: 'other:story', scheduledAt: '2026-12-20T22:00:00Z', body: `eleven weeks at no. 1 and she walked right back in ${LINK}`, critique: {}, ...over });
const judged = (item: Record<string, unknown>, over: Record<string, unknown> = {}) => ({ ...item, critique: { judge: record(item, over) } });
const mine = { platform: 'instagram', campaign: 'mine:story', scheduledAt: '2026-12-21T17:00:00Z', body: `i still cannot get over the fearless chart run ${LINK}` };

describe('cannotPostAsItStands', () => {
  it('is false for a draft that is waiting for the judge, and for one that passed', () => {
    expect(cannotPostAsItStands(caption(), NOW)).toBe(false);
    expect(cannotPostAsItStands(judged(caption()), NOW)).toBe(false);
  });

  it('is true for a draft the judge finally refused, on a score or on a peer check', () => {
    expect(cannotPostAsItStands(judged(caption(), { scores: { onVoice: 3, specific: 4, formula: 4, notEmbarrassed: 4 } }), NOW)).toBe(true);
    expect(cannotPostAsItStands(judged(caption(), { review: { ...passing, engaging: 3 } }), NOW)).toBe(true);
  });

  it('is false while the refusal is not final: unsigned, an older body, or already approved by a person', () => {
    const low = { scores: { onVoice: 3, specific: 4, formula: 4, notEmbarrassed: 4 } };
    expect(cannotPostAsItStands(judged(caption(), { ...low, sig: '' }), NOW)).toBe(false);
    expect(cannotPostAsItStands({ ...judged(caption(), low), body: 'a new body, pushed after the verdict' }, NOW)).toBe(false);
    expect(cannotPostAsItStands({ ...judged(caption(), low), approval: { at: '2026-12-20T14:00:00Z' } }, NOW)).toBe(false);
  });

  it('is true past the deadline: 48 hours for a caption, the piece\'s own deadline for a reel', () => {
    expect(cannotPostAsItStands(caption({ scheduledAt: '2026-12-18T14:00:00Z' }), NOW)).toBe(true);
    expect(cannotPostAsItStands(caption({ scheduledAt: '2026-12-21T22:00:00Z', approval: { at: '2026-12-18T14:00:00Z' } }), NOW)).toBe(true);
    const reel = { mediaKind: 'reel', timing: 'evergreen', scheduledAt: '2026-12-17T17:00:00Z', body: 'b', video: { sha256: 'v' }, onScreenText: [], sources: [] };
    expect(cannotPostAsItStands(reel, NOW)).toBe(false); // three days in: an evergreen piece still waits for a slot
    expect(cannotPostAsItStands(reel, Date.parse(reel.scheduledAt) + EVERGREEN_WAIT_DAYS * 86_400_000)).toBe(true);
    expect(cannotPostAsItStands({ ...reel, timing: 'news' }, NOW)).toBe(true);
  });

  it('never guesses on a draft it cannot read', () => {
    expect(cannotPostAsItStands(null, NOW)).toBe(false);
    expect(cannotPostAsItStands({ body: 'no date at all' }, NOW)).toBe(false);
  });
});

describe('the duplicate check against other open drafts', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'dead-drafts-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  for (const d of ['posted', 'queue']) mkdirSync(path.join(root, 'social', d), { recursive: true });
  writeFileSync(path.join(root, 'social', 'posted', 'old.json'), JSON.stringify({ platform: 'x', body: 'something else entirely', postedAt: '2026-12-01T17:00:00Z' }));
  const check = (other: Record<string, unknown>) => {
    const ctx = peerContext({ root, others: [{ name: 'other-x', item: other }], files: [], now: NOW });
    return { ctx, hit: findDuplicate(mine, { ...ctx, now: NOW, name: 'mine-ig' }).hit };
  };

  it('still holds a draft that tells the same story as a live draft in another PR', () => {
    expect(check(judged(caption())).hit).toMatch(/same source "vault-fearless-eleven-weeks" as queued other-x/);
    expect(check(caption()).hit).toMatch(/same source/); // not judged yet: it may still pass
  });

  it('does not hold it against a draft the judge refused, and names what it left out', () => {
    const { ctx, hit } = check(judged(caption(), { review: { ...passing, voice: 3 } }));
    expect(hit).toBeNull();
    expect(ctx.dead).toEqual(['other-x']);
    expect(ctx.queued).toEqual([]);
  });

  it('does not hold it against a draft whose posting window is over', () => {
    expect(check(caption({ scheduledAt: '2026-12-17T17:00:00Z' })).hit).toBeNull();
  });

  it('still holds it against what was posted, however the other drafts stand', () => {
    const posted = [{ platform: 'x', body: `the fearless run ${LINK}`, postedAt: '2026-12-10T17:00:00Z' }];
    expect(findDuplicate(mine, { posted, queued: [], now: NOW, name: 'mine-ig' }).hit).toMatch(/same source .* as posted x post of 2026-12-10/);
  });
});
