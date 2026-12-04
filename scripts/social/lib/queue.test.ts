import { describe, expect, it } from 'vitest';
import {
  isDue,
  sanitizeLastError,
  withFailureMetadata,
  isValidScheduledAt,
  selectDuePosts,
  summarizeQueueStatus,
  utcDateOnly,
  isGenericEraArt,
  repeatsRecentIgMedia,
  eraArtGuardReason,
  isStaleDue,
  isStaleApproved,
  recentInstagramPosts,
  countPostedToday,
  countNewsPostedToday,
  isNewsExtra,
  MAX_NEWS_POSTS_PER_PLATFORM_PER_DAY,
  bodyHash,
  findPostedDuplicate,
  missingCredsFor,
  needsMediaPreflight,
  mediaUrlsFor,
  MAX_POSTS_PER_RUN,
  MAX_POSTS_PER_PLATFORM_PER_DAY,
  contentHash,
  contentHashPayload,
  approvalSigPayload,
  approvalStatus,
  mediaDigest,
  signApproval,
  verifyApprovalSig,
} from './queue.mjs';

const now = new Date('2026-07-17T20:00:00Z');

function item(overrides = {}) {
  return {
    platform: 'x',
    body: 'hello',
    scheduledAt: '2026-07-17T18:00:00Z',
    approvedBy: 'joey',
    approvedAt: '2026-07-17T17:00:00Z',
    ...overrides,
  };
}

describe('isValidScheduledAt', () => {
  it('is true for a real ISO timestamp', () => {
    expect(isValidScheduledAt(item())).toBe(true);
  });

  it('is false for a missing scheduledAt', () => {
    expect(isValidScheduledAt({ platform: 'x', body: 'hi' })).toBe(false);
  });

  it('is false for a malformed scheduledAt string', () => {
    expect(isValidScheduledAt(item({ scheduledAt: 'not-a-date' }))).toBe(false);
    expect(isValidScheduledAt(item({ scheduledAt: 'TBD' }))).toBe(false);
  });

  it('is false for null/undefined item', () => {
    expect(isValidScheduledAt(null)).toBe(false);
    expect(isValidScheduledAt(undefined)).toBe(false);
  });
});

describe('isDue', () => {
  // Approval stopped gating posting 2026-07-25 (see docs/decisions.md).
  it('does not require an approval', () => {
    expect(isDue(item({ approvedBy: undefined, approvedAt: undefined }), now)).toBe(true);
  });

  it('is false when scheduled in the future', () => {
    expect(isDue(item({ scheduledAt: '2026-07-18T00:00:00Z' }), now)).toBe(false);
  });

  it('is true when due', () => {
    expect(isDue(item(), now)).toBe(true);
  });

  // Regression: a malformed scheduledAt used to feed NaN into this
  // comparison, which is always false — meaning the item was never "due"
  // (and never "stale" either), so it just sat in the queue invisibly
  // forever. isValidScheduledAt() must be checked upstream before this.
  it('is false (not true!) for an invalid scheduledAt — never silently "due"', () => {
    expect(isDue(item({ scheduledAt: 'garbage' }), now)).toBe(false);
  });
});

