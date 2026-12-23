// The remedy table of the same-day rescue (docs/decisions.md 2026-12-23): which hold is mended with new words, which
// needs another piece, and which is final. One class per test, and the two properties the owner's call rests on:
// the bar does not move (a held record never reads as a pass here), and the attempts are counted in the file.
import { describe, expect, it } from 'vitest';
import { JUDGE_MODEL, bodyHash, checkJudge } from './lib/judge-rubric.mjs';
import { reelItem } from './lib/reel-test-item.ts';
import { judgedContent } from './lib/reel-item.mjs';
import { MAX_REWRITES, afterHold, heldAsRepeat, heldOnPictures, needsRescue as needsRescueAt, remedyOf, rewritesSpent, spendRewrite, stillInTime, writerOf } from './lib/rescue-plan.mjs';
import { PEER_REVIEW_VERSION } from './lib/peer-review.mjs';
import { UNSUPPORTED_NOTE, peerHolds, rewriteHolds } from './lib/rewrite-reasons.mjs';

type Item = Record<string, unknown>;
const AT = '2026-12-23T10:00:00Z';
// The clock is handed in everywhere: with the real one these fixtures would be "over" a few days after they were written.
const NOW = Date.parse('2026-12-23T12:00:00Z');
const needsRescue = (item: unknown, now = NOW) => needsRescueAt(item as never, { now });
const SCORES = { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 };
const review = (over: Item = {}) => ({ v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {}, ...over });
/** The judge's signed record on exactly these words. */
const judged = (item: Item, { scores = {}, rev = review() as Item | null, sig = 'a'.repeat(64) }: { scores?: Item; rev?: Item | null; sig?: string } = {}): Item => ({
  ...item,
  critique: { ...(item.critique as Item ?? {}), judge: { model: JUDGE_MODEL, at: AT, bodyHash: bodyHash(judgedContent(item as never)), scores: { ...SCORES, ...scores }, ...(rev ? { review: rev } : {}), ...(sig ? { sig } : {}) } },
});
const photo = (over: Item = {}): Item => ({ platform: 'x', campaign: 'c', scheduledAt: '2026-12-23T22:00:00Z', body: 'a caption about that bridge', critique: { v: 1 }, ...over });
const byHand = (over: Item = {}): Item => ({ ...reelItem({ scheduledAt: '2026-12-23T20:00:00Z' }), critique: { v: 1 }, ...over });
const planned = (over: Item = {}): Item => { const item = reelItem({ scheduledAt: '2026-12-23T20:00:00Z', madeBy: 'planner' }); return { ...item, captionBy: { model: 'm', bodyHash: bodyHash(item.body) }, ...over }; };
const strict = (over: Item = {}): Item => byHand({ claims: [{ word: 'first', quotes: ['q'] }], ...over });

