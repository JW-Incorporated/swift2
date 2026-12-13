import type { SupabaseClient } from '@supabase/supabase-js';
import { creditsRefusedOutlet, isRefusedArticle, isRefusedSource, isRefusedUrl, withoutRefusedFacts } from '@swift2/shared';
import { hasClaudeSubscriptionToken } from '../claude-call';
import { fetchTopArticleTexts } from '../sources/fetch-article-text';
import { evaluateSameEventGate, loadDedupeCandidates } from './dedupe-gate';
import {
  createCommentFetchState,
  loadClusterSources,
  loadCommentThreads,
  loadRawItems,
  resolveClusterSources,
  type PendingStory,
} from './extract-stage-data';
import { emptyResult, recordDiscard, recordV2Hold, type ExtractStageResult } from './extract-stage-result';
import { finishExtractStage } from './extract-stage-finish';
import { logExtractOutcome } from './hold-log';
import { recordExtractOutcome, REFUSED_OUTLETS_HOLD, sameEventHoldCode } from './extract-outcome';
import { restsOnDropped } from './fact-redline';
import { extractWithLLM } from './haiku-client';
import { resolveImageUrl, youtubeThumbnail } from './image-resolve';
import { resolveYouTubeEmbed } from './youtube-embed';
import { ExtractUsageStore, supabaseExtractUsageDb } from './usage-store';
import { loadEraContext } from './context-loader';
import { foldHeldRow, keepHeld, recoverFromHeldMatch, type Recovered } from './held-recovery';
import { dailyTextCapHold, tierCapHold } from './daily-text-cap';
import {
  assessSignificance, createSignificanceStore, runSignificanceStep, significanceMode, type SignificanceAssessment, type SignificanceStep,
} from './significance-stage';
import {
  composeForStory, createJudgeStore, createWriterStore, hasFacts, rewriteMergedForStory, tierFloorHold, writerMode,
} from './v2-stage';
import { HEADLINE_ONLY_HOLD, withoutHeadlineFacts } from './facts';
import { loadPendingStories, recordV2Attempt } from './v2-retry';
import { runShadow } from './v2-shadow';
import {
  mergeNewFactsIntoOriginal,
  writeCurrentItem,
  type ClusterSource,
  type WriterV2Write,
} from './write-knowledge';
import { projectCurrentItemDoc } from './project-current-item';
import { writeFanSignalTheories } from './write-fan-signal-theories';

const CURRENT_ERA_ID = 'tloas';
const MAX_CLUSTERS_PER_CYCLE = 50;

export type { ExtractStageResult } from './extract-stage-result';

async function markExtracted(db: SupabaseClient, errors: string[], storyId: string): Promise<void> {
  const { error } = await db.from('news_story').update({ extracted_at: new Date().toISOString() }).eq('id', storyId);
  if (error) errors.push(`could not mark story ${storyId} extracted: ${error.message}`);
}

/** Finished without a row: nothing but a refused outlet supports the story. The next article by another outlet re-opens it (story-source-reopen.ts). */
async function settleRefused(db: SupabaseClient, result: ExtractStageResult, story: PendingStory, sources: readonly ClusterSource[]): Promise<void> {
  recordV2Hold(result, REFUSED_OUTLETS_HOLD);
  logExtractOutcome('held', REFUSED_OUTLETS_HOLD, story.id, story.canonical_title, sources);
  await recordExtractOutcome(db, result, story.id, 'held', REFUSED_OUTLETS_HOLD, { sources });
  await markExtracted(db, result.errors, story.id);
}