describe('selectDuePosts', () => {
  // These two exercise due-ness filtering and ordering, so they pass
  // Infinity: the default cap is a pacing floor (see MAX_POSTS_PER_RUN) and
  // would otherwise truncate the very thing being asserted. Each due item
  // gets its own platform label so the (now much lower, since 2026-08-26)
  // per-platform daily budget doesn't ALSO truncate them — that cap is
  // covered separately below and isn't what these two are testing.
  it('excludes not-yet-due items but keeps unapproved ones', () => {
    const items = [
      item({ approvedBy: undefined, platform: 'p1' }),
      item({ scheduledAt: '2099-01-01T00:00:00Z' }),
      item({ platform: 'p2' }),
    ];
    expect(selectDuePosts(items, now, new Map(), Infinity)).toHaveLength(2);
  });

  it('orders by scheduledAt ascending', () => {
    const later = item({ scheduledAt: '2026-07-17T19:00:00Z', body: 'later', platform: 'p1' });
    const earlier = item({ scheduledAt: '2026-07-17T10:00:00Z', body: 'earlier', platform: 'p2' });
    const selected = selectDuePosts([later, earlier], now, new Map(), Infinity);
    expect(selected.map((i) => i.body)).toEqual(['earlier', 'later']);
  });

  it('caps at MAX_POSTS_PER_RUN', () => {
    const items = Array.from({ length: MAX_POSTS_PER_RUN + 3 }, (_, i) => item({ body: `${i}` }));
    expect(selectDuePosts(items, now, new Map())).toHaveLength(MAX_POSTS_PER_RUN);
  });

  // Regression: 2026-08-26, four appearance-discovery X drafts scheduled
  // within 3.6 seconds of each other all published in the SAME run, 1.2s
  // apart on the live timeline. The per-run cap is the only thing that
  // paces a batch that lands already-overdue, so it must stay at 1 — the
  // 30-minute run interval is then the floor on spacing between two posts.
  it('never selects more than one post in a single run by default', () => {
    expect(MAX_POSTS_PER_RUN).toBe(1);
    const burst = Array.from({ length: 4 }, (_, i) => item({ platform: 'x', body: `${i}`, scheduledAt: `2026-07-17T09:07:4${i}.000Z` }));
    expect(selectDuePosts(burst, now, new Map())).toHaveLength(1);
  });

  it('respects the per-platform daily budget already used', () => {
    const items = [item({ platform: 'x' }), item({ platform: 'instagram' })];
    const postedToday = new Map([['x', MAX_POSTS_PER_PLATFORM_PER_DAY]]);
    const selected = selectDuePosts(items, now, postedToday);
    expect(selected).toHaveLength(1);
    expect(selected[0].platform).toBe('instagram');
  });

  // Regression: 10 -> 1 on 2026-08-26 (Joey, issue #3373: "roughly once a
  // day" is the real target). Combined with mandatory pairing and
  // MAX_POSTS_PER_RUN=1, this is what actually bounds a calendar day to one
  // campaign (one X post + its mandatory Instagram sibling) per platform.
  it('caps the daily per-platform budget at 1', () => {
    expect(MAX_POSTS_PER_PLATFORM_PER_DAY).toBe(1);
    const items = [item({ platform: 'x', body: 'a' }), item({ platform: 'x', body: 'b' })];
    const postedToday = new Map([['x', 1]]);
    expect(selectDuePosts(items, now, postedToday)).toHaveLength(0);
  });

  it('an explicit maxPerRun overrides the default cap (post-queue.mjs passes Infinity)', () => {
    // Distinct platform per item so the per-platform daily budget (1, since
    // 2026-08-26) doesn't also cap selection — this test is isolating
    // maxPerRun's override behavior, not the daily budget (covered above).
    const items = Array.from({ length: MAX_POSTS_PER_RUN + 3 }, (_, i) => item({ body: `${i}`, platform: `p${i}` }));
    expect(selectDuePosts(items, now, new Map(), Infinity)).toHaveLength(items.length);
    expect(selectDuePosts(items, now, new Map(), 1)).toHaveLength(1);
  });

  // Regression (codex review round 2, kanban t_bac31b1a-followup): pass 2's
  // solo fallback used to let ONE sibling of an incomplete pair through
  // alone whenever the OTHER sibling couldn't be selected — here, because
  // its platform's daily budget was already spent. That is the exact
  // single-platform-publication outcome mandatory pairing exists to
  // prevent, just moved from drafting time to poster-selection time.
  it('defers BOTH siblings of a campaign pair when one platform\'s daily budget is already spent, rather than letting the other post alone', () => {
    const items = [
      item({ platform: 'x', campaign: 'appearance:v', body: 'x-half' }),
      item({ platform: 'instagram', campaign: 'appearance:v', body: 'ig-half' }),
    ];
    const postedToday = new Map([['x', MAX_POSTS_PER_PLATFORM_PER_DAY]]); // x's daily slot already used
    const selected = selectDuePosts(items, now, postedToday, Infinity);
    expect(selected).toEqual([]);
  });

  // A campaign item whose sibling has ALREADY posted (in an earlier run) is
  // not "incomplete" in the sense above — it's a lone retry of the
  // remaining half, and must still be solo-selectable so a genuinely
  // finished pair's straggler isn't stranded forever.
  it('still selects a lone campaign item whose sibling is not in the queue at all (already posted earlier)', () => {
    const items = [item({ platform: 'x', campaign: 'appearance:v', body: 'lone-retry' })];
    const selected = selectDuePosts(items, now, new Map(), Infinity);
    expect(selected).toHaveLength(1);
  });
});

describe('utcDateOnly', () => {
  it('extracts the UTC calendar date', () => {
    expect(utcDateOnly('2026-07-17T23:59:00Z')).toBe('2026-07-17');
  });
});

describe('isGenericEraArt', () => {
  it('matches an era-cover path', () => {
    expect(isGenericEraArt('/eras/tloas.png')).toBe(true);
    expect(isGenericEraArt('/eras/the-life-of-a-showgirl.png')).toBe(true);
  });

  it('does not match a dedicated photo path', () => {
    expect(isGenericEraArt('/social/2026-08-06-haim-cameo.png')).toBe(false);
  });

  it('does not match non-string/undefined media', () => {
    expect(isGenericEraArt(undefined)).toBe(false);
    expect(isGenericEraArt(42)).toBe(false);
  });
});

describe('repeatsRecentIgMedia', () => {
  const posted = (media, postedAt) => ({ platform: 'instagram', media: [media], postedAt });

  it('flags a media path that appears in the recent posted list', () => {
    const recent = [posted('/social/2026-08-01-thing.png', '2026-08-01T00:00:00Z')];
    expect(repeatsRecentIgMedia('/social/2026-08-01-thing.png', recent)).toBe(true);
  });

  it('does not flag a path that has not recently been used', () => {
    const recent = [posted('/social/2026-08-01-thing.png', '2026-08-01T00:00:00Z')];
    expect(repeatsRecentIgMedia('/social/other.png', recent)).toBe(false);
  });

  it('only looks back `lookback` items, oldest dropped first', () => {
    const recent = [posted('/eras/tloas.png', '2026-07-01T00:00:00Z'), posted('/eras/folklore.png', '2026-08-01T00:00:00Z')];
    expect(repeatsRecentIgMedia('/eras/tloas.png', recent, 1)).toBe(false);
    expect(repeatsRecentIgMedia('/eras/folklore.png', recent, 1)).toBe(true);
  });

  it('is false for an empty/undefined media path', () => {
    expect(repeatsRecentIgMedia(undefined, [])).toBe(false);
    expect(repeatsRecentIgMedia('', [])).toBe(false);
  });
});

