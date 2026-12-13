// What the writer is told about a rejected draft, in words it can act on (docs/decisions.md 2026-12-12
// "One extra rewrite"). Wording only: nothing here decides whether a draft passes.

import { WRITING_THRESHOLDS, headlineLeadOverlap, type DraftCheckHit } from '@swift2/shared';
import type { ComposeTrace } from './compose-post';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORES, type JudgeDimension } from './judge-prompt';

const DRAFT_FIX: Record<string, string> = {
  stock_closer: 'a stock line that could end any story; cut it and end on a stated fact',
  process_text: 'the post describes our material or how the news was gathered; cut that sentence, readers only get the news',
  hedge_said_to: 'a hedge that names nobody; name who says it, and state it plainly only if the fact is confirmed',
  oscar_not_nominated: 'not what the FACTS say: it has only qualified; use their word (qualified, eligible or shortlisted), never nominated',
};

const GATE_FIX: Record<string, string> = {
  hedge_overuse: `too many hedges ("according to", "reportedly", "per X"); none in the lead, at most ${WRITING_THRESHOLDS.bodyMaxHedges} in the body`,
  lead_body_overlap: 'the body repeats whole phrases of the lead; say something new instead',
  body_self_repeat: 'two body sentences say the same thing; cut one',
  attribution_repeat: 'an outlet is credited more than once; credit it once',
  attribution_unknown_outlet: 'the body credits an outlet that no fact is attributed to; credit only outlets named in the FACTS',
  voice_sentence_has_fact: 'a sentence with empty refs states something checkable; cite its source or cut it',
  thin_substance: 'the body has almost no names or dates; use the specifics in the FACTS',
};

/** Says what the bare `headline_lead_overlap` code means, with the measured share. */
export function overlapFeedback(headline: string, lead: string | undefined): string {
  const share = lead ? ` (${Math.round(headlineLeadOverlap(headline, lead) * 100)}% of its words; under ${Math.round(WRITING_THRESHOLDS.headlineLeadOverlapMax * 100)}% is required)` : '';
  return `headline_lead_overlap: the lead's first sentence repeats the headline's words${share}; state the same news in a differently built sentence, with other words wherever a name or title does not force them`;
}

/** Gate reasons, each with its fix; a draft-check reason also names the matched text. */
export function gateFeedback(reasons: readonly string[], draft: { headline: string; lead?: string }, hits: readonly DraftCheckHit[] = []): string[] {
  return reasons.map((reason) => {
    if (reason === 'headline_lead_overlap') return overlapFeedback(draft.headline, draft.lead);
    const hit = hits.filter((h) => h.reason === reason).at(-1);
    if (hit) return `${reason}: "${hit.match}" is ${DRAFT_FIX[reason.split(':')[0]!]}`;
    return GATE_FIX[reason] ? `${reason}: ${GATE_FIX[reason]}` : reason;
  });
}

const CUT_BACKGROUND = 'cut background the story does not need (old tours, chart history, past awards, era dates) and tell this one story as a fan would tell a friend, not as a list of facts; a shorter body is better, but keep it above 120 words';

/** The judge's complaints: every dimension under its bar, with its own reason. */
export function judgeFeedback(scores: Record<JudgeDimension, number>, reasons: Partial<Record<JudgeDimension, string>> = {}): string[] {
  const failed = JUDGE_DIMENSIONS.filter((d) => scores[d] < JUDGE_MIN_SCORES[d]);
  return [
    ...failed.map((d) => `${d} scored ${scores[d]}/5: ${reasons[d] || 'no reason given'}`),
    ...(failed.includes('voice') || failed.includes('non_repetition') ? [CUT_BACKGROUND] : []),
  ];
}

/** Everything the extra rewrite must fix: the held draft's gate and judge reasons, then what an earlier draft was sent back for. */
export function extraRewriteReasons(headline: string, trace: ComposeTrace): string[] {
  const now = [
    ...gateFeedback(trace.gateReasons ?? [], { headline, lead: trace.lead }, trace.draftChecks),
    ...(trace.judgeScores ? judgeFeedback(trace.judgeScores, trace.judgeReasons) : []),
  ];
  const codes = new Set(now.map((reason) => reason.split(':')[0]));
  const earlier = (trace.firstRejection ?? []).filter((reason) => !codes.has(reason.split(':')[0]) && reason !== CUT_BACKGROUND && !/ scored \d\/5/.test(reason));
  return [...now, ...earlier.map((reason) => `do not bring back an earlier fault: ${reason}`)];
}
