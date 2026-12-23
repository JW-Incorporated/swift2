// What a refused draft's one rewrite is told about the PEER REVIEW (lib/peer-review.mjs), next to the judge's four
// scores. Until 2026-12-22 the rewrite pass and the same-day rescue only knew the four scores. A caption held back
// as not engaging, not in a fan's voice (or, at the strict bar, not specific enough) therefore got no rewrite at all ("no failing judge record to rewrite
// from"), or was rewritten for its scores, passed them and was held on the peer check nobody had told the writer
// about (#7897: 4/4/4/4 after the rewrite, held on engaging 3). It then died with a line in a PR nobody reads.
//
// A strict piece held only on `specific` 4 of 5 (every fact supported) is rewritten too: see specificOnly.
// The bar does not move: the rewrite is still one per draft, and its result goes back through the same judge and
// the same peer review. A duplicate is not handed to the rewriter: new words do not make it another post.
// Pure, so judge-drafts.mjs, rewrite-drafts.mjs, captions/after-judge.mjs, rescue-refused-draft.mjs and formats/history.mjs share it.
import { PEER_REVIEW_SYSTEM_PROMPT, STRICT_SPECIFIC_MIN, failedPeerChecks } from './peer-review.mjs';
import { strictReview } from './reel-item.mjs';

/** The peer checks that new words can mend. */
export const REWRITABLE_PEER_CHECKS = ['engaging', 'voice'];
/**
 * The strict bar's "facts" check holds a piece for two different reasons (docs/decisions.md 2026-12-21, addendum 2026-12-22).
 * Only the second is mended by new words: every fact IS supported but the judge's `specific` is 4 and the bar is 5. An
 * unsupported fact, or facts that were never checked, stays final: a rewrite cannot be trusted to remove or re-source them.
 */
export const specificOnly = (judge) => judge?.review?.facts?.supported === true && Number.isInteger(judge.scores?.specific) && judge.scores.specific < STRICT_SPECIFIC_MIN;
/** What the rewriter is told for a specific-only hold: sharper, and nothing new. */
export const SPECIFIC_ONLY_NOTE = "every fact in the caption is backed by the sources, but the caption is not specific enough (a piece nobody else ticks needs a 5). Make it more specific using ONLY facts the story sources and the film or slides already give you: a name, a date, a number or a detail that is there. Add no claim that they do not state.";
/** The reviewer's own reason travels to the rewriter in full, up to this many characters (the signed record keeps 120). */
export const PEER_REASON_MAX = 600;

/** The reviewer's rubric lines for those checks, taken from its own prompt so the two can never drift apart. */
export const PEER_RUBRIC = PEER_REVIEW_SYSTEM_PROMPT.split('\n').filter((line) => /^(?:engaging|swiftieVoice|speaksAsTaylor)\b/.test(line)).join('\n');

const clean = (text) => String(text ?? '').replace(/<\/?(?:caption|judge|sibling|past|post)>/gi, '').replace(/\s+/g, ' ').trim().slice(0, PEER_REASON_MAX);

/**
 * `[{ check, why, reason }]` for every rewritable peer check this draft's judge record fails (engaging, voice, and the
 * facts check when only `specific` is short); empty when it has no
 * peer review, passes it, is a duplicate, or fails only on what a rewrite cannot mend. `why` is the short recorded form
 * (failedPeerChecks); `reason` is the reviewer's full sentence when this run still has it (`full`, from --reasons-out).
 */
export function peerHolds(item, full = {}) {
  const judge = item?.critique?.judge;
  if (!judge?.review) return [];
  const failed = failedPeerChecks(judge, { strict: strictReview(item) });
  // A duplicate ends it: on a deterministic hit the reviewer was never asked, so engaging and voice are only "not reviewed".
  if (failed.some((f) => f.check === 'duplicate')) return [];
  return failed
    .filter((f) => REWRITABLE_PEER_CHECKS.includes(f.check) || (f.check === 'facts' && specificOnly(judge)))
    // "judge onVoice 3/5" only repeats a low score the rewriter is already told about; "not reviewed" tells it nothing.
    .filter((f) => f.check === 'facts' || (!/^judge /.test(f.why) && f.why !== 'not reviewed'))
    .map((f) => ({ check: f.check, why: f.why, reason: f.check === 'facts' ? SPECIFIC_ONLY_NOTE : clean(full?.[f.check]) }));
}

/** The strict judge listed a statement it could not find in the sources (docs/decisions.md 2026-12-23): rewritten, from the sources only. */
export const factsUnsupported = (judge) => judge?.review?.facts?.supported === false;
/** What the rewriter is told then. It cannot change a film or a slide, so a statement that is only there stays the judge's to refuse. */
export const UNSUPPORTED_NOTE = 'the judge could not find this in the sources. Take every such statement out of the caption, or say only what the sources state. Use ONLY facts that the story sources, the film\'s own words or the slides give you, and put no other claim in its place. The film and the slides cannot change.';

/**
 * What the REWRITE is told of the peer review: peerHolds, and a strict piece's unsupported fact as well. Only the
 * rewriters read this. peerHolds keeps its meaning for the readers that ask "was it refused for its words" (the
 * same-day rescue, formats/history.mjs scoredTooLow): an unsupported fact may sit in the film, where no new words reach it.
 */
export function rewriteHolds(item, full = {}) {
  const holds = peerHolds(item, full);
  const judge = item?.critique?.judge;
  if (!judge?.review || !factsUnsupported(judge) || !strictReview(item)) return holds;
  const failed = failedPeerChecks(judge, { strict: true });
  const facts = failed.find((f) => f.check === 'facts');
  return facts && !failed.some((f) => f.check === 'duplicate') ? [...holds, { check: 'facts', why: facts.why, reason: UNSUPPORTED_NOTE }] : holds;
}

/** One line per hold for the rewriter's <judge> block. */
export const peerHoldLines = (holds) => holds.map((h) => (h.check === 'facts' ? `peer review, facts: ${clean(h.why)}. ${h.reason}` : `peer review, ${h.check}: ${clean(h.why)}${h.reason && !h.why.includes(h.reason) ? `. The reviewer wrote: ${h.reason}` : ''}`));

/** How a hold is named in a summary line and in the rescue's close comment. */
export const peerHoldName = (h) => `peer review ${h.check}`;