describe('eraArtGuardReason', () => {
  const igItem = (media, extra = {}) => ({ platform: 'instagram', media: [media], ...extra });
  const posted = (media, postedAt) => ({ platform: 'instagram', media: [media], postedAt });

  it('passes a real (non-era-art) photo, declared or not, however often reused', () => {
    const recent = [posted('/social/2026-08-01-thing.png', '2026-08-01T00:00:00Z')];
    expect(eraArtGuardReason(igItem('/social/2026-08-01-thing.png'), recent)).toBeNull();
  });

  // 2026-08-12 (the Taylor-photo standard, PR #2043): era art is banned
  // OUTRIGHT at post time — declared, undeclared, fresh, or repeated. The
  // old declared-fallback path is the loophole that produced 17/17 era-tile
  // IG posts, so there is deliberately no way back through this guard.
  it('blocks era art with no mediaKind tag, even if never used before', () => {
    const reason = eraArtGuardReason(igItem('/eras/red.png'), []);
    expect(reason).not.toBeNull();
    expect(reason).toMatch(/banned outright/i);
  });

  it('blocks DECLARED era art too — the declared-fallback loophole is closed', () => {
    const recent = [posted('/eras/folklore.png', '2026-08-01T00:00:00Z')];
    const reason = eraArtGuardReason(igItem('/eras/red.png', { mediaKind: 'era-art' }), recent);
    expect(reason).not.toBeNull();
    expect(reason).toMatch(/banned outright/i);
  });

  it('blocks era art anywhere in the media array, not just the tile', () => {
    const item = { platform: 'instagram', media: ['/social/library/photos/taylor-debut-cma-2006.jpg', '/eras/red.png'] };
    expect(eraArtGuardReason(item, [])).not.toBeNull();
  });

  it('applies to X items with era-art media too, not just Instagram', () => {
    const reason = eraArtGuardReason({ platform: 'x', media: ['/eras/red.png'] }, []);
    expect(reason).not.toBeNull();
  });

  it('is null when the item has no media at all', () => {
    expect(eraArtGuardReason({ platform: 'x', body: 'hello' }, [])).toBeNull();
  });
});

describe('isStaleDue', () => {
  const now = new Date('2026-08-11T12:00:00Z');

  it('is false just under the 48h threshold', () => {
    expect(isStaleDue({ scheduledAt: '2026-08-09T13:00:00Z' }, now)).toBe(false);
  });

  it('is true at/over the 48h threshold', () => {
    expect(isStaleDue({ scheduledAt: '2026-08-09T12:00:00Z' }, now)).toBe(true);
    expect(isStaleDue({ scheduledAt: '2026-08-01T00:00:00Z' }, now)).toBe(true);
  });

  it('respects a custom maxAgeHours', () => {
    expect(isStaleDue({ scheduledAt: '2026-08-11T11:00:00Z' }, now, 2)).toBe(false);
    expect(isStaleDue({ scheduledAt: '2026-08-11T09:00:00Z' }, now, 2)).toBe(true);
  });

  it('is false for an item not yet due (future scheduledAt)', () => {
    expect(isStaleDue({ scheduledAt: '2099-01-01T00:00:00Z' }, now)).toBe(false);
  });
});

describe('isStaleApproved', () => {
  const now = new Date('2026-08-11T12:00:00Z');

  it('is false just under the 48h threshold, measured from approval.at', () => {
    expect(isStaleApproved({ approval: { at: '2026-08-09T13:00:00Z' } }, now)).toBe(false);
  });

  it('is true at/over the 48h threshold, measured from approval.at', () => {
    expect(isStaleApproved({ approval: { at: '2026-08-09T12:00:00Z' } }, now)).toBe(true);
    expect(isStaleApproved({ approval: { at: '2026-08-01T00:00:00Z' } }, now)).toBe(true);
  });

  it('respects a custom maxAgeHours', () => {
    expect(isStaleApproved({ approval: { at: '2026-08-11T11:00:00Z' } }, now, 2)).toBe(false);
    expect(isStaleApproved({ approval: { at: '2026-08-11T09:00:00Z' } }, now, 2)).toBe(true);
  });

  it('ignores scheduledAt entirely — a long-overdue schedule with a recent approval is not stale', () => {
    expect(isStaleApproved({ scheduledAt: '2020-01-01T00:00:00Z', approval: { at: '2026-08-11T11:59:00Z' } }, now)).toBe(false);
  });

  it('a due-but-recent schedule with a stale approval IS stale', () => {
    expect(isStaleApproved({ scheduledAt: '2026-08-11T11:59:00Z', approval: { at: '2026-08-01T00:00:00Z' } }, now)).toBe(true);
  });
});

describe('summarizeQueueStatus', () => {
  it('is all zeros for an empty queue', () => {
    expect(summarizeQueueStatus([], now)).toEqual({ total: 0, scheduled: 0, due: 0, awaitingApproval: 0 });
  });

  it('splits still-scheduled from due, regardless of approval', () => {
    const items = [item(), item({ approvedBy: undefined, approvedAt: undefined }), item({ scheduledAt: '2099-01-01T00:00:00Z' })];
    expect(summarizeQueueStatus(items, now)).toEqual({ total: 3, scheduled: 1, due: 2, awaitingApproval: 0 });
  });
});

describe('recentInstagramPosts', () => {
  const posted = (media, postedAt, platform = 'instagram') => ({ platform, media: [media], postedAt });

  it('filters to Instagram only and sorts oldest-to-newest', () => {
    const all = [
      posted('/eras/red.png', '2026-08-02T00:00:00Z'),
      posted('/eras/lover.png', '2026-08-01T00:00:00Z', 'x'),
      posted('/eras/folklore.png', '2026-08-01T00:00:00Z'),
    ];
    expect(recentInstagramPosts(all).map((p) => p.media[0])).toEqual(['/eras/folklore.png', '/eras/red.png']);
  });

  it('respects the `n` cutoff, dropping the oldest first', () => {
    const all = [posted('/a.png', '2026-08-01T00:00:00Z'), posted('/b.png', '2026-08-02T00:00:00Z'), posted('/c.png', '2026-08-03T00:00:00Z')];
    expect(recentInstagramPosts(all, 2).map((p) => p.media[0])).toEqual(['/b.png', '/c.png']);
  });
});

