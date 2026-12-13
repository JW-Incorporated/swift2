// A new story that matches a HELD item used to disappear into it: the merge kept the hold, so a
// stronger report of the same event was never seen (docs/decisions.md 2026-12-12). When the hold was
// about importance or wording, the new story now gets its own chance, on its own facts and sources
// only. The held row is context for matching and nothing else: none of its text, facts, sources,
// tags or image reaches the judge, the writer or the card. If the story publishes, the held row points
// at it; if it does not, the held row stays as it was and no merge runs.

import type { SupabaseClient } from '@supabase/supabase-js';
import { screenTopic } from '@swift2/shared/redline';
import { evaluateSameEventGate, type DedupeCandidateRow, type DedupeDecision, type EvaluateOptions } from './dedupe-gate';
import type { ExtractStageResult } from './extract-stage-result';
import { factsAreClean } from './fact-redline';
import { recordExtractOutcome } from './extract-outcome';
import { assessSignificance, recordSignificance } from './significance-stage';
import type { SignificanceVerdictRecord } from './significance-prompt';
import type { ExtractUsageStore } from './usage-store';
import { recordV2Attempt, V2_MAX_ATTEMPTS } from './v2-retry';
import type { V2Item } from './v2-stage';
import { markDuplicateMerged, type ClusterSource } from './write-knowledge';

/** An event first seen longer ago than this is never published as new by a recovery. */
export const RECOVERY_MAX_EVENT_AGE_DAYS = 3;
/** Times the model may reject one event's importance before it is never asked again, the held item's own rejection included. */
export const MAX_REJECTIONS_PER_EVENT = 2;

/** Only importance and writing holds may be passed over. Caps, retires, redlines, image holds and unknown reasons never are. */
export function isRecoverableHold(reason: string | null | undefined): boolean {
  return /^(?:not_notable|writing_quality):/.test(reason ?? '');
}

/** The earliest of the two dates, or undefined when either is not an ISO date. */
export function earliestEventDate(a: string | null | undefined, b: string | null | undefined): string | undefined {
  const dates = [a, b].map((date) => (date ?? '').slice(0, 10));
  if (dates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) return undefined;
  return dates.sort()[0];
}

interface Screened { headline: string; summary: string; detail: string; tags?: readonly string[]; entities?: readonly string[]; facts?: readonly { claim: string }[] | null; redlineFact?: boolean }

/** The stored hold reason hides a redline hit behind an importance hold, so the text itself is screened. */
function hitsRedline(row: Screened): boolean {
  return [row.headline, row.summary, row.detail, ...(row.tags ?? []), ...(row.entities ?? [])]
    .some((text) => Boolean(text) && screenTopic(text) !== null) || row.redlineFact === true || !factsAreClean(row.facts);
}

/** Passed every gate but the picture, so an ordinary merge may still complete it. */
function waitsForImage(row: DedupeCandidateRow): boolean {
  return !row.retractedAt && (row.holdReason === 'missing_image' || row.holdReason === 'image_host_not_allowlisted') && !hitsRedline(row);
}

/** Model rejections of the event so far, from the stored row. A rule hold is none, and neither is an item that passed importance and was held for its wording. Undefined without a stored verdict. */
function rejections(verdict: SignificanceVerdictRecord | null | undefined): number | undefined {
  return verdict ? (verdict.model !== 'rules' && verdict.tier === 3 ? 1 : 0) + (verdict.recoveries ?? 0) : undefined;
}

export interface Recovered {
  /** Carries the event's rejections onto the new row. */
  verdict: SignificanceVerdictRecord;
  held: DedupeCandidateRow;
}

export type HeldRecovery =
  /** Not a held item this applies to: the ordinary merge decides. */
  | { action: 'ordinary' }
  /** Recorded and finished: the held row is untouched and nothing is written for the story. */
  | { action: 'kept' }
  /** The judge was unavailable: the story stays pending. */
  | { action: 'retry' }
  /** A visible item (or one waiting for its picture, or a vault moment/video) already covers the event: act on that match instead. */
  | { action: 'redirect'; decision: DedupeDecision }
  | { action: 'stand_alone'; recovered: Recovered };

interface StoryRun {
  db: SupabaseClient;
  result: ExtractStageResult;
  story: { id: string; v2_attempts?: number };
  sources: readonly ClusterSource[];
}

/** The story did not publish: the held row keeps its text, its facts and its reason. */
export async function keepHeld(run: StoryRun, held: DedupeCandidateRow, why: string): Promise<{ action: 'kept' }> {
  const { db, result, story, sources } = run;
  result.heldRecoveryKept[why] = (result.heldRecoveryKept[why] ?? 0) + 1;
  console.log(`news-worker: held_recovery action=kept story=${story.id} held=${held.id} from=${held.holdReason} why=${why}`);
  await recordExtractOutcome(db, result, story.id, 'merged', `held_kept:${why}`, { sources, mergedIntoItem: held.id });
  return { action: 'kept' };
}

