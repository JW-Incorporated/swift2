// Two-pass writer orchestration for one published candidate (docs/decisions.md
// 2026-11-03): writer -> deterministic writing gate -> judge, with exactly one
// rewrite across all three steps. Any deferral or second failure is a hold; the
// pass-A summary/detail text is never a fallback. Exception (decisions 2026-12-02
// "Fresh-draft checks"): a draft whose only gate trips are advisory keeps itself
// as the fallback, judged as before, if its rewrite does not publish.

import { evaluateCurrentItemWriting, factGrounding, isAdvisoryDraftReason, type DraftCheckHit } from '@swift2/shared';
import { leadFlags } from '@swift2/shared/current-item-lead';
import type { ContextPack } from './context-pack';
import { JUDGE_DIMENSIONS, type JudgeDimension } from './judge-prompt';
import { judgeWriting } from './judge-client';
import type { ExtractedFact } from './types';
import type { ExtractUsageStore } from './usage-store';
import { gateFeedback, judgeFeedback } from './writing-feedback';
import { writePost, type WriterAttempt, type WriterCitation, type WriterParagraph } from './writer-client';

type Failure = { hold: string; reasons: string[] };

/** A rejected draft of this story and everything it must fix (writing-retry.ts). */
export interface PreviousDraft {
  reasons: readonly string[];
  draft?: { lead: string; body: string };
}

export interface ComposeInput {
  headline: string;
  /** ISO date the story was observed; the judge reads relative dates against it. */
  observedOn: string;
  statusHint: string;
  facts: readonly ExtractedFact[];
  context: ContextPack;
  sources: readonly { outletName: string; url: string }[];
  /** Tuning harness only: override the writer model. */
  writerModel?: string;
  /** An earlier compose of this story was rejected (writing-retry.ts). The first draft is then the rewrite, so there is exactly one. */
  previous?: PreviousDraft;
}

/** What the last attempt produced, for the shadow-mode report. */
export interface ComposeTrace {
  lead?: string;
  body?: string;
  citations?: WriterCitation[];
  paragraphs?: WriterParagraph[];
  gateReasons?: string[];
  judgeScores?: Record<JudgeDimension, number>;
  judgeReasons?: Record<JudgeDimension, string>;
  /** Measurement only (docs/decisions.md 2026-12-02): lead-style flags for the last attempt; never read by any decision. */
  leadFlags?: string[];
  /** Fresh-draft check trips across every attempt (stock closer, process text, said-to hedge). */
  draftChecks?: DraftCheckHit[];
  /** Advisory reasons the rewrite still tripped; ignored, never a hold. */
  advisoryAfterRewrite?: string[];
  /** The rewrite of an advisory-only draft did not publish, so the original draft was judged instead. */
  fellBackToOriginal?: boolean;
  /** What the first draft was sent back for. */
  firstRejection?: readonly string[];
  rewrites: number;
  /** judgeAll only: the rejected attempt had no usable lead and sentences to score. */
  unjudgeable?: boolean;
}

export type ComposeResult =
  | { status: 'ok'; lead: string; body: string; writingScore: number; trace: ComposeTrace }
  | { status: 'hold'; reason: string; trace: ComposeTrace };

export interface ComposeDeps {
  writer: ExtractUsageStore;
  judge: ExtractUsageStore;
  write?: typeof writePost;
  judgeFn?: typeof judgeWriting;
  /** Tuning harness only: judge a supplied draft once, no rewrite. */
  noRewrite?: boolean;
  /** Tuning harness only: also judge a draft the writing gate rejected; the hold outcome is unchanged. */
  judgeAll?: boolean;
  /** Live cycle only: a draft held by the gate is judged too, so the extra rewrite hears both. The hold outcome is unchanged. */
  judgeHeld?: boolean;
  /** Opt in to the fresh-draft checks. Only the hourly live cycle sets it (v2-stage `composeForStory`, `rewriteMergedForStory`); backfill, shadow and the harness leave it unset, so the checks stay off there. */
  draftChecks?: boolean;
  /** Tests only: the environment the NEWS_WRITER_DRAFT_CHECKS switch is read from. */
  env?: NodeJS.ProcessEnv;
}