describe('countPostedToday', () => {
  const now = new Date('2026-08-11T20:00:00Z');

  it('counts only items posted on the same UTC day, per platform', () => {
    const all = [
      { platform: 'x', postedAt: '2026-08-11T01:00:00Z' },
      { platform: 'x', postedAt: '2026-08-11T05:00:00Z' },
      { platform: 'instagram', postedAt: '2026-08-11T10:00:00Z' },
      { platform: 'x', postedAt: '2026-08-10T23:59:00Z' }, // yesterday, excluded
    ];
    const counts = countPostedToday(all, now);
    expect(counts.get('x')).toBe(2);
    expect(counts.get('instagram')).toBe(1);
  });

  it('is an empty map for no posted items', () => {
    expect(countPostedToday([], now).size).toBe(0);
  });
});

describe('bodyHash', () => {
  it('is stable for the same text', () => {
    expect(bodyHash('hello world')).toBe(bodyHash('hello world'));
  });

  it('differs for different text', () => {
    expect(bodyHash('hello world')).not.toBe(bodyHash('hello world!'));
  });

  it('handles undefined/null without throwing', () => {
    expect(() => bodyHash(undefined)).not.toThrow();
    expect(bodyHash(undefined)).toBe(bodyHash(null));
  });
});

describe('findPostedDuplicate', () => {
  it('finds a match by same platform + same campaign', () => {
    const posted = [{ platform: 'x', campaign: 'launch-day', body: 'original text', url: 'https://x.com/1' }];
    const dup = findPostedDuplicate({ platform: 'x', campaign: 'launch-day', body: 'different rewording' }, posted);
    expect(dup).toBeDefined();
    expect(dup!.url).toBe('https://x.com/1');
  });

  it('finds a match by identical body when campaigns differ or are absent', () => {
    const posted = [{ platform: 'x', body: 'the exact same text' }];
    expect(findPostedDuplicate({ platform: 'x', body: 'the exact same text' }, posted)).toBeDefined();
  });

  it('does not match across platforms even with the same campaign', () => {
    const posted = [{ platform: 'instagram', campaign: 'launch-day', body: 'ig body' }];
    expect(findPostedDuplicate({ platform: 'x', campaign: 'launch-day', body: 'x body' }, posted)).toBeUndefined();
  });

  it('does not match a genuinely different post (different campaign AND different body)', () => {
    const posted = [{ platform: 'x', campaign: 'launch-day', body: 'original text' }];
    expect(findPostedDuplicate({ platform: 'x', campaign: 'other-day', body: 'unrelated text' }, posted)).toBeUndefined();
  });
});

describe('missingCredsFor', () => {
  it('lists missing X credentials', () => {
    const env = { X_API_KEY: 'k' };
    const missing = missingCredsFor('x', env);
    expect(missing).toContain('X_API_KEY_SECRET');
    expect(missing).toContain('X_ACCESS_TOKEN');
    expect(missing).toContain('X_ACCESS_TOKEN_SECRET');
    expect(missing).not.toContain('X_API_KEY');
  });

  it('is empty when all X credentials are present', () => {
    const env = { X_API_KEY: 'k', X_API_KEY_SECRET: 's', X_ACCESS_TOKEN: 't', X_ACCESS_TOKEN_SECRET: 'ts' };
    expect(missingCredsFor('x', env)).toEqual([]);
  });

  it('lists missing Instagram credentials', () => {
    expect(missingCredsFor('instagram', {})).toEqual(['IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID']);
  });

  it('is empty (not an error) for an unrecognized platform', () => {
    expect(missingCredsFor('facebook', {})).toEqual([]);
  });
});

describe('needsMediaPreflight', () => {
  it('is true for an Instagram item with media', () => {
    expect(needsMediaPreflight({ platform: 'instagram', media: ['/a.png'] })).toBe(true);
  });

  it('is true for an X item with media', () => {
    expect(needsMediaPreflight({ platform: 'x', media: ['/a.png'] })).toBe(true);
  });

  it('is false for an X item with no media', () => {
    expect(needsMediaPreflight({ platform: 'x', body: 'hi' })).toBe(false);
  });
});

describe('mediaUrlsFor', () => {
  it('joins the base URL with each media path', () => {
    expect(mediaUrlsFor({ media: ['/a.png', '/b.png'] }, 'https://example.com')).toEqual(['https://example.com/a.png', 'https://example.com/b.png']);
  });

  it('is an empty array for no media', () => {
    expect(mediaUrlsFor({}, 'https://example.com')).toEqual([]);
  });
});