export interface HeldRecoveryArgs extends StoryRun {
  usage: ExtractUsageStore;
  significance: ExtractUsageStore | undefined;
  candidates: readonly DedupeCandidateRow[];
  candidateId: string;
  item: V2Item;
  gateOptions: EvaluateOptions;
  today: string;
}

/** Decides what happens to a story the same-event gate merged into `candidateId`. */
export async function recoverFromHeldMatch(args: HeldRecoveryArgs): Promise<HeldRecovery> {
  const { db, result, story, item, sources, candidates, usage } = args;
  const held = candidates.find((candidate) => candidate.id === args.candidateId);
  if (!held || held.redlineOk !== false || held.retractedAt || !isRecoverableHold(held.holdReason)) return { action: 'ordinary' };
  const keep = (why: string) => keepHeld(args, held, why);

  // The story's summary and detail are a first draft the writer replaces; writeCurrentItem screens the final text.
  if (hitsRedline(held) || hitsRedline({ ...item, summary: '', detail: '' })) return keep('redline');
  // Either report can show the event is old. The published date stays the new story's own.
  const observedOn = earliestEventDate(held.observedOn, item.observedOn);
  if (!observedOn) return keep('no_event_date');
  if ((Date.parse(args.today) - Date.parse(observedOn)) / 86_400_000 > RECOVERY_MAX_EVENT_AGE_DAYS) return keep('old_event');

  // The gate returns one match, so each question needs its own rows. First: was this event already
  // taken down, retired, capped or stopped by a redline in another row?
  const others = candidates.filter((row) => row.id !== held.id);
  const blocked = others.filter((row) => row.redlineOk !== true && !waitsForImage(row)
    && (row.retractedAt || !isRecoverableHold(row.holdReason) || hitsRedline(row)));
  if (blocked.length > 0) {
    const match = await evaluateSameEventGate(usage, blocked, item);
    if (match.action === 'hold') return { action: 'redirect', decision: match };
    if (match.action !== 'publish') return keep('blocked_event');
  }
  // Second: does something visible, or waiting only for a picture, already cover it?
  const covering = others.filter((row) => row.redlineOk === true || waitsForImage(row));
  const decision = await evaluateSameEventGate(usage, covering, item, undefined, args.gateOptions);
  if (decision.action !== 'publish') {
    result.heldRecoveryRedirected += 1;
    console.log(`news-worker: held_recovery action=matched_other story=${story.id} held=${held.id} next=${decision.action}`);
    return { action: 'redirect', decision };
  }

  const rejected = rejections(held.verdict);
  if (rejected === undefined) return keep('no_stored_verdict');
  if (rejected >= MAX_REJECTIONS_PER_EVENT) return keep('rejected_twice');
  const assessed = await assessSignificance(args.significance, item, sources);
  if (assessed.kind === 'deferred') {
    if (assessed.reason === 'budget_exhausted') result.significanceBudgetExhausted = true;
    recordSignificance(result, assessed);
    if ((story.v2_attempts ?? 0) + 1 >= V2_MAX_ATTEMPTS) return keep('judge_unavailable');
    await recordExtractOutcome(db, result, story.id, 'deferred', 'recovery_deferred', { sources });
    await recordV2Attempt(db, result, story.id, story.v2_attempts, 'recovery_deferred');
    return { action: 'retry' };
  }
  if (assessed.kind === 'hold' && assessed.verdict.model !== 'rules') {
    // Only a rejection counts: a story that passes and is then stopped (writing, cap, outage) must leave the event its chance.
    const { error } = await db.from('current_item')
      .update({ significance_verdict: { ...held.verdict!, recoveries: (held.verdict!.recoveries ?? 0) + 1 } }).eq('id', held.id);
    if (error) {
      console.warn(`news-worker: held_recovery could not count a rejection on ${held.id}: ${error.message}`);
      return keep('not_counted');
    }
  }
  if (assessed.kind === 'hold') return keep(assessed.holdReason.replace(/^not_notable:/, 'not_notable_'));

  recordSignificance(result, assessed);
  console.log(`news-worker: held_recovery action=stand_alone story=${story.id} held=${held.id} from=${held.holdReason} tier=${assessed.verdict.tier}`);
  return { action: 'stand_alone', recovered: { verdict: { ...assessed.verdict, recoveries: rejected }, held } };
}

/** The story published: the old held row points at it. It was never visible; its hold reason stays for the record. */
export async function foldHeldRow(db: SupabaseClient, result: ExtractStageResult, held: DedupeCandidateRow, newId: string): Promise<void> {
  result.heldRecovered += 1;
  console.log(`news-worker: held_recovery action=published held=${held.id} into=${newId}`);
  try {
    await markDuplicateMerged(db, held.id, newId);
  } catch (error) {
    result.errors.push(`held recovery could not fold ${held.id} into ${newId}: ${(error as Error).message}`);
  }
}
