// Records on news_story what the extract stage last did with a story and why (#7346): one write per
// story per cycle, latest decision wins. Recording never changes a decision and never fails the cycle.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExtractStageResult } from './extract-stage-result';
import { hostOf } from './worth-gate';

export type ExtractOutcome =
  | 'item_written'
  | 'merged'
  | 'held'
  | 'skipped'
  | 'below_tier_floor'
  | 'deferred'
  | 'attached_to_video'
  | 'discarded';

export interface ExtractOutcomeExtra {
  mergedIntoItem?: string;
  sources?: readonly { url: string }[];
}

/** extract_detail of a story that rests on a refused gossip outlet. story-source-reopen.ts looks for it. */
export const REFUSED_OUTLETS_HOLD = 'refused_outlets_only';

const DETAIL_MAX = 80;

/** A reason code for extract_detail: lower-case, only [a-z0-9_:], at most 80 chars; null when nothing is left. */
export function sanitizeOutcomeDetail(detail: string | null | undefined): string | null {
  const code = (detail ?? '').toLowerCase().replace(/[^a-z0-9_:]/g, '').slice(0, DETAIL_MAX);
  return code || null;
}

/** The same-event gate's hold reason can carry an error message; keep only a code. */
export function sameEventHoldCode(reason: string): string {
  if (/unavailable/i.test(reason)) return 'same_event_gate:unavailable';
  if (/call failed/i.test(reason)) return 'same_event_gate:call_failed';
  return 'same_event_gate:error';
}

function isMissingColumn(error: { message: string; code?: string }): boolean {
  return error.code === '42703' || error.code === 'PGRST204' || /schema cache|does not exist/i.test(error.message);
}

export async function recordExtractOutcome(
  db: SupabaseClient,
  result: ExtractStageResult,
  storyId: string,
  outcome: ExtractOutcome,
  detail?: string | null,
  extra: ExtractOutcomeExtra = {},
): Promise<void> {
  const { sources } = extra;
  const row = {
    extract_outcome: outcome,
    extract_detail: sanitizeOutcomeDetail(detail),
    merged_into_item: extra.mergedIntoItem ?? null,
    extract_sources: sources ? sources.length : null,
    extract_hosts: sources ? new Set(sources.map((s) => hostOf(s.url)).filter((h) => h !== null)).size : null,
    extract_at: new Date().toISOString(),
  };
  try {
    const { error } = await db.from('news_story').update(row).eq('id', storyId);
    if (!error) return;
    if (isMissingColumn(error)) {
      result.errors.push(`extract outcome not recorded for story ${storyId}: column does not exist yet (${error.code ?? 'no code'})`);
      return;
    }
    throw new Error(error.message);
  } catch (error) {
    result.outcomeRecordFailed += 1;
    console.warn(`news-worker: extract outcome not recorded story=${storyId} outcome=${outcome}: ${(error as Error).message}`);
  }
}
