// What a held draft gets (docs/decisions.md 2026-12-23): "If a post is ever held/rejected by the reviewer, we should
// have a method to improve it and get it out that same day." One table for the rewrite step (rewrite-drafts.mjs), the
// judge sweep (judge-target.mjs), the judge workflow's own check (rescue-state.mjs) and the rescue job
// (rescue-refused-draft.mjs), so they can never disagree about what is mended, what is replaced and what is final.
//
// Nothing here moves the bar. It only reads a verdict that exists: which check held the draft decides the remedy,
//   rewrite  - new words for the same pictures, judged again (at most MAX_REWRITES tries in a draft's life, and a try
//              that the code checks threw away counts like one that was kept: spendRewrite);
//   replace  - new words cannot mend it (a repeat, the pictures themselves, the rewrites all spent): the lane's maker
//              makes another piece where it can, else it is a loud hold (the rescue job decides, it knows the lane);
//   none     - nothing to mend: no verdict on these words, a pass, an approved item, or facts nobody checked yet.
// Pure and free of npm packages: the sweep runs without an install.
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, JUDGE_MODEL, bodyHash } from './judge-rubric.mjs';
import { plannerMade } from './made-by.mjs';
import { PEER_REVIEW_VERSION, failedPeerChecks } from './peer-review.mjs';
import { NEWS_LIFE_HOURS, hasOwnLane, isReelItem, judgedContent, reelDeadline, strictReview } from './reel-item.mjs';

/**
 * Tries at a rewrite in the life of one draft; each one that is kept is judged again. It was 1. Two, because the measured runs of
 * docs/social/captions.md passed 14 of 20 at once and 17 of 20 after one rewrite: one rewrite mends about half of what
 * is held, a second leaves about one piece in thirteen, a third would mend under one in twenty for the same price. And
 * every further try is one more draw of the judge's own noise, which is how a bar gets lowered by asking again.
 */
export const MAX_REWRITES = 2;

/** What is wrong with the pictures themselves (lib/reel-judge.mjs writes the failed check first): no caption mends that. */
export const NOT_THE_WORDS = /^(?:framesReadable|onScreenTextMatches|noSiteError) failed/;

