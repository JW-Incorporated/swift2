import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExtractStageResult } from './extract-stage-result';
import { runEmbedPass } from './embed-pass';
import { runExtractMaintenance } from './extract-stage-maintenance';
import { reresolveHeldImages } from './held-image-pass';
import { reresolveHeldTheoryImages } from './held-theory-image-pass';

/** End-of-cycle housekeeping: theory/countdown maintenance, the held-image re-resolve passes and the embed pass. */
export async function finishExtractStage(
  db: SupabaseClient,
  result: ExtractStageResult,
  today: string,
  eraId: string,
): Promise<void> {
  const { errors } = result;
  const maintenance = await runExtractMaintenance(db, today, eraId);
  result.abandonedTheories = maintenance.abandonedTheories;
  result.countdownsResolved = maintenance.countdownsResolved;
  errors.push(...maintenance.errors);
  const held = await reresolveHeldImages(db);
  result.heldImagesChecked = held.checked;
  result.heldImagesPublished = held.published;
  errors.push(...held.errors);
  const heldTheories = await reresolveHeldTheoryImages(db);
  result.heldImagesChecked += heldTheories.checked;
  result.heldImagesPublished += heldTheories.published;
  for (const [reason, count] of Object.entries(heldTheories.holdReasons)) {
    result.heldPassReasons[reason] = (result.heldPassReasons[reason] ?? 0) + count;
  }
  errors.push(...heldTheories.errors);
  const embeds = await runEmbedPass(db, eraId);
  result.embedsChecked = embeds.checked;
  result.embedsAttached = embeds.attached;
  result.embedsCleared = embeds.cleared;
  result.embedPassWarnings = embeds.warnings.length;
}
