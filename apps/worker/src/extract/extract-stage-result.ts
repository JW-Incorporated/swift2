import { DAILY_TEXT_CAP_HOLD, TIER2_CAP_HOLD } from './daily-text-cap';

export interface ExtractStageResult {
  clustersConsidered: number;
  extracted: number;
  /** News items published. `extracted` also counts fan-signal records. */
  itemsPublished: number;
  screenedOut: number;
  skipped: number;
  deferred: number;
  theoriesUpserted: number;
  abandonedTheories: number;
  countdownsResolved: number;
  dedupeMerged: number;
  /** Merges whose target was held before the merge; mergeReleased counts those that ended visible. */
  mergedIntoHeld: number;
  mergeReleased: number;
  /** Stories matched to a held item (held-recovery.ts): published in its place, sent to another match, or not published with the held row left alone (by reason). */
  heldRecovered: number;
  heldRecoveryRedirected: number;
  heldRecoveryKept: Record<string, number>;
  /** Drafts held only for their writing that got their one extra rewrite, and those that passed it. */
  writingRetries: number;
  writingRetryPassed: number;
  dedupeDiscarded: number;
  dedupeHeld: number;
  attachedToVideo: number;
  /** Discards by reason (duplicate_of_moment, legacy_item_vs_v2_original, no_new_info, ...). */
  dedupeDiscardReasons: Record<string, number>;
  /** Two-pass writer: rows rejected for quality (also counted in heldPassReasons). */
  v2Held: number;
  /** Items held because the era already published its daily text cap (also counted in v2Held). */
  dailyTextCapHeld: number;
  /** Two-pass writer: transient writer/judge deferrals left for the next cycle. */
  v2Deferred: number;
  /** Two-pass writer: items that came back without facts, left for the next cycle. */
  v2MissingFacts: number;
  /** Two-pass writer: stories marked extracted after V2_MAX_ATTEMPTS failed attempts. */
  v2GaveUp: number;
  v2GaveUpReasons: Record<string, number>;
  /** True when the cycle stopped early because the day's writer budget was spent. */
  writerBudgetExhausted: boolean;
  /** Significance stage: holds by `not_notable:<rule|judge>` reason (shadow mode counts what it would hold). */
  significanceHeld: Record<string, number>;
  /** Significance stage: judge deferrals (error, budget, invalid) left for the next cycle. */
  significanceDeferred: number;
  /** Significance stage: final-attempt judge outages resolved by the rule-based fallback. */
  significanceFallback: number;
  /** Significance stage: true when the judge budget (per run or per day) ran out this cycle. */
  significanceBudgetExhausted: boolean;
  /** Tier-2 items held by the daily tier-2 cap (also counted in v2Held). */
  tier2CapHeld: number;
  /** Significance stage: verdicts per tier, keyed '1' | '2' | '3'. */
  tierCounts: Record<string, number>;
  heldImagesChecked: number;
  heldImagesPublished: number;
  /** Embed pass (embed-pass.ts): videos verified, embeds set on published items, embeds removed because the id is now curated. */
  embedsChecked: number;
  embedsAttached: number;
  embedsCleared: number;
  /** Embed pass failures; logged as warnings, never added to `errors`. */
  embedPassWarnings: number;
  theoryHoldReasons: Record<string, number>;
  heldPassReasons: Record<string, number>;
  /** Fresh-draft check trips by gate reason (stock_closer:*, process_text:*, hedge_said_to), every attempt counted. */
  draftCheckTrips: Record<string, number>;
  /** Stories whose advisory-only rewrite did not publish, so the original draft was judged instead. */
  draftFallbacksToOriginal: number;
  /** Extract-outcome writes that failed (logged, never in `errors`); a missing column is schema-pending instead. */
  outcomeRecordFailed: number;
  errors: string[];
}

export function emptyResult(): ExtractStageResult {
  return {
    clustersConsidered: 0,
    extracted: 0,
    itemsPublished: 0,
    screenedOut: 0,
    skipped: 0,
    deferred: 0,
    theoriesUpserted: 0,
    abandonedTheories: 0,
    countdownsResolved: 0,
    dedupeMerged: 0,
    mergedIntoHeld: 0,
    mergeReleased: 0,
    heldRecovered: 0,
    heldRecoveryRedirected: 0,
    heldRecoveryKept: {},
    writingRetries: 0,
    writingRetryPassed: 0,
    dedupeDiscarded: 0,
    dedupeHeld: 0,
    attachedToVideo: 0,
    dedupeDiscardReasons: {},
    v2Held: 0,
    dailyTextCapHeld: 0,
    v2Deferred: 0,
    v2MissingFacts: 0,
    v2GaveUp: 0,
    v2GaveUpReasons: {},
    writerBudgetExhausted: false,
    significanceHeld: {},
    significanceDeferred: 0,
    significanceFallback: 0,
    significanceBudgetExhausted: false,
    tier2CapHeld: 0,
    tierCounts: {},
    heldImagesChecked: 0,
    heldImagesPublished: 0,
    embedsChecked: 0,
    embedsAttached: 0,
    embedsCleared: 0,
    embedPassWarnings: 0,
    theoryHoldReasons: {},
    heldPassReasons: {},
    draftCheckTrips: {},
    draftFallbacksToOriginal: 0,
    outcomeRecordFailed: 0,
    errors: [],
  };
}

export function recordDiscard(result: ExtractStageResult, decision: { reason?: string; momentId?: string }): void {
  const reason = decision.momentId ? 'duplicate_of_moment' : (decision.reason ?? 'no_new_info');
  result.dedupeDiscardReasons[reason] = (result.dedupeDiscardReasons[reason] ?? 0) + 1;
}

/** One log line and one count per fresh-draft check trip, plus a line for an advisory re-trip and for a fallback to the original draft. */
export function recordDraftChecks(
  result: ExtractStageResult,
  storyId: string,
  trace: {
    draftChecks?: readonly { reason: string; match: string }[];
    advisoryAfterRewrite?: readonly string[];
    fellBackToOriginal?: boolean;
  } | undefined,
): void {
  for (const hit of trace?.draftChecks ?? []) {
    result.draftCheckTrips[hit.reason] = (result.draftCheckTrips[hit.reason] ?? 0) + 1;
    console.log(`news-worker: draft check story=${storyId} check=${hit.reason} matched=${JSON.stringify(hit.match)}`);
  }
  if (trace?.advisoryAfterRewrite?.length) {
    console.log(`news-worker: draft check story=${storyId} advisory_after_rewrite=${trace.advisoryAfterRewrite.join(',')} (ignored)`);
  }
  if (trace?.fellBackToOriginal) {
    result.draftFallbacksToOriginal += 1;
    console.log(`news-worker: draft check story=${storyId} rewrite did not publish; judged the original draft instead`);
  }
}

export function recordV2Hold(result: ExtractStageResult, reason: string): void {
  result.v2Held += 1;
  if (reason === DAILY_TEXT_CAP_HOLD) result.dailyTextCapHeld += 1;
  if (reason === TIER2_CAP_HOLD) result.tier2CapHeld += 1;
  result.heldPassReasons[reason] = (result.heldPassReasons[reason] ?? 0) + 1;
}