describe('remedyOf: every way a draft is held, and what it gets', () => {
  it('words (a low score, engaging, voice): a rewrite, for a photo, a planner\'s reel and a reel made by hand', () => {
    for (const item of [photo(), planned(), byHand()]) {
      expect(remedyOf(judged(item, { scores: { formula: 3 } }))).toMatchObject({ remedy: 'rewrite', cause: 'words' });
      expect(remedyOf(judged(item, { rev: review({ engaging: 3 }) }))).toMatchObject({ remedy: 'rewrite', cause: 'words' });
      expect(remedyOf(judged(item, { rev: review({ voice: 2 }) })).remedy).toBe('rewrite');
    }
    expect(remedyOf(judged(photo(), { scores: { onVoice: 3, notEmbarrassed: 2 } })).why).toBe('onVoice 3 | notEmbarrassed 2 | voice: judge onVoice 3/5, needs 4');
  });

  it('a strict piece whose specific is 4 of 5 (#8010, #8017): a rewrite', () => {
    const held = judged(strict(), { rev: review({ facts: { supported: true, unsupported: '' } }) });
    expect(remedyOf(held)).toMatchObject({ remedy: 'rewrite', cause: 'words' });
    expect(needsRescue(held)).toBe(true);
  });

  it('an unsupported fact: a rewrite from the sources only, and the rewriter is told which statement', () => {
    const held = judged(strict(), { scores: { specific: 5 }, rev: review({ facts: { supported: false, unsupported: 'she won it in 2011' } }) });
    expect(remedyOf(held)).toMatchObject({ remedy: 'rewrite', cause: 'facts', why: 'unsupported: she won it in 2011' });
    expect(rewriteHolds(held)).toEqual([{ check: 'facts', why: 'unsupported: she won it in 2011', reason: UNSUPPORTED_NOTE }]);
    // peerHolds keeps its meaning for the readers that ask "was it refused for its words" (the rescue, the planners' memory).
    expect(peerHolds(held)).toEqual([]);
    expect(UNSUPPORTED_NOTE).toMatch(/ONLY facts/);
  });

  it('a duplicate: never a rewrite, another piece', () => {
    const rev = review({ duplicateHit: 'same source "x" as queued other', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null });
    for (const item of [photo(), planned(), byHand()]) {
      const held = judged(item, { scores: { formula: 2 }, rev });
      expect(remedyOf(held)).toEqual({ remedy: 'replace', cause: 'duplicate', why: 'same source "x" as queued other' });
      expect(needsRescue(held)).toBe(false);
      expect(heldAsRepeat(held)).toBe('same source "x" as queued other');
      expect(rewriteHolds(held)).toEqual([]);
    }
    expect(remedyOf(judged(photo(), { rev: review({ sameAsPast: true, notes: { duplicate: 'the same story as Tuesday' } }) }))).toMatchObject({ remedy: 'replace', cause: 'duplicate', why: 'the same story as Tuesday' });
  });

  it('a peer review of another version is no finding of a repeat, and no verdict the rescue acts on', () => {
    expect(review().v).toBe(PEER_REVIEW_VERSION);
    for (const v of [PEER_REVIEW_VERSION + 1, 0, undefined, '1']) {
      // failedPeerChecks says "no peer review on record" on every check for such a record, duplicate included.
      const old = judged(photo(), { scores: { formula: 2 }, rev: review({ v, duplicateHit: 'same source "x" as queued other' }) });
      expect(heldAsRepeat(old)).toBeNull();
      expect(remedyOf(old)).toEqual({ remedy: 'none', cause: 'no-verdict', why: '' });
      expect(needsRescue(old)).toBe(false);
      expect(afterHold(old)).toBeNull();
      // The gate does not move: such a record still clears nothing.
      expect(checkJudge(old as never, { required: true, requireReview: true })).not.toEqual([]);
    }
  });

  it('the pictures themselves (a frame that cannot be read, a site error, text that is not on screen): another piece', () => {
    for (const why of ['framesReadable failed: the text is cut off', 'onScreenTextMatches failed: the film says something else', 'noSiteError failed: a login wall']) {
      const held = judged(planned(), { scores: { notEmbarrassed: 1 } });
      expect(remedyOf(held, { reasons: { notEmbarrassed: why } })).toEqual({ remedy: 'replace', cause: 'pictures', why });
    }
  });

  it('a statement the film shows and the caption does not say (#8055): another piece, not a rewrite', () => {
    const item = planned({ onScreenText: ['One day later', 'a clue'] });
    const why = 'claimsSupported failed: the on-screen "one day later" is in none of the stories';
    expect(remedyOf(judged(item, { scores: { specific: 1 } }), { reasons: { specific: why } })).toMatchObject({ remedy: 'replace', cause: 'pictures' });
    expect(heldOnPictures(judged(strict({ onScreenText: ['One day later'] }), { rev: review({ facts: { supported: false, unsupported: 'The film says "One day later"; no story gives that.' } }) }))).toMatch(/^unsupported: /);
    // The same statement in the caption is the caption's to mend.
    const said = planned({ onScreenText: ['One day later'], body: 'one day later she did it again' });
    expect(remedyOf(judged({ ...said, captionBy: { bodyHash: bodyHash(said.body) } }, { scores: { specific: 1 } }), { reasons: { specific: why } })).toMatchObject({ remedy: 'rewrite' });
    // Without the reasons nobody can tell, and the rewrite is tried: it costs one bounded attempt, never the bar.
    expect(remedyOf(judged(item, { scores: { specific: 1 } })).remedy).toBe('rewrite');
  });

  it('nothing can write it again (a story, a carousel made by hand, a planner\'s caption a person edited): another piece or a loud hold', () => {
    const story = { mediaKind: 'story', body: '', madeBy: 'planner', slides: [], sources: [] };
    expect(remedyOf(judged(story, { scores: { formula: 2 } }))).toMatchObject({ remedy: 'replace', cause: 'no-writer' });
    const carousel = { mediaKind: 'carousel', body: 'words', slides: [], sources: [], critique: { v: 1 } };
    expect(remedyOf(judged(carousel, { scores: { formula: 2 } }))).toMatchObject({ remedy: 'replace', cause: 'no-writer' });
    expect(remedyOf(judged(planned({ body: 'words from a person' }), { scores: { formula: 2 } }))).toMatchObject({ remedy: 'replace', cause: 'no-writer' });
    expect([story, carousel].map(writerOf)).toEqual([null, null]);
    expect([photo(), planned(), byHand(), { ...planned(), mediaKind: 'carousel' }].map(writerOf)).toEqual(['photo', 'planner', 'by-hand', 'planner']);
  });

  it('still held after the attempts allowed: no further rewrite, ever', () => {
    expect(MAX_REWRITES).toBe(2);
    const spentPhoto = judged(photo({ critique: { v: 1, rewrite: { round: 2 } } }), { scores: { formula: 3 } });
    const spentPlanner = judged(planned({ captionBy: { ...(planned().captionBy as Item), afterJudge: { round: 2 } } }), { scores: { formula: 3 } });
    const spentByHand = judged(byHand({ critique: { v: 1, rewrite: { round: 2 } } }), { rev: review({ engaging: 3 }) });
    for (const held of [spentPhoto, spentPlanner, spentByHand]) {
      expect(remedyOf(held)).toEqual({ remedy: 'replace', cause: 'rewrites-spent', why: 'still held after 2 tries at a rewrite' });
      expect(needsRescue(held)).toBe(false);
      // And the bar still says no: nothing passes by running out of attempts.
      expect(checkJudge(held as never, { required: true, requireReview: true })).not.toEqual([]);
    }
    // One rewrite spent leaves exactly one.
    expect(needsRescue(judged(photo({ critique: { v: 1, rewrite: { round: 1 } } }), { scores: { formula: 3 } }))).toBe(true);
  });

  it('nothing to mend: a pass, an approved item, words nobody has judged, a strict piece whose facts were never checked', () => {
    expect(remedyOf(judged(photo()))).toMatchObject({ remedy: 'none', cause: 'passed' });
    expect(remedyOf({ ...judged(photo(), { scores: { formula: 2 } }), approval: { v: 4 } })).toMatchObject({ remedy: 'none', cause: 'approved' });
    expect(remedyOf(photo())).toMatchObject({ remedy: 'none', cause: 'no-verdict' });
    expect(remedyOf({ ...judged(photo(), { scores: { formula: 2 } }), body: 'edited since' })).toMatchObject({ remedy: 'none', cause: 'no-verdict' });
    expect(remedyOf(judged(strict(), { scores: { formula: 2 } }))).toMatchObject({ remedy: 'none', cause: 'facts-unchecked' });
    const other = judged(photo(), { scores: { formula: 2 } });
    ((other.critique as Item).judge as Item).model = 'some-other-model';
    expect(remedyOf(other).remedy).toBe('none');
  });

  it('for the sweep, only a record the sign step signed counts; the rewrite step of the same run reads it unsigned', () => {
    const unsigned = judged(photo(), { scores: { formula: 2 }, sig: '' });
    expect(remedyOf(unsigned)).toMatchObject({ remedy: 'none', cause: 'no-verdict' });
    expect(needsRescue(unsigned)).toBe(false);
    expect(remedyOf(unsigned, { signed: false }).remedy).toBe('rewrite');
    // A record from before the peer review existed is judged again by the sweep's other rule, not mended on a half verdict.
    expect(needsRescue(judged(photo(), { scores: { formula: 2 }, rev: null }))).toBe(false);
  });
});