// docs/social/RULINGS-SOCIAL-2.md B1/B5 — approvalStatus v2, and the property the whole
// mechanism rests on: a hand-written approval object is inert at the
// verifier. These exercise approvalStatus directly (the VERIFIER); the
// issuer (who can mint a good one) is exercised in stamp-approval.test.ts.
describe('approvalStatus (v2, signed)', () => {
  const key = 'test-key';
  const approver = 'discord:100000000000000001';
  const item = { platform: 'x', body: 'hello', scheduledAt: '2026-09-20T00:00:00Z' };

  function validStamp() {
    const unsigned = { v: 2, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(item) };
    return { ...unsigned, sig: signApproval(unsigned, key) };
  }

  it('accepts a correctly signed v2 stamp from an approver, with the key', () => {
    const stamped = { ...item, approval: validStamp() };
    expect(approvalStatus(stamped, { approvers: [approver], key })).toEqual({ ok: true });
  });

  it('a v1 (unsigned) stamp is malformed under v2 — nothing from before 2026-09-11 grandfathers', () => {
    const v1 = { v: 1, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, contentHash: contentHash(item) };
    const stamped = { ...item, approval: v1 };
    const status = approvalStatus(stamped, { approvers: [approver], key });
    expect(status.ok).toBe(false);
    expect(status.reason).toBe('malformed approval record');
  });

  it('rejects a GitHub login as `by`, even if it is on the approvers list — discord: only', () => {
    const unsigned = { v: 2, by: 'sffan15-sys', at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(item) };
    const signed = { ...unsigned, sig: signApproval(unsigned, key) };
    const stamped = { ...item, approval: signed };
    const status = approvalStatus(stamped, { approvers: ['sffan15-sys'], key });
    expect(status.ok).toBe(false);
    expect(status.reason).toContain('not a discord: identity');
  });

  it('rejects a hand-written stamp whose sig does not verify — inert at the verifier regardless of who wrote it', () => {
    const unsigned = { v: 2, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(item) };
    const forged = { ...unsigned, sig: 'hmac-sha256:' + '1'.repeat(64) };
    const stamped = { ...item, approval: forged };
    const status = approvalStatus(stamped, { approvers: [approver], key });
    expect(status.ok).toBe(false);
    expect(status.reason).toContain('signature invalid');
  });

  it('omitting `key` entirely skips signature verification — shape+id+hash only (CI callers)', () => {
    const unsigned = { v: 2, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(item) };
    const forged = { ...unsigned, sig: 'hmac-sha256:' + '1'.repeat(64) };
    const stamped = { ...item, approval: forged };
    expect(approvalStatus(stamped, { approvers: [approver] })).toEqual({ ok: true });
  });

  it('passing `key: \'\'` (env var genuinely unset) refuses everything, loud — never a silent pass', () => {
    const stamped = { ...item, approval: validStamp() };
    const status = approvalStatus(stamped, { approvers: [approver], key: '' });
    expect(status.ok).toBe(false);
    expect(status.reason).toContain('SOCIAL_APPROVAL_KEY is not configured');
  });
});

describe('verifyApprovalSig', () => {
  it('returns false, never throws, on a malformed sig field', () => {
    expect(verifyApprovalSig({ v: 2, by: 'discord:1', at: 'x', pr: 1, contentHash: 'sha256:x', sig: 'not-even-close' }, 'key')).toBe(false);
    expect(verifyApprovalSig({ v: 2, by: 'discord:1', at: 'x', pr: 1, contentHash: 'sha256:x' }, 'key')).toBe(false);
    expect(verifyApprovalSig(null, 'key')).toBe(false);
  });
});

describe('approvalStatus (v3 — the head SHA is signed, docs/decisions.md 2026-09-12)', () => {
  const key = 'test-key';
  const approver = 'discord:100000000000000001';
  const item = { platform: 'x', body: 'hello', scheduledAt: '2026-09-20T00:00:00Z' };
  const sha = 'a'.repeat(40);

  function validV3() {
    const unsigned = { v: 3, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, sha, message: '1', contentHash: contentHash(item) };
    return { ...unsigned, sig: signApproval(unsigned, key) };
  }

  it('R2: accepts a correctly signed v3 stamp, and rejects the same stamp once `sha` is hand-edited — the SHA is inside the signature', () => {
    expect(approvalStatus({ ...item, approval: validV3() }, { approvers: [approver], key })).toEqual({ ok: true });
    const status = approvalStatus({ ...item, approval: { ...validV3(), sha: 'b'.repeat(40) } }, { approvers: [approver], key });
    expect(status.ok).toBe(false);
    expect(status.reason).toContain('signature invalid');
  });

  it('a v3 stamp whose sha is not a 40-hex commit id is malformed, signature or not', () => {
    const unsigned = { v: 3, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, sha: 'not-a-sha', message: '1', contentHash: contentHash(item) };
    const status = approvalStatus({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, key) } }, { approvers: [approver], key });
    expect(status).toEqual({ ok: false, reason: 'malformed approval record' });
  });

  it('a v2 stamp still verifies under the unchanged v2 payload — already-merged content keeps posting, no migration', () => {
    const unsigned = { v: 2, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(item) };
    expect(approvalStatus({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, key) } }, { approvers: [approver], key })).toEqual({ ok: true });
    expect(approvalSigPayload(unsigned)).toBe(`2|${approver}|2026-09-20T00:00:00Z|1|${contentHash(item)}`);
    expect(approvalSigPayload({ ...unsigned, v: 3, sha })).toBe(`3|${approver}|2026-09-20T00:00:00Z|1|${sha}|${contentHash(item)}`);
  });
});

