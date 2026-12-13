#!/usr/bin/env node
// News/Current worker entrypoint — one-shot: run one full pipeline cycle,
// exit (proposal §6). Scheduled by .github/workflows/news-worker.yml.
//
//   node --env-file=apps/worker/.env src/index.ts   (local)
//   npm run news --workspace @swift2/worker           (via tsx)

import { createWorkerDbClient } from './db/client';
import { hasClaudeSubscriptionToken } from './claude-call';
import { writeCycleStats } from './cycle-stats-out';
import { detectExtractDegraded } from './extract/degraded';
import { runCycle } from './pipeline/run-cycle';
import { gnewsResolutionWarning, runStats } from './run-stats';
import { PRIMARY_SOURCES } from './sources/registry';

let statsWritten = false;

async function main() {
  const primary = process.argv.includes('--primary');
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    if (!primary) throw new Error('--dry-run currently requires --primary');
    console.log('news-worker: primary dry run (no DB or network reads/writes)');
    for (const source of PRIMARY_SOURCES) {
      console.log(`- ${source.name} [${source.sourceType}] ${source.url}`);
    }
    return;
  }

  const db = createWorkerDbClient();
  const result = await runCycle(db, { primary });

  // A "schema not yet migrated" error is a KNOWN, TRACKED infra-pending state,
  // not a worker fault: the knowledge-engine Stage 1/2 migrations
  // (resolved_tier, symbol_lexicon, news_story.extracted_at, knowledge_doc)
  // require a direct Postgres connection (SUPABASE_DB_URL) that only a founder
  // holds — HUMAN-ACTIONS.md #14, applied via `npm run db:migrate`. Until that
  // runs, PostgREST answers every dependent call with a schema-cache-absent
  // error (PGRST204/PGRST205, or the Postgres "does not exist" for a raw
  // column/relation). Those codes fire ONLY when the object is genuinely
  // absent, so once the migration lands the same call succeeds and any real
  // failure (permissions, constraint, network) still surfaces. Treat this one
  // shape as a degraded no-op that keeps the scheduled Action green, exactly
  // like the worker's documented "zero sources = no-op usefully" state — a
  // red job every 4h for a pending human migration is noise, not signal
  // (watchdog.yml's cadence check pages on it daily otherwise).
  const isSchemaPending = (err: string) => /schema cache|does not exist/i.test(err);
  const pendingErrors = result.errors.filter(isSchemaPending);
  const realErrors = result.errors.filter((e) => !isSchemaPending(e));

  const cycleStats = {
    sourcesPolled: result.sourcesPolled,
    itemsIngested: result.itemsIngested,
    newStories: result.newStories,
    storiesClassified: result.storiesClassified,
    storiesVerified: result.storiesVerified,
    clusterCandidates: result.cluster.clusterCandidates,
    clusterShadowAgree: result.cluster.clusterShadowAgree,
    clusterShadowJoinOnly: result.cluster.clusterShadowJoinOnly,
    clusterShadowSplitOnly: result.cluster.clusterShadowSplitOnly,
    clusterShadowDifferentStory: result.cluster.clusterShadowDifferentStory,
    clusterShadowErrors: result.cluster.clusterShadowErrors,
    clustersConsidered: result.extract.clustersConsidered,
    extracted: result.extract.extracted,
    itemsPublished: result.extract.itemsPublished,
    screenedOut: result.extract.screenedOut,
    skipped: result.extract.skipped,
    deferred: result.extract.deferred,
    dedupeMerged: result.extract.dedupeMerged,
    mergedIntoHeld: result.extract.mergedIntoHeld,
    mergeReleased: result.extract.mergeReleased,
    heldRecovered: result.extract.heldRecovered,
    heldRecoveryRedirected: result.extract.heldRecoveryRedirected,
    heldRecoveryKept: result.extract.heldRecoveryKept,
    headlineRetries: result.extract.headlineRetries,
    headlineRetryPassed: result.extract.headlineRetryPassed,
    dedupeDiscarded: result.extract.dedupeDiscarded,
    dedupeDiscardReasons: result.extract.dedupeDiscardReasons,
    dedupeHeld: result.extract.dedupeHeld,
    attachedToVideo: result.extract.attachedToVideo,
    v2Held: result.extract.v2Held,
    dailyTextCapHeld: result.extract.dailyTextCapHeld,
    v2Deferred: result.extract.v2Deferred,
    v2MissingFacts: result.extract.v2MissingFacts,
    v2GaveUp: result.extract.v2GaveUp,
    v2GaveUpReasons: result.extract.v2GaveUpReasons,
    writerBudgetExhausted: result.extract.writerBudgetExhausted,
    heldImagesChecked: result.extract.heldImagesChecked,
    heldImagesPublished: result.extract.heldImagesPublished,
    heldPassReasons: result.extract.heldPassReasons,
    draftCheckTrips: result.extract.draftCheckTrips,
    draftFallbacksToOriginal: result.extract.draftFallbacksToOriginal,
    embedsChecked: result.extract.embedsChecked,
    embedsAttached: result.extract.embedsAttached,
    embedsCleared: result.extract.embedsCleared,
    embedPassWarnings: result.extract.embedPassWarnings,
    significanceHeld: result.extract.significanceHeld,
    significanceDeferred: result.extract.significanceDeferred,
    significanceFallback: result.extract.significanceFallback,
    significanceBudgetExhausted: result.extract.significanceBudgetExhausted,
    tier2CapHeld: result.extract.tier2CapHeld,
    tierCounts: result.extract.tierCounts,
    theoriesUpserted: result.extract.theoriesUpserted,
    theoryHoldReasons: result.extract.theoryHoldReasons,
    outcomeRecordFailed: result.extract.outcomeRecordFailed,
    ...runStats,
    errorCount: result.errors.length,
    schemaPending: pendingErrors.length,
    realErrors: realErrors.length,
    sourceWarnings: result.warnings.length,
    deadSources: result.deadSources,
    silentSources: result.silentSources,
    sourceGroupHours: result.sourceGroupHours,
    groupsWithoutNews: result.groupsWithoutNews,
    mode: primary ? 'primary' : 'all',
  };
  console.log('news-worker: cycle complete', cycleStats);
  statsWritten = writeCycleStats(process.env.NEWS_CYCLE_STATS_OUT, {
    ok: realErrors.length === 0,
    stats: { ...cycleStats, warningCount: result.warnings.length },
  });
  const gnewsWarning = gnewsResolutionWarning(runStats);
  if (gnewsWarning) console.warn(`::warning title=gnews-unresolved::${gnewsWarning}`);
  for (const warning of result.warnings) console.warn(`::warning title=source-failed::${warning}`);
  for (const err of realErrors) console.error(`news-worker: ${err}`);
  if (pendingErrors.length > 0) {
    console.warn(
      `news-worker: ${pendingErrors.length} call(s) skipped — knowledge-engine schema not yet migrated ` +
        '(HUMAN-ACTIONS.md #14, `npm run db:migrate`). Degraded no-op, not a failure:',
    );
    for (const err of pendingErrors) console.warn(`news-worker:   (schema-pending) ${err}`);
  }

  // A green job that did nothing must not stay invisible (#4647 item 4): emit a
  // warning annotation; watchdog.yml escalates once it is sustained.
  const degraded = detectExtractDegraded({
    clustersConsidered: result.extract.clustersConsidered,
    extracted: result.extract.extracted,
    deferred: result.extract.deferred,
    schemaPending: pendingErrors.length,
    hasSubscriptionToken: hasClaudeSubscriptionToken(),
  });
  if (degraded) console.warn(`::warning title=extract-degraded::${degraded.message}`);

  // Stage isolation means individual failures never abort the cycle — but a
  // cycle that logged a GENUINE error should still fail the Action so it's
  // visible, rather than reporting green while things quietly broke. A
  // schema-pending error alone does not redden the job (see above).
  if (realErrors.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('news-worker: cycle crashed:', err);
  if (!statsWritten) writeCycleStats(process.env.NEWS_CYCLE_STATS_OUT, { ok: false, stats: {} });
  process.exitCode = 1;
});