const OFF_WORDS = new Set(['off', '0', 'false', 'disabled', 'no']);

/** NEWS_WRITER_DRAFT_CHECKS set to off, 0, false, disabled or no (any case) turns the fresh-draft checks off; unset or anything else leaves them on. */
export function draftChecksEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !OFF_WORDS.has((env.NEWS_WRITER_DRAFT_CHECKS ?? '').trim().toLowerCase());
}

function lowestDimension(scores: Record<JudgeDimension, number>): JudgeDimension {
  return JUDGE_DIMENSIONS.reduce((lowest, d) => (scores[d] < scores[lowest] ? d : lowest), JUDGE_DIMENSIONS[0]);
}

export async function composePost(deps: ComposeDeps, input: ComposeInput): Promise<ComposeResult> {
  const write = deps.write ?? writePost;
  const judge = deps.judgeFn ?? judgeWriting;
  let rewriteReasons: readonly string[] | undefined = input.previous?.reasons;
  const trace: ComposeTrace = { rewrites: 0 };
  const sources = input.sources.map((s) => ({ name: s.outletName, url: s.url }));
  const { factAttributions, factClaims } = factGrounding(input.facts);
  const factLines = input.facts.map((f) => `[${f.id}] ${f.claim} (${f.attribution}, ${f.confidence})`);
  // Not on the extra rewrite itself (nothing follows it), nor when an advisory-only original is about to be judged instead.
  const judgeHeld = deps.judgeHeld === true && !input.previous;
  const draft = deps.draftChecks === true && draftChecksEnabled(deps.env);

  /** Score a draft the gate or validation rejected. Advice only: the hold outcome is unchanged, and a judge error must not cost the story its row. */
  const scoreAnyway = async (lead: string, body: string, citations: WriterParagraph['sentences']): Promise<void> => {
    const scored = await judge(deps.judge, {
      observedOn: input.observedOn,
      headline: input.headline,
      lead,
      body,
      facts: factLines,
      attributions: factAttributions,
      context: input.context.text,
      citations,
    }).catch(() => undefined);
    if (!scored) console.warn('news-worker: judge error while scoring a held draft; the hold stands without its advice');
    if (!scored || scored.status === 'deferred') return;
    trace.judgeScores = scored.scores;
    trace.judgeReasons = scored.reasons;
  };

  /** Records where the lead reads like a teaser. Trace and one log line only: nothing branches on it. */
  const recordLeadFlags = (lead: string | undefined): void => {
    const flags = lead ? leadFlags(input.headline, lead) : [];
    trace.leadFlags = flags;
    if (flags.length > 0) console.log(`news-worker: lead flags=${flags.join(',')} headline=${JSON.stringify(input.headline)}`);
  };

  const judgeDraft = async (d: WriterAttempt): Promise<{ result: ComposeResult } | { failure: Failure }> => {
    const verdict = await judge(deps.judge, {
      observedOn: input.observedOn,
      headline: input.headline,
      lead: d.lead,
      body: d.body,
      facts: factLines,
      attributions: factAttributions,
      context: input.context.text,
      citations: d.paragraphs.flatMap((p) => p.sentences),
    });
    if (verdict.status === 'deferred') return { result: { status: 'hold', reason: 'judge_deferred', trace } };
    trace.judgeScores = verdict.scores;
    trace.judgeReasons = verdict.reasons;
    if (verdict.pass) return { result: { status: 'ok', lead: d.lead, body: d.body, writingScore: verdict.writingScore, trace } };
    return {
      failure: {
        hold: `writing_quality:${lowestDimension(verdict.scores)}`,
        reasons: judgeFeedback(verdict.scores, verdict.reasons),
      },
    };
  };

  /** The rewrite of an advisory-only draft did not publish: judge the original exactly as it was judged before the advisory checks existed. */
  const fallBackTo = async (original: WriterAttempt): Promise<ComposeResult> => {
    Object.assign(trace, { ...original, gateReasons: undefined, judgeScores: undefined, judgeReasons: undefined, unjudgeable: undefined, fellBackToOriginal: true });
    recordLeadFlags(original.lead);
    const judged = await judgeDraft(original);
    return 'result' in judged ? judged.result : { status: 'hold', reason: judged.failure.hold, trace };
  };

  /** D0, kept only when its sole gate trips were advisory: an advisory check may improve a post, never cost one. */
  let original: WriterAttempt | undefined;
  for (;;) {
    const isRewrite = rewriteReasons !== undefined;
    const written = await write(deps.writer, {
      headline: input.headline,
      statusHint: input.statusHint,
      facts: input.facts,
      context: input.context,
      ...(input.writerModel ? { model: input.writerModel } : {}),
      ...(rewriteReasons ? { rewriteReasons } : {}),
      ...(input.previous?.draft ? { previousDraft: input.previous.draft } : {}),
    });
    if (written.status === 'deferred') return original ? fallBackTo(original) : { status: 'hold', reason: 'writer_deferred', trace };

    let failure: Failure | undefined;
    if (written.status === 'invalid') {
      const { lead, body, citations, paragraphs } = written.attempt ?? {};
      Object.assign(trace, { lead, body, citations, paragraphs, gateReasons: written.reasons, judgeScores: undefined, judgeReasons: undefined, unjudgeable: undefined });
      recordLeadFlags(lead);
      if (deps.judgeAll || (judgeHeld && isRewrite && !original)) {
        const sentences = (paragraphs ?? []).flatMap((p) => p.sentences);
        if (lead && sentences.length > 0) {
          const known = new Set([...input.facts.map((f) => f.id), ...input.context.items.map((i) => i.id)]);
          await scoreAnyway(lead, body ?? '', sentences.map((s) => ({ ...s, refs: s.refs.filter((r) => known.has(r)) })));
        } else {
          trace.unjudgeable = true;
        }
      }
      failure = { hold: 'writing_quality:invalid_draft', reasons: written.reasons };
    } else {
      const { lead, body, citations, paragraphs } = written.draft;
      Object.assign(trace, { lead, body, citations, paragraphs, gateReasons: undefined, judgeScores: undefined, judgeReasons: undefined, unjudgeable: undefined });
      recordLeadFlags(lead);
      const gate = evaluateCurrentItemWriting({
        headline: input.headline,
        lead,
        body,
        sources,
        factAttributions,
        factClaims,
        sentenceRefs: paragraphs.flatMap((p) => p.sentences.map((sentence) => sentence.refs)),
      }, { draft });
      const all = gate.ok ? [] : gate.reasons;
      if (!gate.ok && gate.draftHits) trace.draftChecks = [...(trace.draftChecks ?? []), ...gate.draftHits];
      const advisory = all.filter(isAdvisoryDraftReason);
      // Advisory reasons ask for the one rewrite; they never block a rewrite (or a no-rewrite harness draft) from the judge.
      const blocking = isRewrite || deps.noRewrite ? all.filter((r) => !isAdvisoryDraftReason(r)) : all;
      if (isRewrite && advisory.length > 0) trace.advisoryAfterRewrite = advisory;
      if (blocking.length > 0) {
        trace.gateReasons = all;
        if (deps.judgeAll || (judgeHeld && isRewrite && !original)) await scoreAnyway(lead, body, paragraphs.flatMap((p) => p.sentences));
        if (!isRewrite && advisory.length === all.length) original = written.draft;
        failure = { hold: `writing_quality:${blocking[0]}`, reasons: gateFeedback(blocking, { headline: input.headline, lead }, gate.ok ? [] : gate.draftHits) };
      } else {
        if (all.length > 0) trace.gateReasons = all;
        const judged = await judgeDraft(written.draft);
        if ('result' in judged) return judged.result.status === 'hold' && original ? fallBackTo(original) : judged.result;
        failure = judged.failure;
      }
    }

    if (original && isRewrite) return fallBackTo(original);
    if (isRewrite || deps.noRewrite) return { status: 'hold', reason: failure.hold, trace };
    rewriteReasons = failure.reasons;
    trace.firstRejection = failure.reasons;
    trace.rewrites = 1;
  }
}