describe('approvalStatus (v4 tree-auto — Tree approves autonomously, kind is signed)', () => {
  const key = 'test-key';
  const item = { platform: 'x', body: 'hello', scheduledAt: '2026-09-20T00:00:00Z' };
  const readMedia = () => null; // an item with no media never reads a file
  const noMediaDigest = mediaDigest(item, readMedia) as string;

  function v4Stamp(overrides: Record<string, unknown> = {}) {
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-09-20T00:00:00Z', pr: 7, message: 'run 1', contentHash: contentHash(item), mediaDigest: noMediaDigest, ...overrides };
    return { ...unsigned, sig: signApproval(unsigned, key) };
  }

  it('accepts a correctly signed v4 tree-auto stamp with no approvers list, and reports its kind', () => {
    expect(approvalStatus({ ...item, approval: v4Stamp() }, { key, readMedia })).toEqual({ ok: true, kind: 'tree-auto' });
    expect(approvalStatus({ ...item, approval: v4Stamp() }, { approvers: [], key, readMedia })).toEqual({ ok: true, kind: 'tree-auto' });
  });

  it('a v3 stamp still validates and carries no kind', () => {
    const approver = 'discord:100000000000000001';
    const unsigned = { v: 3, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, sha: 'a'.repeat(40), message: '1', contentHash: contentHash(item) };
    const stamped = { ...item, approval: { ...unsigned, sig: signApproval(unsigned, key) } };
    expect(approvalStatus(stamped, { approvers: [approver], key })).toEqual({ ok: true });
  });

  it('NEGATIVE: a stamp whose kind was edited after signing fails the signature', () => {
    const tampered = { ...v4Stamp(), kind: 'tree-auto ' };
    expect(approvalStatus({ ...item, approval: tampered }, { key, readMedia }).ok).toBe(false);
    const v3Kind = { ...v4Stamp(), kind: 'discord' };
    expect(approvalStatus({ ...item, approval: v3Kind }, { key, readMedia }).ok).toBe(false);
  });

  it('NEGATIVE: a v4 stamp signed over a different kind is not accepted, even re-signed correctly', () => {
    const resigned = v4Stamp({ kind: 'other' });
    expect(approvalStatus({ ...item, approval: resigned }, { key, readMedia })).toEqual({ ok: false, reason: 'malformed approval record' });
  });

  it('NEGATIVE: a v4 stamp with a wrong content hash fails (edited after approval)', () => {
    const stamped = { ...item, approval: v4Stamp({ contentHash: contentHash({ ...item, body: 'other' }) }) };
    const status = approvalStatus(stamped, { key, readMedia });
    expect(status.ok).toBe(false);
    expect(status.reason).toMatch(/edited after approval/);
    const edited = { ...item, body: 'edited later', approval: v4Stamp() };
    expect(approvalStatus(edited, { key, readMedia }).ok).toBe(false);
  });

  it('NEGATIVE: a v4 stamp signed with the wrong key, or verified with no key configured, fails', () => {
    expect(approvalStatus({ ...item, approval: v4Stamp() }, { key: 'wrong', readMedia }).ok).toBe(false);
    expect(approvalStatus({ ...item, approval: v4Stamp() }, { key: '', readMedia }).ok).toBe(false);
  });

  it('NEGATIVE: by must be exactly tree:auto — a discord id or GitHub login on a v4 stamp is malformed', () => {
    expect(approvalStatus({ ...item, approval: v4Stamp({ by: 'discord:100000000000000001' }) }, { key, readMedia }).ok).toBe(false);
    expect(approvalStatus({ ...item, approval: v4Stamp({ by: 'sffan15-sys' }) }, { key, readMedia }).ok).toBe(false);
  });

  it('M5: the signed media digest binds the image BYTES — swapping the file after the stamp voids it', () => {
    const withMedia = { ...item, media: ['/social/library/a.png'] };
    const bytes = { current: Buffer.from('original-image') };
    const read = () => bytes.current;
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-09-20T00:00:00Z', pr: 7, message: 'run 1', contentHash: contentHash(withMedia), mediaDigest: mediaDigest(withMedia, read) };
    const stamped = { ...withMedia, approval: { ...unsigned, sig: signApproval(unsigned, key) } };
    expect(approvalStatus(stamped, { key, readMedia: read })).toEqual({ ok: true, kind: 'tree-auto' });
    bytes.current = Buffer.from('<svg onload=alert(1)>');
    const swapped = approvalStatus(stamped, { key, readMedia: read });
    expect(swapped.ok).toBe(false);
    expect(swapped.reason).toMatch(/media changed/);
    expect(approvalStatus(stamped, { key, readMedia: () => null }).ok).toBe(false); // missing file
  });

  it('M5: a stamp whose mediaDigest was edited after signing fails the signature', () => {
    const tampered = { ...v4Stamp(), mediaDigest: 'sha256:' + '0'.repeat(64) };
    expect(approvalStatus({ ...item, approval: tampered }, { key, readMedia }).ok).toBe(false);
  });

  it('M5: the verifying boundary (a key was passed) refuses a v4 stamp when the caller cannot read the media', () => {
    const status = approvalStatus({ ...item, approval: v4Stamp() }, { key });
    expect(status.ok).toBe(false);
    expect(status.reason).toMatch(/cannot be verified/);
  });

  it('a v4 stamp with no mediaDigest at all is malformed', () => {
    const rest = { ...v4Stamp() } as Record<string, unknown>;
    delete rest.mediaDigest;
    expect(approvalStatus({ ...item, approval: rest }, { key, readMedia })).toEqual({ ok: false, reason: 'malformed approval record' });
  });

  it('mediaDigest: stable for an empty media list, order- and path-sensitive, null when a file is missing', () => {
    expect(mediaDigest({}, () => null)).toBe(mediaDigest({ media: [] }, () => null));
    const a = mediaDigest({ media: ['/a.png', '/b.png'] }, (m) => Buffer.from(m));
    expect(a).not.toBe(mediaDigest({ media: ['/b.png', '/a.png'] }, (m) => Buffer.from(m)));
    expect(mediaDigest({ media: ['/a.png'] }, () => null)).toBeNull();
  });

  it('the signed payload binds kind', () => {
    expect(approvalSigPayload({ v: 4, kind: 'tree-auto', by: 'tree:auto', at: 'a', pr: 1, contentHash: 'sha256:x', mediaDigest: 'sha256:m' })).toBe('4|tree-auto|tree:auto|a|1|sha256:x|sha256:m');
  });
});

