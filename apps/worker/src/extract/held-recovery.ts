// A new story that matches a HELD item used to disappear into it: the merge kept the hold, so a
// stronger report of the same event was never seen (docs/decisions.md 2026-12-12). When the hold was
// about importance or wording, the new story is judged again on the combined evidence. If it passes it
// goes on as a normal new item (every gate, cap and redline still applies) and the held row is folded
// into it, so the event still has one open row. Anything else keeps the old behaviour.

import type { SupabaseClient } from '@supabase/supabase-js';
import { evaluateSameEventGate, type DedupeCandidateRow, type DedupeDecision, type EvaluateOptions } from './dedupe-gate';
import { mergeFactLists } from './dedupe-merge';
import type { ExtractStageResult } from './extract-stage-result';
import { recordExtractOutcome } from './extract-outcome';
import { assessSignificance, recordSignificance } from './significance-stage';
import type { SignificanceVerdictRecord } from './significance-prompt';
import type { ExtractUsageStore } from './usage-store';
import { recordV2Attempt, V2_MAX_ATTEMPTS } from './v2-retry';
import type { V2Item } from './v2-stage';
import { markDuplicateMerged, type ClusterSource } from './write-knowledge';

/** An event first seen longer ago than this is never published as new by a recovery. */
export const RECOVERY_MAX_EVENT_AGE_DAYS = 3;

/** Only importance and writing holds may be judged again. Caps, retires, redlines, image holds and unknown reasons never are. */
export function isRecoverableHold(reason: string | null | undefined): boolean {
  return /^(?:not_notable|writing_quality):/.test(reason ?? '');
}

/** The earliest of the two dates, or undefined when either is not an ISO date. */
export function earliestEventDate(a: string | null | undefined, b: string | null | undefined): string | undefined {
  const dates = [a, b].map((date) => (date ?? '').slice(0, 10));
  if (dates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) return undefined;
  return dates.sort()[0];
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

export interface Recovered {
  item: V2Item;
  sources: ClusterSource[];
  verdict: SignificanceVerdictRecord;
  heldId: string;
  heldImageUrl: string | null;
}

export type HeldRecovery =
  /** Not recoverable: fold into the matched item as before. */
  | { action: 'keep' }
  /** The judge was unavailable: the story stays pending. */
  | { action: 'retry' }
  /** A visible item (or vault moment/video) already covers the event: act on that match instead. */
  | { action: 'redirect'; decision: DedupeDecision }
  | { action: 'stand_alone'; recovered: Recovered };

export interface HeldRecoveryArgs {
  db: SupabaseClient;
  result: ExtractStageResult;
  usage: ExtractUsageStore;
  significance: ExtractUsageStore | undefined;
  candidates: readonly DedupeCandidateRow[];
  candidateId: string;
  story: { id: string; v2_attempts?: number };
  item: V2Item;
  sources: readonly ClusterSource[];
  gateOptions: EvaluateOptions;
  today: string;
}

/** Decides what happens to a story the same-event gate merged into `candidateId`. Throws only what the same-event gate throws. */
export async function recoverFromHeldMatch(args: HeldRecoveryArgs): Promise<HeldRecovery> {
  const { db, result, story, item, sources, candidates } = args;
  const held = candidates.find((candidate) => candidate.id === args.candidateId);
  if (!held || held.redlineOk !== false || held.retractedAt || !isRecoverableHold(held.holdReason) || !held.facts?.length) {
    return { action: 'keep' };
  }
  const log = (action: string, detail = ''): void => console.log(
    `news-worker: held_recovery action=${action} story=${story.id} held=${held.id} from=${held.holdReason}${detail}`,
  );
  const keep = (why: string, detail = ''): HeldRecovery => {
    result.heldRecoveryKept[why] = (result.heldRecoveryKept[why] ?? 0) + 1;
    log('kept', ` why=${why}${detail}`);
    return { action: 'keep' };
  };

  const observedOn = earliestEventDate(held.observedOn, item.observedOn);
  if (!observedOn) return keep('no_event_date');
  if (daysBetween(observedOn, args.today) > RECOVERY_MAX_EVENT_AGE_DAYS) return keep('old_event', ` observed_on=${observedOn}`);

  const combined = mergeFactLists(item.facts, held.facts, sources, held.sources);
  const evidence: V2Item = { ...item, observedOn, facts: combined.mergedFacts };
  const assessed = await assessSignificance(args.significance, evidence, combined.mergedSources);
  if (assessed.kind === 'deferred') {
    if (assessed.reason === 'budget_exhausted') result.significanceBudgetExhausted = true;
    recordSignificance(result, assessed);
    // The last attempt folds the story in as before, so a long outage cannot lose its facts.
    if ((story.v2_attempts ?? 0) + 1 >= V2_MAX_ATTEMPTS) return keep('judge_unavailable');
    await recordExtractOutcome(db, result, story.id, 'deferred', 'recovery_deferred', { sources });
    await recordV2Attempt(db, result, story.id, story.v2_attempts, 'recovery_deferred');
    return { action: 'retry' };
  }
  if (assessed.kind === 'hold') return keep('still_held', ` verdict=${assessed.holdReason}`);

  // The gate returns one match and does not prefer visible rows, so ask again about visible rows only.
  // Only the new story's own facts go in: a visible post must not absorb what the held row said.
  const visible = candidates.filter((candidate) => candidate.id !== held.id && candidate.redlineOk === true);
  const decision = await evaluateSameEventGate(args.usage, visible, item, undefined, args.gateOptions);
  if (decision.action !== 'publish') {
    result.heldRecoveryRedirected += 1;
    log('matched_visible', ` next=${decision.action}`);
    return { action: 'redirect', decision };
  }

  recordSignificance(result, assessed);
  log('stand_alone', ` tier=${assessed.verdict.tier} observed_on=${observedOn} facts=${combined.mergedFacts.length} sources=${combined.mergedSources.length}`);
  return {
    action: 'stand_alone',
    recovered: {
      item: evidence, sources: combined.mergedSources, verdict: assessed.verdict, heldId: held.id, heldImageUrl: held.imageUrl,
    },
  };
}

/** Folds the old held row into the row that replaced it. It was never visible; its hold reason stays for the record. */
export async function foldHeldRow(
  db: SupabaseClient, result: ExtractStageResult, heldId: string, written: { id: string; redlineOk: boolean; holdReason?: string },
): Promise<void> {
  result.heldRecovered += written.redlineOk ? 1 : 0;
  console.log(`news-worker: held_recovery action=written held=${heldId} into=${written.id} visible=${written.redlineOk} hold=${written.holdReason ?? 'none'}`);
  try {
    await markDuplicateMerged(db, heldId, written.id);
  } catch (error) {
    result.errors.push(`held recovery could not fold ${heldId} into ${written.id}: ${(error as Error).message}`);
  }
}