export async function runExtractStage(db: SupabaseClient): Promise<ExtractStageResult> {
  const result = emptyResult();
  const { errors } = result;
  const { data: symbolRows, error: symbolError } = await db.from('symbol_lexicon').select('key');
  if (symbolError) errors.push(`symbol_lexicon load failed: ${symbolError.message}`);
  const symbolLexiconKeys = (symbolRows ?? []).map((row) => row.key as string);

  const mode = writerMode();
  const writerV2 = mode === 'on';
  const { data: pending, error: pendingError } = await loadPendingStories(db, MAX_CLUSTERS_PER_CYCLE, writerV2);
  if (pendingError) {
    errors.push(`could not load pending clusters: ${pendingError.message}`);
    return result;
  }

  const today = new Date().toISOString().slice(0, 10);
  const usage = await ExtractUsageStore.create(supabaseExtractUsageDb(db));
  const commentFetchState = createCommentFetchState();
  const v2Stores = mode === 'off'
    ? undefined
    : { writer: await createWriterStore(db), judge: await createJudgeStore(db) };
  const sigMode = significanceMode();
  let sigStore: Awaited<ReturnType<typeof createSignificanceStore>> | undefined;
  if (sigMode !== 'off') {
    try {
      sigStore = await createSignificanceStore(db);
    } catch (error) {
      console.warn(`news-worker: significance store unavailable (${(error as Error).message}); no judge this run`);
    }
  }
  const sigMemo = new Map<string, SignificanceAssessment>();

  const stories = (pending ?? []) as (PendingStory & { v2_attempts?: number })[];
  for (const [index, story] of stories.entries()) {
    // Gates on the WRITER budget before the story is even read: once it is spent, every remaining story
    // defers this cycle, including ones that would have been discarded. Intended: no extract call is spent.
    if (writerV2 && v2Stores && !v2Stores.writer.hasCapacity()) {
      result.writerBudgetExhausted = true;
      result.deferred += stories.length - index;
      console.warn('news-worker: writerBudgetExhausted; leaving the remaining stories for the next cycle');
      for (const rest of stories.slice(index)) await recordExtractOutcome(db, result, rest.id, 'deferred', 'writer_budget_exhausted');
      break;
    }
    result.clustersConsidered += 1;
    let recovered: Recovered | undefined;
    try {
      const [loadedItems, loadedSources] = await Promise.all([
        loadRawItems(db, story.id),
        loadClusterSources(db, story.id).then((loaded) => resolveClusterSources(db, story.id, loaded)),
      ]);
      const items = loadedItems.filter((item) => !isRefusedArticle(item));
      const sources = loadedSources.filter((source) => !isRefusedSource(source));
      if ((loadedItems.length > 0 && items.length === 0) || (loadedSources.length > 0 && sources.length === 0)) {
        await settleRefused(db, result, story, sources);
        continue;
      }
      const clusterItems = items.length > 0
        ? items.map(({ title, snippet }) => ({ title, snippet }))
        : [{ title: story.canonical_title, snippet: story.summary ?? '' }];
      const countdownTargetAt = items
        .find((item) => item.countdownTargetAt)?.countdownTargetAt ?? undefined;
      const modelAvailable = hasClaudeSubscriptionToken();
      const commentThreads = modelAvailable
        ? await loadCommentThreads(db, items, story.id, commentFetchState)
        : [];
      const articleTexts = modelAvailable
        ? await fetchTopArticleTexts(sources.map((source) => ({
          url: source.url,
          tier: source.tier,
          outletName: source.outletName,
        })))
        : [];
      const extracted = await extractWithLLM(usage, {
        items: clusterItems,
        ...(commentThreads.length > 0 ? { commentThreads } : {}),
        ...(articleTexts.length > 0 ? { articleTexts } : {}),
        symbolLexiconKeys,
        eraId: CURRENT_ERA_ID,
        today,
      });

      if (extracted === null) {
        result.deferred += 1;
        await recordExtractOutcome(db, result, story.id, 'deferred', 'extract_unavailable', { sources });
        continue;
      }
      if (extracted.kind === 'skip') {
        result.skipped += 1;
        logExtractOutcome('skipped', extracted.skipReason ?? 'unspecified', story.id, story.canonical_title, sources);
        await recordExtractOutcome(db, result, story.id, 'skipped', extracted.skipReason ?? 'unspecified', { sources });
      } else {
        let currentItem = extracted.currentItem;
        if (currentItem && hasFacts(currentItem)) {
          // Another outlet's article can repeat a gossip outlet's claim: that fact goes, and the story with it only when the headline rests on it.
          const facts = withoutRefusedFacts(currentItem.facts);
          const dropped = currentItem.facts.filter((fact) => !facts.includes(fact));
          if (creditsRefusedOutlet(currentItem.headline) || (dropped.length > 0 && restsOnDropped(currentItem.headline, facts, dropped, true))) {
            await settleRefused(db, result, story, sources);
            continue;
          }
          currentItem = { ...currentItem, facts };
        }
        if (writerV2 && currentItem && !hasFacts(currentItem)) {
          result.v2MissingFacts += 1;
          console.warn(`news-worker: story ${story.id} returned a current_item without facts; retrying next cycle`);
          await recordExtractOutcome(db, result, story.id, 'deferred', 'missing_facts', { sources });
          await recordV2Attempt(db, result, story.id, story.v2_attempts, 'missing_facts');
          continue;
        }
        // Only a headline was readable, or the item's own headline rests on one: nothing to judge or write. Otherwise a headline fact beside a real one is dropped, so the writer never sees it.
        const realFacts = writerV2 && hasFacts(currentItem) ? withoutHeadlineFacts(currentItem.facts) : undefined;
        const headlineFacts = realFacts ? (currentItem?.facts ?? []).filter((fact) => !realFacts.includes(fact)) : [];
        const headlineOnly = Boolean(currentItem && realFacts && headlineFacts.length > 0
          && (realFacts.length === 0 || restsOnDropped(currentItem.headline, realFacts, headlineFacts, true)));
        if (currentItem && realFacts && !headlineOnly) currentItem = { ...currentItem, facts: realFacts };
        const imageUrl = currentItem
          ? await resolveImageUrl(isRefusedUrl(story.top_image_url) ? null : story.top_image_url, sources)
          : undefined;
        let evidenceDocId: string | undefined;
        let theoryImageUrl: string | null | undefined = imageUrl;
        if (currentItem) {
          let decision: Awaited<ReturnType<typeof evaluateSameEventGate>>;
          let kept = false;
          const floorHold = writerV2 && hasFacts(currentItem) ? tierFloorHold(currentItem, sources) : undefined;
          if (floorHold) decision = { action: 'hold', reason: 'below_tier_floor' };
          else if (headlineOnly) decision = { action: 'hold', reason: HEADLINE_ONLY_HOLD };
          else try {
            const candidates = await loadDedupeCandidates(db, CURRENT_ERA_ID);
            const gateOptions = writerV2
              ? { eraId: CURRENT_ERA_ID, crossLane: (await loadEraContext(CURRENT_ERA_ID)).crossLane, newItemSources: sources }
              : undefined;
            decision = gateOptions
              ? await evaluateSameEventGate(usage, candidates, currentItem, undefined, gateOptions)
              : await evaluateSameEventGate(usage, candidates, currentItem);
            if (decision.action === 'merge' && gateOptions && v2Stores && sigMode === 'on' && hasFacts(currentItem)) {
              const recovery = await recoverFromHeldMatch({
                db, result, usage, significance: sigStore, candidates, candidateId: decision.candidateId, story,
                item: currentItem, sources, gateOptions, today,
              });
              if (recovery.action === 'retry') continue;
              if (recovery.action === 'kept') kept = true;
              if (recovery.action === 'redirect') decision = recovery.decision;
              if (recovery.action === 'stand_alone') {
                recovered = recovery.recovered;
                decision = { action: 'publish' };
              }
            }
          } catch (error) {
            decision = { action: 'hold', reason: (error as Error).message };
          }
          if (kept) {
            // held-recovery.ts recorded it; the held row stays as it was.
          } else if (floorHold) {
            recordV2Hold(result, 'below_tier_floor');
            logExtractOutcome('held', 'below_tier_floor', story.id, currentItem.headline, sources);
            await recordExtractOutcome(db, result, story.id, 'below_tier_floor', floorHold.holdReason, { sources });
          } else if (headlineOnly) {
            // No row, so a later report of the event is judged on its own, and no merge can put the headline fact on a live item.
            recordV2Hold(result, HEADLINE_ONLY_HOLD);
            logExtractOutcome('held', HEADLINE_ONLY_HOLD, story.id, currentItem.headline, sources);
            await recordExtractOutcome(db, result, story.id, 'held', HEADLINE_ONLY_HOLD, { sources });
          } else if (decision.action === 'hold') {
            result.dedupeHeld += 1;
            errors.push(`dedupe gate held story ${story.id}: ${decision.reason}`);
            logExtractOutcome('held', `same_event_gate:${decision.reason}`, story.id, currentItem.headline, sources);
            await recordExtractOutcome(db, result, story.id, 'held', sameEventHoldCode(decision.reason), { sources });
            continue;
          } else if (decision.action === 'attach_video') {
            result.attachedToVideo += 1;
            logExtractOutcome('attached_to_video', `video:${decision.videoId}`, story.id, currentItem.headline, sources);
            await recordExtractOutcome(db, result, story.id, 'attached_to_video', null, { sources });
          } else if (decision.action === 'discard' && decision.momentId) {
            result.dedupeDiscarded += 1;
            recordDiscard(result, decision);
            logExtractOutcome('discarded', 'duplicate_of_moment', story.id, currentItem.headline, sources);
            await recordExtractOutcome(db, result, story.id, 'discarded', 'duplicate_of_moment', { sources });
          } else if (decision.action === 'discard' || decision.action === 'merge') {
            result.dedupeDiscarded += decision.action === 'discard' ? 1 : 0;
            if (decision.action === 'discard') recordDiscard(result, decision);
            result.dedupeMerged += decision.action === 'merge' ? 1 : 0;
            const folded = decision.action === 'merge'
              ? { outcome: 'merged' as const, detail: null }
              : { outcome: 'discarded' as const, detail: decision.outcomeCode ?? decision.reason ?? 'no_new_info' };
            let dedupeOriginalImage: string | null;
            try {
              const { data: original, error } = await db
                .from('current_item')
                .select('headline, summary, detail, sources, image_url')
                .eq('id', decision.candidateId)
                .single();
              if (error) throw new Error(error.message);
              dedupeOriginalImage = original.image_url as string | null;
              if (dedupeOriginalImage) {
                theoryImageUrl = dedupeOriginalImage;
              }
              const rewritten = decision.action === 'merge' && decision.needsRewrite && decision.mergedFacts
                && writerV2 && v2Stores && hasFacts(currentItem)
                ? await rewriteMergedForStory(
                  db, result, v2Stores, story,
                  { ...currentItem, headline: original.headline as string, facts: decision.mergedFacts },
                  decision.mergedSources ?? sources,
                  CURRENT_ERA_ID,
                )
                : undefined;
              if (rewritten === 'retry') continue;
              const merged = await mergeNewFactsIntoOriginal(
                db,
                decision.candidateId,
                {
                  headline: original.headline as string,
                  summary: original.summary as string,
                  detail: original.detail as string,
                  sources: ((original.sources as unknown[]) ?? []) as ClusterSource[],
                  imageUrl: (original.image_url as string | null) ?? null,
                },
                {
                  ...(rewritten ? rewritten : decision.action === 'merge' ? {
                    mergedSummary: decision.mergedSummary,
                    mergedDetail: decision.mergedDetail,
                  } : {}),
                  duplicateSources: sources,
                  duplicateImageUrl: imageUrl ?? null,
                },
              );
              result.mergedIntoHeld += merged.targetWasHeld ? 1 : 0;
              result.mergeReleased += merged.released ? 1 : 0;
              console.log(
                `news-worker: dedupe: merged story=${story.id} into=${decision.candidateId} `
                  + `target_visible=${merged.redlineOk} target_hold=${merged.holdReason ?? 'none'}`,
              );
              evidenceDocId = `current:${decision.candidateId}`;
              if (folded.detail) logExtractOutcome('discarded', folded.detail, story.id, currentItem.headline, sources);
              await recordExtractOutcome(db, result, story.id, folded.outcome, folded.detail, { sources, mergedIntoItem: decision.candidateId });
            } catch (error) {
              errors.push(
                `dedupe merge/discard failed for story ${story.id}: ${(error as Error).message}`,
              );
              await recordExtractOutcome(db, result, story.id, 'discarded', 'merge_failed', { sources });
            }
          } else {
            const sig: SignificanceStep = recovered
              ? { action: 'proceed', verdict: recovered.verdict }
              : sigMode === 'off'
              ? { action: 'proceed' }
              : await runSignificanceStep({
                db, result, mode: sigMode, store: sigStore, memo: sigMemo, story, item: currentItem, sources,
                eraId: CURRENT_ERA_ID, countdownTargetAt, imageUrl,
              });
            if (sig.action === 'retry') continue;
            if (sig.action !== 'held') {
              let toWrite = currentItem;
              let v2Write: WriterV2Write | undefined;
              const capHold = writerV2 && v2Stores && hasFacts(currentItem)
                ? sigMode === 'on' && sig.verdict
                  ? await tierCapHold(db, CURRENT_ERA_ID, currentItem.facts, sig.verdict.tier)
                  : await dailyTextCapHold(db, CURRENT_ERA_ID, currentItem.facts)
                : undefined;
              if (capHold) {
                v2Write = capHold;
              } else if (writerV2 && v2Stores && hasFacts(currentItem)) {
                const composed = await composeForStory(db, result, v2Stores, story, currentItem, sources, CURRENT_ERA_ID, async (renamed) => {
                  if (sigMode !== 'on') return true;
                  const again = await assessSignificance(sigStore, renamed, sources);
                  return again.kind === 'pass' && again.verdict.tier === sig.verdict?.tier;
                });
                if (!composed) continue;
                toWrite = composed.item;
                v2Write = composed.v2;
              } else if (mode === 'shadow' && v2Stores && hasFacts(currentItem)) {
                await runShadow(db, v2Stores, story.id, currentItem, sources, CURRENT_ERA_ID).catch((error: Error) => {
                  console.warn(`news-worker: v2 shadow failed for story ${story.id}: ${error.message}`);
                });
              }
              if (recovered && v2Write?.holdReason) {
                // Not published, so nothing is written: the event keeps its one held row and a later report its chance.
                recordV2Hold(result, v2Write.holdReason);
                await keepHeld({ db, result, story, sources }, recovered.held, v2Write.holdReason);
              } else {
                const embed = await resolveYouTubeEmbed(sources);
                const written = await writeCurrentItem(
                  db,
                  story.id,
                  CURRENT_ERA_ID,
                  toWrite,
                  sources,
                  countdownTargetAt,
                  imageUrl ?? (embed ? youtubeThumbnail(embed.videoId) : undefined),
                  v2Write,
                  embed,
                  sig.verdict,
                );
                if (recovered && written.redlineOk) await foldHeldRow(db, result, recovered.held, written.id);
                if (!written.redlineOk) {
                  if (v2Write?.holdReason) {
                    recordV2Hold(result, v2Write.holdReason);
                    logExtractOutcome('held', v2Write.holdReason, story.id, toWrite.headline, sources);
                  } else result.screenedOut += 1;
                  await recordExtractOutcome(db, result, story.id, 'held', v2Write?.holdReason ?? 'screened_out', { sources });
                }
                else {
                  result.extracted += 1;
                  result.itemsPublished += 1;
                  await recordExtractOutcome(db, result, story.id, 'item_written', null, { sources });
                  evidenceDocId = `current:${written.id}`;
                  await projectCurrentItemDoc(db, evidenceDocId, toWrite, sources, CURRENT_ERA_ID, written);
                }
              }
            }
          }
        }
        if (!currentItem) await recordExtractOutcome(db, result, story.id, 'skipped', extracted.fanSignal ? 'theories_only' : 'no_current_item', { sources });
        if (extracted.fanSignal) {
          await writeFanSignalTheories(
            db,
            result,
            extracted.fanSignal,
            evidenceDocId,
            theoryImageUrl,
            today,
            CURRENT_ERA_ID,
            clusterItems.length,
          );
        }
      }
      await markExtracted(db, errors, story.id);
    } catch (error) {
      errors.push(`extract failed for story ${story.id}: ${(error as Error).message}`);
      // Already judged, and a pass is not counted: without a bounded retry a writer that keeps failing would have it judged every cycle.
      if (recovered) await recordV2Attempt(db, result, story.id, story.v2_attempts, 'recovery_failed');
    }
  }

  await finishExtractStage(db, result, today, CURRENT_ERA_ID);
  return result;
}