describe('contentHash — critique is not in the payload (Tree Overhaul T2, spec AC#7)', () => {
  const base = { platform: 'x', body: 'hello', media: [], altText: [], scheduledAt: '2026-09-20T00:00:00Z', campaign: 'launch:x:y' };
  const critiqueA = { v: 1, scores: { onStrategy: 5, onVoice: 5, specific: 5, mediaEarnsItsPlace: 5, notEmbarrassed: 5 }, total: 25, rationale: 'a', rulesChecked: [], revision: 1 };
  const critiqueB = { v: 1, scores: { onStrategy: 3, onVoice: 3, specific: 3, mediaEarnsItsPlace: 3, notEmbarrassed: 4 }, total: 16, rationale: 'b', rulesChecked: [], revision: 2 };

  it('contentHashPayload never includes `critique`', () => {
    expect(Object.keys(contentHashPayload({ ...base, critique: critiqueA }))).not.toContain('critique');
  });

  it('contentHash is identical whether critique is absent or which critique it carries', () => {
    const hashNone = contentHash(base);
    expect(contentHash({ ...base, critique: critiqueA })).toBe(hashNone);
    expect(contentHash({ ...base, critique: critiqueB })).toBe(hashNone);
  });

  it('a stamp minted against one critique still verifies after critique changes underneath it — the regression for the not-hashed decision', () => {
    const key = 'test-key';
    const approver = 'discord:100000000000000001';
    const unsigned = { v: 2, by: approver, at: '2026-09-20T00:00:00Z', pr: 1, message: '1', contentHash: contentHash({ ...base, critique: critiqueA }) };
    const stamp = { ...unsigned, sig: signApproval(unsigned, key) };
    const stamped = { ...base, critique: critiqueA, approval: stamp };
    // `critique` is written once and never touched by a real ✏️ (spec: "not
    // by anything") — drifting it here anyway proves the stamp is
    // indifferent to it either way, the strongest form of "not hashed."
    const drifted = { ...stamped, critique: critiqueB };
    expect(approvalStatus(drifted, { approvers: [approver], key })).toEqual({ ok: true });
  });
});

describe('news extra marker (#7433) — signed content and two daily budgets', () => {
  const key = 'test-key';
  const approver = 'discord:100000000000000001';
  const legacy = {
    platform: 'x',
    body: 'Legacy body',
    media: ['/social/library/photos/a.jpg'],
    altText: ['alt'],
    scheduledAt: '2026-12-01T15:00:00Z',
    campaign: 'heartbeat:event-news:foo-2026-12-01',
  };
  const marked = { ...legacy, extraSlot: 'news' };
  const stampFor = (it: object) => {
    const unsigned = { v: 2, by: approver, at: '2026-12-01T00:00:00Z', pr: 1, message: '1', contentHash: contentHash(it) };
    return { ...unsigned, sig: signApproval(unsigned, key) };
  };

  it('an unmarked item hashes exactly as it did before the marker existed', () => {
    expect(contentHash(legacy)).toBe('sha256:03aa1f875a5baba7d9dc82f727c70005824f3733b3b018263a9f0ff8c602fe47');
    expect(contentHash({ platform: 'x', body: 'Legacy body', scheduledAt: '2026-12-01T15:00:00Z' })).toBe(
      'sha256:a134df398e5dcad9cf0172d2223cda4cda168cb8bf3a4606b68c242f6a4875e6',
    );
    expect(Object.keys(contentHashPayload(legacy))).not.toContain('extraSlot');
  });

  it('only the strict string "news" counts as the marker', () => {
    expect(isNewsExtra(marked)).toBe(true);
    for (const v of [true, 'News', 'planned', 1, null, undefined]) expect(isNewsExtra({ ...legacy, extraSlot: v })).toBe(false);
    expect(contentHash({ ...legacy, extraSlot: 'planned' })).toBe(contentHash(legacy));
  });

  it('adding the marker changes the hash', () => {
    expect(contentHash(marked)).not.toBe(contentHash(legacy));
  });

  it('a stamp minted without the marker fails once the marker is added, and the reverse', () => {
    const plainStamped = { ...legacy, approval: stampFor(legacy) };
    expect(approvalStatus(plainStamped, { approvers: [approver], key })).toEqual({ ok: true });
    expect(approvalStatus({ ...plainStamped, extraSlot: 'news' }, { approvers: [approver], key }).ok).toBe(false);
    const markedStamped = { ...marked, approval: stampFor(marked) };
    expect(approvalStatus(markedStamped, { approvers: [approver], key })).toEqual({ ok: true });
    const unmarked: Record<string, unknown> = { ...markedStamped };
    delete unmarked.extraSlot;
    expect(approvalStatus(unmarked, { approvers: [approver], key }).ok).toBe(false);
  });

  const planned = (platform: string, extra = {}) => item({ platform, body: `p-${platform}`, ...extra });
  const news = (platform: string, extra = {}) => item({ platform, body: `n-${platform}`, extraSlot: 'news', ...extra });

  it('a planned post today blocks planned, not news', () => {
    const postedToday = new Map([['x', 1]]);
    const selected = selectDuePosts([planned('x'), news('x')], now, postedToday, Infinity);
    expect(selected.map((i) => i.body)).toEqual(['n-x']);
  });

  it('a news post today blocks news, not planned', () => {
    const selected = selectDuePosts([planned('x'), news('x')], now, new Map(), Infinity, { newsPostedToday: new Map([['x', 1]]) });
    expect(selected.map((i) => i.body)).toEqual(['p-x']);
  });

  it('a planned item and a news item for the same platform both fit one empty day', () => {
    const selected = selectDuePosts([planned('x'), news('x')], now, new Map(), Infinity);
    expect(selected).toHaveLength(2);
    expect(MAX_NEWS_POSTS_PER_PLATFORM_PER_DAY).toBe(1);
  });

  it('two news pairs due the same day select only one', () => {
    const pair = (c: string) => [news('x', { campaign: c, body: `${c}-x` }), news('instagram', { campaign: c, body: `${c}-ig` })];
    const selected = selectDuePosts([...pair('heartbeat:event-news:a'), ...pair('heartbeat:event-news:b')], now, new Map(), Infinity);
    expect(selected).toHaveLength(2);
    expect(new Set(selected.map((i) => i.campaign)).size).toBe(1);
  });

  it('a news item with an unmarked sibling never gets more than one post per kind per platform', () => {
    const c = 'heartbeat:event-news:mixed';
    const items = [news('x', { campaign: c }), planned('instagram', { campaign: c }), news('x', { body: 'second news x' }), planned('x', { body: 'second planned x' })];
    const selected = selectDuePosts(items, now, new Map(), Infinity);
    const perKind = selected.map((i) => `${i.platform}:${isNewsExtra(i) ? 'news' : 'planned'}`);
    expect(new Set(perKind).size).toBe(perKind.length);
  });

  it('a half-pair retry whose sibling already posted as a news extra spends the news budget of ITS platform, not the planned one', () => {
    const day = new Date('2026-12-04T20:00:00Z');
    const c = 'heartbeat:event-news:retry';
    const postedSibling = { ...news('x', { campaign: c }), postedAt: '2026-12-04T18:00:00Z' };
    const retryHalf = news('instagram', { campaign: c, body: 'n-ig-retry' });
    const posted = [postedSibling];
    const selected = selectDuePosts([retryHalf], day, countPostedToday(posted, day), Infinity, { newsPostedToday: countNewsPostedToday(posted, day) });
    expect(selected.map((i) => i.body)).toEqual(['n-ig-retry']);
    // Once that retry posts, instagram's news budget is spent; a planned instagram item is untouched.
    const after = [postedSibling, { ...retryHalf, postedAt: '2026-12-04T19:00:00Z' }];
    const next = selectDuePosts([news('instagram', { body: 'second news ig' }), planned('instagram')], day, countPostedToday(after, day), Infinity, { newsPostedToday: countNewsPostedToday(after, day) });
    expect(next.map((i) => i.body)).toEqual(['p-instagram']);
  });

  it('counts planned and news posted records separately by the marker on the posted record', () => {
    const day = new Date('2026-12-04T20:00:00Z');
    const all = [
      { platform: 'x', postedAt: '2026-12-04T01:00:00Z' },
      { platform: 'x', postedAt: '2026-12-04T05:00:00Z', extraSlot: 'news' },
      { platform: 'instagram', postedAt: '2026-12-04T05:00:00Z', extraSlot: 'news' },
      { platform: 'x', postedAt: '2026-12-03T05:00:00Z', extraSlot: 'news' },
    ];
    expect(countPostedToday(all, day).get('x')).toBe(1);
    expect(countPostedToday(all, day).get('instagram')).toBeUndefined();
    expect(countNewsPostedToday(all, day).get('x')).toBe(1);
    expect(countNewsPostedToday(all, day).get('instagram')).toBe(1);
  });
});