describe('rewritesSpent: the count lives in the committed file', () => {
  it('reads either note, takes the higher, and counts a note from before the count as one', () => {
    expect(rewritesSpent(photo())).toBe(0);
    expect(rewritesSpent(photo({ critique: { v: 1, rewrite: { model: 'm' } } }))).toBe(1);
    expect(rewritesSpent(photo({ critique: { v: 1, rewrite: { round: 2 } } }))).toBe(2);
    expect(rewritesSpent(planned({ captionBy: { afterJudge: {} } }))).toBe(1);
    expect(rewritesSpent({ critique: { rewrite: { round: 1 } }, captionBy: { afterJudge: { round: 2 } } })).toBe(2);
    // Nothing a draft writes there lowers the count below one.
    for (const round of [0, -3, 1.5, '2', null]) expect(rewritesSpent(photo({ critique: { v: 1, rewrite: { round } } }))).toBe(1);
  });

  it('counts a try that was thrown away where the count is read, and leaves the words and the verdict alone', () => {
    for (const make of [photo, byHand, planned]) {
      const held = judged(make(), { scores: { onVoice: 3 } });
      const once = spendRewrite(held as never) as Item;
      expect(rewritesSpent(once)).toBe(1);
      expect(once.body).toBe(held.body);
      expect((once.critique as Item).judge).toEqual((held.critique as Item).judge);
      expect(remedyOf(once)).toMatchObject({ remedy: 'rewrite' });
      const twice = spendRewrite(once as never) as Item;
      expect(rewritesSpent(twice)).toBe(MAX_REWRITES);
      expect(remedyOf(twice)).toMatchObject({ remedy: 'replace', cause: 'rewrites-spent' });
      expect(needsRescue(twice)).toBe(false);
      expect(checkJudge(twice as never, { required: true, requireReview: true })).not.toEqual([]);
    }
    // A planner's critique holds the judge's record and nothing else: its count sits in captionBy.
    const p = spendRewrite(judged(planned(), { scores: { onVoice: 3 } }) as never) as Item;
    expect((p.captionBy as Item).afterJudge).toEqual({ round: 1, discarded: 1 });
    expect((p.critique as Item).rewrite).toBeUndefined();
    expect(writerOf(p as never)).toBe('planner');
    // After a rewrite that was kept, a thrown-away one adds to it and keeps the note of the first.
    const kept = photo({ critique: { v: 1, rewrite: { model: 'm', fromBodyHash: 'h', round: 1 } } });
    expect((spendRewrite(kept as never).critique as Item).rewrite).toEqual({ model: 'm', fromBodyHash: 'h', round: 2, discarded: 1 });
  });
});

