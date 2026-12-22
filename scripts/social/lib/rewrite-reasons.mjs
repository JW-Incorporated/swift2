// What a refused draft's one rewrite is told about the PEER REVIEW (lib/peer-review.mjs), next to the judge's four
// scores. Until 2026-12-22 the rewrite pass and the same-day rescue only knew the four scores. A caption held back
// as not engaging or not in a fan's voice therefore got no rewrite at all ("no failing judge record to rewrite
// from"), or was rewritten for its scores, passed them and was held on the peer check nobody had told the writer
// about (#7897: 4/4/4/4 after the rewrite, held on engaging 3). It then died with a line in a PR nobody reads.
//
// The bar does not move: the rewrite is still one per draft, and its result goes back through the same judge and
// the same peer review. A duplicate is not handed to the rewriter: new words do not make it another post.
// Pure, so judge-drafts.mjs, rewrite-drafts.mjs, captions/after-judge.mjs and rescue-refused-draft.mjs share it.
import { PEER_REVIEW_SYSTEM_PROMPT, failedPeerChecks } from './peer-review.mjs';
import { strictReview } from './reel-item.mjs';

/** The peer checks that new words can mend. */
export const REWRITABLE_PEER_CHECKS = ['engaging', 'voice'];
/** The reviewer's own reason travels to the rewriter in full, up to this many characters (the signed record keeps 120). */
export const PEER_REASON_MAX = 600;

/** The reviewer's rubric lines for those checks, taken from its own prompt so the two can never drift apart. */
export const PEER_RUBRIC = PEER_REVIEW_SYSTEM_PROMPT.split('\n').filter((line) => /^(?:engaging|swiftieVoice|speaksAsTaylor)\b/.test(line)).join('\n');

const clean = (text) => String(text ?? '').replace(/<\/?(?:caption|judge|sibling|past|post)>/gi, '').replace(/\s+/g, ' ').trim().slice(0, PEER_REASON_MAX);

/**
 * `[{ check, why, reason }]` for every rewritable peer check this draft's judge record fails; empty when it has no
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
    .filter((f) => REWRITABLE_PEER_CHECKS.includes(f.check))
    // "judge onVoice 3/5" only repeats a low score the rewriter is already told about; "not reviewed" tells it nothing.
    .filter((f) => !/^judge /.test(f.why) && f.why !== 'not reviewed')
    .map((f) => ({ check: f.check, why: f.why, reason: clean(full?.[f.check]) }));
}

/** One line per hold for the rewriter's <judge> block. */
export const peerHoldLines = (holds) => holds.map((h) => `peer review, ${h.check}: ${clean(h.why)}${h.reason && !h.why.includes(h.reason) ? `. The reviewer wrote: ${h.reason}` : ''}`);

/** How a hold is named in a summary line and in the rescue's close comment. */
export const peerHoldName = (h) => `peer review ${h.check}`;