const lowOf = (judge) => JUDGE_DIMENSIONS.filter((d) => !(judge?.scores?.[d] >= JUDGE_MIN_SCORE));
/** What a reason puts in double quotes, when the film shows it and the caption does not say it: that statement is in the pictures. */
const onlyInPictures = (item, why) => {
  const shown = [item?.onScreenText ?? []].flat().join('\n').toLowerCase();
  const said = String(item?.body ?? '').toLowerCase();
  return [...String(why ?? '').matchAll(/["“]([^"“”]{4,80})["”]/g)].some(([, q]) => shown.includes(q.trim().toLowerCase()) && !said.includes(q.trim().toLowerCase()));
};

/**
 * The reason that shows the hold is on the pictures, or null: a check on the film itself failed, or the statement the
 * judge could not find in the sources is quoted from the film and is not in the caption. New words mend neither.
 */
export function heldOnPictures(item, reasons = {}) {
  const judge = item?.critique?.judge;
  for (const d of lowOf(judge)) {
    const why = String(reasons?.[d] ?? '');
    if (NOT_THE_WORDS.test(why) || (/^claimsSupported failed/.test(why) && onlyInPictures(item, why))) return why;
  }
  const facts = judge?.review?.facts;
  return facts?.supported === false && onlyInPictures(item, facts.unsupported) ? `unsupported: ${facts.unsupported}` : null;
}

/** Is there a peer review of the version in force on this record? An older one says nothing the rescue may act on. */
const reviewed = (judge) => Boolean(judge?.review) && typeof judge.review === 'object' && judge.review.v === PEER_REVIEW_VERSION;

/**
 * The peer review held it as the same post again: `why`, or null. Other words do not make it another post. Only a
 * review of the version in force counts: failedPeerChecks answers "no peer review on record" on every check for any
 * other, and that is no finding of a repeat.
 */
export function heldAsRepeat(item) {
  const judge = item?.critique?.judge;
  return (reviewed(judge) ? failedPeerChecks(judge, { strict: strictReview(item) }) : []).find((p) => p.check === 'duplicate')?.why ?? null;
}

const roundOf = (note) => (note && typeof note === 'object' ? (Number.isInteger(note.round) && note.round > 0 ? note.round : 1) : 0);
/** How many tries at a rewrite this draft has had, kept or thrown away. A note from before the count was kept is one. */
export const rewritesSpent = (item) => Math.max(roundOf(item?.critique?.rewrite), roundOf(item?.captionBy?.afterJudge));

/**
 * The same draft with one more try counted and its words untouched: for a rewrite that the code checks threw away, or
 * that came back unusable. Without it such a try cost nothing, a draft could be tried again on every new commit, and
 * one whose rewrite never passes the checks was never handed on to its maker. The count sits where rewritesSpent reads
 * it: `captionBy.afterJudge` for a planner's piece (its `critique` holds the judge's record and nothing else), else
 * `critique.rewrite`. The judge's record stays: it is still the verdict on these words.
 */
export function spendRewrite(item) {
  const note = (old) => ({ ...(old && typeof old === 'object' ? old : {}), round: rewritesSpent(item) + 1, discarded: (Number.isInteger(old?.discarded) ? old.discarded : 0) + 1 });
  if (plannerMade(item)) return { ...item, captionBy: { ...item.captionBy, afterJudge: note(item.captionBy?.afterJudge) } };
  return { ...item, critique: { ...item.critique, rewrite: note(item.critique?.rewrite) } };
}

/**
 * Who can write this draft's words again, or null: `planner` (captions/after-judge.mjs: a planner's reel or carousel
 * whose caption is still the model's own), `by-hand` (captions/by-hand.mjs: any other reel), `photo` (rewrite-drafts.mjs).
 * A daily story has no caption, and a carousel made by hand has its words on its slides.
 */
export function writerOf(item) {
  if (!item || typeof item !== 'object' || item.approval || typeof item.body !== 'string') return null;
  if (plannerMade(item)) return (isReelItem(item) || item.mediaKind === 'carousel') && item.captionBy?.bodyHash === bodyHash(item.body) ? 'planner' : null;
  if (isReelItem(item)) return 'by-hand';
  return !hasOwnLane(item) && item.critique !== null && typeof item.critique === 'object' ? 'photo' : null;
}

/** The judge's verdict on exactly these words, or null. `signed`: only one the sign step signed counts (the default; the rewrite step of the same run reads it before it is signed). */
function verdictOn(item, signed) {
  const judge = item?.critique?.judge;
  if (!judge || typeof judge !== 'object' || judge.model !== JUDGE_MODEL || judge.bodyHash !== bodyHash(judgedContent(item))) return null;
  if (signed && (typeof judge.sig !== 'string' || judge.sig === '' || !reviewed(judge))) return null;
  return judge;
}

const answer = (remedy, cause, why = '') => ({ remedy, cause, why });

/**
 * `{ remedy, cause, why }` for one draft. `reasons` are the judge's written reasons by dimension, when this run has
 * them (they are never committed); without them a hold on the pictures cannot be told from one on the words, and the
 * rewrite is tried. `signed: false` is for the rewrite step, which runs before the sign step of its own run.
 */
export function remedyOf(item, { reasons = {}, signed = true } = {}) {
  if (item?.approval) return answer('none', 'approved');
  const judge = verdictOn(item, signed);
  if (!judge) return answer('none', 'no-verdict');
  const strict = strictReview(item);
  const low = lowOf(judge);
  const peer = reviewed(judge) ? failedPeerChecks(judge, { strict }) : [];
  if (low.length === 0 && peer.length === 0) return answer('none', 'passed');
  const repeat = heldAsRepeat(item);
  if (repeat) return answer('replace', 'duplicate', repeat);
  const pictures = heldOnPictures(item, reasons);
  if (pictures) return answer('replace', 'pictures', pictures);
  // A strict piece judged before its facts were checked is judged once more (judge-target.mjs needsFactsJudge), not rewritten.
  if (strict && !judge.review?.facts) return answer('none', 'facts-unchecked');
  const writer = writerOf(item);
  if (!writer) return answer('replace', 'no-writer', item.mediaKind === 'story' ? 'the words of a story are drawn on its picture' : 'nothing here can write these words again');
  if (rewritesSpent(item) >= MAX_REWRITES) return answer('replace', 'rewrites-spent', `still held after ${MAX_REWRITES} tries at a rewrite`);
  const facts = peer.find((p) => p.check === 'facts' && judge.review.facts?.supported === false);
  return answer('rewrite', facts ? 'facts' : 'words', facts ? facts.why : [...low.map((d) => `${d} ${judge.scores?.[d]}`), ...peer.map((p) => `${p.check}: ${p.why}`)].join(' | '));
}

/**
 * For the held-back line in the approval channel: what the same-day rescue does with this hold, in one plain sentence,
 * or null when the draft holds no signed, held verdict. The last word on a draft is never silence. `reasons` are the
 * judge's written reasons by dimension, when the run has them: they tell a hold on the film from one on the words.
 */
export function afterHold(item, { reasons = {}, last = false } = {}) {
  const { remedy, cause } = remedyOf(item, { reasons });
  // `last`: the run that picked this held draft up again changed nothing, and no further run comes for this commit.
  if (remedy === 'rewrite') return last ? 'No rewrite of it could be made this time, so it stays held as it is' : 'It gets new words and is judged again';
  if (cause === 'pictures') return 'The film or the picture itself was refused, and new words do not mend that';
  if (cause === 'rewrites-spent') return `Still held after ${MAX_REWRITES} tries at new words, so it is not rewritten again`;
  if (cause === 'duplicate') return 'New words do not make a repeat another post, so it is not rewritten';
  if (cause === 'no-writer') return 'Nothing can write this kind of post again, so it stays held';
  return null;
}

/**
 * Can this piece still go out at `now` (ms)? A piece with a lane of its own has its deadline (reelDeadline: news 48
 * hours, a dated piece its own date); a photo post is retired 48 hours after its slot. A time nobody can read: no.
 */
export function stillInTime(item, now) {
  const until = hasOwnLane(item) ? reelDeadline(item) : Date.parse(item?.scheduledAt) + NEWS_LIFE_HOURS * 3_600_000;
  return Number.isFinite(until) && now < until;
}

/**
 * For the sweep and the judge workflow: a signed, held verdict that a rewrite can still answer, on a piece that can
 * still go out. Mending a draft whose time is over would cost the calls and post nothing.
 */
export const needsRescue = (item, { now = Date.now() } = {}) => remedyOf(item).remedy === 'rewrite' && stillInTime(item, now);