describe('failure metadata for social/failed/ records', () => {
  const now = new Date('2026-10-15T12:00:00Z');

  it('adds failedAt, attempts and a short lastError', () => {
    const out = withFailureMetadata({ platform: 'x', attempts: 2 }, { now, error: new Error('HTTP 403 forbidden') });
    expect(out).toMatchObject({ failedAt: '2026-10-15T12:00:00.000Z', attempts: 2, lastError: 'HTTP 403 forbidden' });
  });

  it('defaults attempts to 0 and falls back to the item lastError, then failureReason', () => {
    expect(withFailureMetadata({ platform: 'x', lastError: 'earlier' }, { now })).toMatchObject({ attempts: 0, lastError: 'earlier' });
    expect(withFailureMetadata({ platform: 'x', failureReason: 'stale 48h' }, { now }).lastError).toBe('stale 48h');
  });

  it('redacts URLs, Bearer values and key=value / JSON secrets, keeps the rest, and caps the length', () => {
    const msg = 'POST https://api.x.com/2/tweets?access_token=abc123 failed; Bearer sk-live-999 token=zzz {"oauth_token":"tok-1","detail":"Forbidden"}';
    const clean = sanitizeLastError(msg);
    expect(clean).not.toMatch(/https?:|abc123|sk-live-999|zzz|tok-1/);
    expect(clean).toContain('"detail":"Forbidden"');
    expect(sanitizeLastError('x'.repeat(500)).length).toBeLessThanOrEqual(200);
  });

  it('redacts every oauth_* parameter (oauth_consumer_key included), access_token, a bare token= and Bearer values', () => {
    const msg = 'Authorization: OAuth oauth_consumer_key="ck-1", oauth_nonce="n-2", oauth_signature="s-3", oauth_token="t-4"; access_token=at-5 token=t-6 Authorization: Bearer b-7';
    const clean = sanitizeLastError(msg, Infinity);
    expect(clean).not.toMatch(/ck-1|n-2|s-3|t-4|at-5|t-6|b-7/);
    expect(clean).toContain('oauth_consumer_key="[redacted]"');
    expect(clean).toContain('Bearer [redacted]');
  });

  it('redacts failureReason too, without the length cap', () => {
    const reason = `Transport failure https://graph.facebook.com/v21.0/me?access_token=abc123 ${'y'.repeat(400)}`;
    const out = withFailureMetadata({ attempts: 1, failureReason: reason }, { now });
    expect(out.failureReason).not.toMatch(/https?:|abc123/);
    expect(out.failureReason.length).toBeGreaterThan(300);
  });
});