describe('afterHold: the last word on a held draft, for the approval channel', () => {
  it('says what happens next for every remedy, and nothing for a draft that is not held', () => {
    const words = judged(photo(), { scores: { formula: 3 } });
    expect(afterHold(words)).toBe('It gets new words and is judged again');
    // The run that picked it up again changed nothing, and no further run comes for that commit.
    expect(afterHold(words, { last: true })).toBe('No rewrite of it could be made this time, so it stays held as it is');
    const spent = judged(photo({ critique: { v: 1, rewrite: { round: MAX_REWRITES } } }), { scores: { formula: 3 } });
    expect(afterHold(spent)).toBe('Still held after 2 tries at new words, so it is not rewritten again');
    expect(afterHold(spent, { last: true })).toBe(afterHold(spent));
    const repeat = judged(photo(), { rev: review({ duplicateHit: 'same source "x" as queued other', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null }) });
    expect(afterHold(repeat)).toBe('New words do not make a repeat another post, so it is not rewritten');
    const film = judged(planned(), { scores: { notEmbarrassed: 1 } });
    expect(afterHold(film, { reasons: { notEmbarrassed: 'framesReadable failed: the last card is cut off' } })).toBe('The film or the picture itself was refused, and new words do not mend that');
    expect(afterHold(judged({ mediaKind: 'story', body: '', madeBy: 'planner', slides: [], sources: [] }, { scores: { formula: 2 } }))).toBe('Nothing can write this kind of post again, so it stays held');
    // Not held, or no verdict the sign step signed: nothing is promised.
    expect(afterHold(judged(photo()))).toBeNull();
    expect(afterHold(judged(photo(), { scores: { formula: 3 }, sig: '' }))).toBeNull();
  });
});

describe('a held draft whose time is over is not picked up again', () => {
  const H = 3_600_000;
  it('a photo post until 48 hours after its slot, a news reel 48 hours, a dated piece until its own date, another reel 14 days', () => {
    const slot = Date.parse('2026-12-23T22:00:00Z');
    const post = judged(photo(), { scores: { formula: 3 } });
    expect([needsRescue(post, slot + 48 * H - 1), needsRescue(post, slot + 48 * H)]).toEqual([true, false]);
    const from = Date.parse('2026-12-23T20:00:00Z');
    const reel = judged(byHand(), { scores: { formula: 3 } });
    expect([needsRescue(reel, from + 14 * 24 * H - 1), needsRescue(reel, from + 14 * 24 * H)]).toEqual([true, false]);
    const news = judged(byHand({ timing: 'news' }), { scores: { formula: 3 } });
    expect([needsRescue(news, from + 48 * H - 1), needsRescue(news, from + 48 * H)]).toEqual([true, false]);
    // #8017: an "on this day" reel whose day had ended was still held, and a rewrite would have cost the calls for nothing.
    const dated = judged(planned({ expiresAt: '2026-12-24T04:00:00Z' }), { scores: { formula: 3 } });
    expect([needsRescue(dated, Date.parse('2026-12-24T03:59:00Z')), needsRescue(dated, Date.parse('2026-12-24T04:00:00Z'))]).toEqual([true, false]);
  });
  it('a time nobody can read is never in time, and the remedy table itself knows no clock', () => {
    const lost = judged(photo({ scheduledAt: 'tomorrow' }), { scores: { formula: 3 } });
    expect(stillInTime(lost, NOW)).toBe(false);
    expect(needsRescue(lost)).toBe(false);
    expect(remedyOf(lost).remedy).toBe('rewrite');
  });
});
