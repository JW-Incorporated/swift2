import { describe, expect, it } from 'vitest';
import { BACKLOG_SKIP_AT, buildDraftInputs } from './lib/draft-inputs.mjs';
import { bodyHash } from './lib/judge-rubric.mjs';
import { deadReason, liveItems } from './lib/live-drafts.mjs';
import { judgedContent } from './lib/reel-item.mjs';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const judge = (over: Record<string, unknown> = {}) => ({ model: 'claude-opus-5-5', sig: 'abc', bodyHash: bodyHash('b'), scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, review: { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} }, ...over });
const held = judge({ review: { v: 1, duplicateHit: 'same source as a queued item', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null, notes: {} } });
const draft = (n: number, data: Record<string, unknown> = {}, pr: Record<string, unknown> = {}) => ({ ref: `PR #${n} x.json`, path: 'x.json', pr: { number: n, failingChecks: [], mergeable: 'MERGEABLE', ...pr }, data: { platform: 'x', scheduledAt: '2026-12-21T20:00:00Z', body: 'b', critique: { judge: judge() }, ...data } });
// A reel as the judge signs it: the record is bound to the video, the on-screen text and the sources, not the caption alone.
const reel = (over: Record<string, unknown> = {}, record: Record<string, unknown> = held) => {
  const data = { mediaKind: 'reel', body: 'b', video: { sha256: 'v' }, onScreenText: ['t'], sources: ['s'], ...over };
  return { ...data, critique: { judge: { ...record, bodyHash: bodyHash(judgedContent(data)) } } };
};

describe('which drafts still count as held', () => {
  it('counts a live, judged-and-passed draft', () => {
    expect(deadReason(draft(1), NOW)).toBeNull();
    expect(liveItems([draft(1)], NOW)).toHaveLength(1);
  });
  it('counts a draft that has not been judged yet', () => {
    expect(liveItems([draft(1, { critique: undefined })], NOW)).toHaveLength(1);
  });
  it('drops an expired draft (past the 48h window)', () => {
    const old = draft(2, { scheduledAt: '2026-12-18T20:00:00Z' });
    expect(deadReason(old, NOW)).toMatch(/expired/);
    expect(liveItems([old], NOW)).toHaveLength(0);
  });
  it('drops a draft whose PR has a failing check', () => {
    expect(liveItems([draft(3, {}, { failingChecks: ['build'] })], NOW)).toHaveLength(0);
  });
  it('drops an unmergeable (conflicting) PR but keeps one whose state is still unknown', () => {
    expect(liveItems([draft(4, {}, { mergeable: 'CONFLICTING' })], NOW)).toHaveLength(0);
    expect(liveItems([draft(5, {}, { mergeable: 'UNKNOWN' })], NOW)).toHaveLength(1);
  });
  it('drops a draft the judge held back, unless the owner already approved it', () => {
    expect(liveItems([draft(6, { critique: { judge: held } })], NOW)).toHaveLength(0);
    expect(liveItems([draft(7, { critique: { judge: held }, approval: { at: '2026-12-21T01:00:00Z' } })], NOW)).toHaveLength(1);
  });
  it('drops a claim or hand-made reel the peer review held back: the owner\'s tick no longer rescues it', () => {
    expect(liveItems([draft(8, reel({ claims: [] }))], NOW)).toHaveLength(0);
  });
  it('drops a reel the judge held back: its record is bound to the video, the on-screen text and the sources (PR #7975 kept its place)', () => {
    expect(deadReason(draft(19, reel()), NOW)).toMatch(/blocked/);
    expect(liveItems([draft(19, reel())], NOW)).toHaveLength(0);
    // A record that only matches the caption is not the judge's record for a reel: it is about to be judged again.
    expect(liveItems([draft(20, { ...reel(), critique: { judge: held } })], NOW)).toHaveLength(1);
  });
  it('does not treat a record that is about to be judged again as a verdict', () => {
    const noReview = { ...held, review: undefined };
    expect(liveItems([draft(11, { critique: { judge: noReview } })], NOW)).toHaveLength(1);
    expect(liveItems([draft(12, { critique: { judge: { ...held, sig: '' } } })], NOW)).toHaveLength(1);
    expect(liveItems([draft(13, { critique: { judge: { ...held, bodyHash: bodyHash('older body') } } })], NOW)).toHaveLength(1);
    expect(liveItems([draft(14, { critique: { judge: { ...held, model: 'older-model' } } })], NOW)).toHaveLength(1);
  });
  it('drops a draft that passes the peer review but scores below 4 on a judge dimension', () => {
    const low = judge({ scores: { onVoice: 4, specific: 4, formula: 3, notEmbarrassed: 4 } });
    expect(liveItems([draft(15, { critique: { judge: low } })], NOW)).toHaveLength(0);
  });
  it('lets a held caption kill its whole PR, a claim reel included', () => {
    const owner = draft(16, { mediaKind: 'reel', claims: [] });
    const bad = draft(16, { critique: { judge: held } });
    expect(liveItems([owner, bad], NOW)).toEqual([]);
  });
  it('times an approved item from its stamp, as the poster does', () => {
    const fresh = draft(17, { scheduledAt: '2026-12-18T20:00:00Z', approval: { at: '2026-12-21T01:00:00Z' } });
    expect(liveItems([fresh], NOW)).toHaveLength(1);
    const old = draft(18, { scheduledAt: '2026-12-21T20:00:00Z', approval: { at: '2026-12-18T01:00:00Z' } });
    expect(liveItems([old], NOW)).toHaveLength(0);
  });
  it('lets one held half kill its whole PR, but an expired half only itself', () => {
    const ok = draft(9);
    const bad = draft(9, { critique: { judge: held } });
    expect(liveItems([ok, bad], NOW)).toHaveLength(0);
    const expired = draft(10, { scheduledAt: '2026-12-18T20:00:00Z' });
    expect(liveItems([draft(10), expired], NOW)).toHaveLength(1);
  });
  it('lets the backlog threshold ignore dead drafts, so calendar drafting is not skipped by them', () => {
    const base = { now: '2026-12-21T12:00:00Z', library: [], calendarMd: '', lessonsMd: '', posted: [], queue: [], closedPrs: [], intents: [], intakeIssues: [] };
    const dead = Array.from({ length: BACKLOG_SKIP_AT }, (_, i) => draft(100 + i, { critique: { judge: held } }));
    expect(buildDraftInputs({ ...base, openDrafts: dead }).backlog).toMatchObject({ heldItems: 0, skipCalendarDrafting: false });
    const live = Array.from({ length: BACKLOG_SKIP_AT }, (_, i) => draft(200 + i));
    expect(buildDraftInputs({ ...base, openDrafts: live }).backlog).toMatchObject({ heldItems: BACKLOG_SKIP_AT, skipCalendarDrafting: true });
  });
});
